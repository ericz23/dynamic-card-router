"""Fetch bounded, public homepage hints. Run separately from the API-key step."""
import http.client
import ipaddress
import re
import socket
import ssl
import time
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

AGENT = "DynamicCardRouter"
UA = AGENT + "/1.0 (+https://github.com/ericz23/dynamic-card-router)"
TLS = ssl.create_default_context()


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_title = self.done = False
        self.fields = {}

    def handle_starttag(self, tag, attrs):
        if tag == "body":
            self.done = True
        if self.done:
            return
        if tag == "title":
            self.in_title = True
        if tag == "meta":
            attr = dict(attrs)
            kind = (attr.get("name") or attr.get("property") or "").lower()
            if kind in ("description", "og:description") and attr.get("content"):
                self.fields.setdefault(kind.replace(":", "_"), attr["content"])

    def handle_endtag(self, tag):
        if tag == "head":
            self.done = True
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title and not self.done:
            self.fields["title"] = self.fields.get("title", "") + data

    def result(self):
        result, seen = {}, set()
        for key, limit in (("title", 100), ("description", 160), ("og_description", 160)):
            val = " ".join(self.fields.get(key, "").split())[:limit].strip()
            if val and val.casefold() not in seen:
                result[key] = val
                seen.add(val.casefold())
        return result


class PublicHTTPS(http.client.HTTPSConnection):
    def connect(self):
        # Pin the actual socket to a checked IPv4. Keep SNI, Host and certificate
        # checks on the original hostname, even if DNS changes during the fetch.
        infos = socket.getaddrinfo(self.host, 443, socket.AF_INET, socket.SOCK_STREAM)
        address = ipaddress.ip_address(infos[0][4][0])
        if not address.is_global or address.is_multicast or address.is_reserved:
            raise ValueError("non-public destination")
        with socket.create_connection((str(address), 443), timeout=self.timeout) as raw:
            self.sock = TLS.wrap_socket(raw, server_hostname=self.host)


def fetch(domain, url, deadline, robots=False, *, body=False, allowed=None):
    # Never follow redirects to other merchants, arbitrary subdomains or HTTP.
    visited = set()
    for _ in range(4):
        parts = urlsplit(url)
        if (parts.scheme != "https" or parts.netloc not in (domain, "www." + domain)
                or len(url) > 2048 or time.monotonic() >= deadline
                or (allowed and not allowed(parts))):
            raise ValueError("out of scope")
        if url in visited:
            raise ValueError("redirect loop")
        visited.add(url)
        if not robots:
            check_robots(domain, parts.netloc, url, deadline, allowed=allowed)
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise TimeoutError
        conn = PublicHTTPS(parts.netloc, context=TLS, timeout=min(4, remaining))
        try:
            path = (parts.path or "/") + ("?" + parts.query if parts.query else "")
            conn.request("GET", path, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
            with conn.getresponse() as response:
                if response.status in (301, 302, 303, 307, 308):
                    location = response.getheader("Location")
                    if not location:
                        raise ValueError("missing redirect")
                    url = urljoin(url, location)
                    continue
                if robots and response.status in (404, 410):
                    return ""
                if response.status != 200 or response.getheader("Content-Encoding", "identity") != "identity":
                    raise ValueError("unusable response")
                kind = response.headers.get_content_type()
                if not robots and kind not in ("text/html", "application/xhtml+xml"):
                    raise ValueError("non-HTML")
                limit = 512_000 if robots else (192_000 if body else 96_000)
                buf = bytearray()
                while len(buf) < limit:
                    if time.monotonic() >= deadline:
                        raise TimeoutError
                    chunk = response.read1(min(16384, limit - len(buf)))
                    if not chunk:
                        break
                    buf.extend(chunk)
                    if not robots and not body and b"</head" in buf.lower():
                        break
                charset = response.headers.get_content_charset() or "utf-8"
                if charset not in ("utf-8", "iso-8859-1", "windows-1252"):
                    charset = "utf-8"
                return buf.decode(charset, errors="replace")
        finally:
            conn.close()
    raise ValueError("redirect limit")


def check_robots(domain, host, url, deadline, *, allowed=None):
    rules = fetch(domain, "https://" + host + "/robots.txt", deadline, robots=True, allowed=allowed)
    parser = RobotFileParser()
    parser.parse(rules.splitlines())
    if not parser.can_fetch(AGENT, url):
        raise ValueError("disallowed")
    delay = parser.crawl_delay(AGENT) or 0
    rate = parser.request_rate(AGENT)
    if rate:
        delay = max(delay, rate.seconds / max(1, rate.requests))
    if time.monotonic() + delay >= deadline:
        raise TimeoutError
    time.sleep(delay)


def homepage(domain):
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.[a-z]{2,24}", domain):
        return {}
    try:
        parser = Head()
        parser.feed(fetch(domain, "https://" + domain + "/", time.monotonic() + 15))
        return parser.result()
    except Exception:
        # Invalid HTML, DNS, TLS, robots or timeouts leave no website evidence.
        return {}


def collect(domains: list[str]) -> dict[str, dict]:
    unique = list(dict.fromkeys(domains))
    with ThreadPoolExecutor(max_workers=32) as pool:
        return dict(zip(unique, pool.map(homepage, unique)))
