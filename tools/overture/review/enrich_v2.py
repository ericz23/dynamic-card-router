"""Small public business excerpts, collected before any API credentials are present."""
import json
import re
import time
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

from metadata import Head, fetch


BLOCKED = set("""
    chase.com citi.com capitalone.com discover.com americanexpress.com bankofamerica.com
    wellsfargo.com wellsfargorewards.com usbank.com vanguard.com fidelity.com schwab.com
    synchrony.com barclaysus.com amex.com citibank.com icloud.com outlook.com proton.me
    gmail.com live.com google.com epic.com mychart.org chasetravel.com amextravel.com
    capitalonetravel.com cititravel.com paypal.com stripe.com shop.app
""".split())
HOST = re.compile(r'(?:[a-z0-9][a-z0-9-]{0,61}[a-z0-9]?\.)+[a-z]{2,24}')
PRIVATE = re.compile(
    r'(?:^|[/._-])(?:auth|accounts?|login|log-in|signin|sign-in|bank|banking|password|'
    r'portal|checkout|orders?|receipt|billing|pay|payment|wallet|profile|settings|'
    r'patient|mail|email|mychart|health|medical|prescriptions?|rx|pharmacy|sso|oauth)'
    r'(?:$|[/._-])', re.I)
ABOUT = re.compile(r'/(?:about(?:-us)?|our-(?:company|story)|services|what-we-do)(?:\.html?)?/?$', re.I)
NOISE = re.compile(r'captcha|enable javascript|access denied|accept cookies|privacy policy|'
                   r'cookies? settings|sign up for|verify you are human|skip to content', re.I)


def public(parts):
    # Recheck for every redirect, including redirects of robots.txt itself.
    return (parts.scheme == 'https' and HOST.fullmatch(parts.netloc)
            and not (parts.query or parts.fragment or '%' in parts.path or '\\' in parts.path)
            and not PRIVATE.search(parts.netloc + '/' + parts.path)
            and not any(parts.netloc == host or parts.netloc.endswith('.' + host) for host in BLOCKED))


def clean(text):
    text = ' '.join(text.split())
    if NOISE.search(text):
        return ''
    return re.sub(r'https?://\S+|www\.\S+|\S+@\S+|(?:\+?\d[ ().-]*){7,}', '', text).strip()


class Page(HTMLParser):
    """Keep headings, paragraphs and a small set of schema.org business fields."""

    def __init__(self):
        super().__init__()
        self.hidden = []
        self.text = []
        self.current = None
        self.about = None
        self.structured = []
        self.ld = False

    def handle_starttag(self, tag, attrs):
        attr = dict(attrs)
        if tag == 'a' and not self.about:
            href = attr.get('href') or ''
            if len(href) <= 200 and ABOUT.search(href):
                self.about = href
        if tag in ('script', 'style', 'noscript', 'nav', 'form', 'footer', 'svg', 'template'):
            self.hidden.append(tag)
            self.ld = tag == 'script' and attr.get('type') == 'application/ld+json'
        if tag in ('h1', 'h2', 'p') and not self.hidden:
            self.current = tag
            self.text.append([])

    def handle_endtag(self, tag):
        if self.hidden and self.hidden[-1] == tag:
            self.hidden.pop()
        if tag == 'script':
            self.ld = False
        if tag == self.current:
            self.current = None

    def handle_data(self, data):
        if self.ld and len(data) < 32_000:
            try:
                item = json.loads(data)
            except (ValueError, RecursionError):
                return
            for obj in item if isinstance(item, list) else [item]:
                if isinstance(obj, dict) and obj.get('@type') in (
                        'Organization', 'LocalBusiness', 'Store', 'Restaurant', 'Hotel', 'WebSite'):
                    for key in ('@type', 'description', 'servesCuisine'):
                        if isinstance(obj.get(key), str):
                            self.structured.append(obj[key])
        elif self.current and not self.hidden:
            self.text[-1].append(data)

    def excerpts(self):
        return self.structured + [' '.join(parts) for parts in self.text]


def read_page(domain, url, deadline, seen, limit):
    parts = urlsplit(url)
    if not public(parts) or parts.netloc not in (domain, 'www.' + domain):
        return '', None
    html = fetch(domain, url, deadline, body=True, allowed=public)
    head, page = Head(), Page()
    head.feed(html)
    page.feed(html)
    text = []
    for raw in [*head.result().values(), *page.excerpts()]:
        line = clean(raw)
        if len(line) >= 4 and line.casefold() not in seen:
            text.append(line)
            seen.add(line.casefold())
            if sum(map(len, text)) >= limit:
                break
    return ' '.join(text)[:limit].strip(), page.about


def enrich(row):
    """Return only supplementary evidence. No raw HTML or request URLs are persisted."""
    result = {}
    try:
        if row.get('portal'):
            return result
        domain = row['domain'].lower().removeprefix('www.')
        if not HOST.fullmatch(domain):
            return result
        url = row.get('url') or 'https://' + domain + '/'
        seen = {clean(value).casefold() for value in (row.get('homepage') or {}).values()}
        deadline = time.monotonic() + 15
        summary, href = read_page(domain, url, deadline, seen, 420)
        if summary:
            result['summary'] = summary
        if href and len(summary) < 300 and time.monotonic() < deadline:
            about, _ = read_page(domain, urljoin(url, href), deadline, seen, 600 - len(summary))
            if about:
                result['about'] = about
    except Exception:
        # Invalid markup, denied access and timeouts leave prior evidence intact.
        pass
    return result
