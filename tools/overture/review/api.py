"""OpenAI requests. Never retry an ambiguous POST or include a key or response body in logs."""
import json
import os
import re
import urllib.request
import urllib.error

from review import encode


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def api(path, body=None, content_type='application/json', raw=False):
    secret = os.environ.get('OPENAI_API_KEY', '').strip()
    if not secret:
        raise RuntimeError('OPENAI_API_KEY unavailable in merchant-review environment')
    data = encode(body).encode() if isinstance(body, dict) else body
    req = urllib.request.Request('https://api.openai.com/v1/' + path, data=data,
                                 headers={'Authorization': 'Bearer ' + secret, 'Content-Type': content_type})
    try:
        with urllib.request.build_opener(NoRedirect).open(req, timeout=120) as res:
            return res.read() if raw else json.load(res)
    except urllib.error.HTTPError as exc:
        code = ''
        try:
            error = json.load(exc)['error']
            code = str(error.get('code') or error.get('type') or '')
        except Exception:
            pass
        safe = code if re.fullmatch('[a-z_]{1,50}', code) else 'api_error'
        raise RuntimeError(f'OpenAI {path.split("/")[0]} returned HTTP {exc.code} ({safe})') from None
    except Exception:
        raise RuntimeError('OpenAI transport failed. Check usage before retrying.') from None
