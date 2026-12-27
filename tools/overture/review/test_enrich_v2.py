import time
import unittest
from unittest.mock import MagicMock, patch

from enrich_v2 import enrich, public
from metadata import fetch

ROW = {'domain': 'sample.com', 'homepage': {'title': 'Sample'}}


class EnrichmentTest(unittest.TestCase):
    def test_public_body_and_one_followup(self):
        body = ('<title>Sample</title><script type="application/ld+json">'
                '{"@type":"Restaurant","servesCuisine":"Italian"}</script>'
                '<nav><p>Ignored menu</p></nav><p>Local <b>pizza</b> place</p>'
                '<form><p>Ignored form</p></form><footer><a href="/about-us">About</a></footer>')
        about = '<h1>Our family restaurant</h1><p>info@sample.com</p><p>' + ('dining ' * 300) + '</p>'
        with patch('enrich_v2.fetch', side_effect=[body, about]) as get:
            result = enrich(ROW)
        self.assertEqual(get.call_count, 2)
        self.assertEqual(get.call_args.args[1], 'https://sample.com/about-us')
        self.assertEqual(result['summary'], 'Restaurant Italian Local pizza place')
        self.assertIn('family restaurant', result['about'])
        self.assertNotIn('@', result['about'])
        self.assertLessEqual(sum(map(len, result.values())), 600)

    def test_stops_at_untrusted_or_private_links(self):
        for link in ('https://other.com/about', '//news.sample.com/about', '/account/services',
                     '/checkout/about', 'http://sample.com/services', '/services?token=hidden'):
            with patch('enrich_v2.fetch', return_value=f'<a href="{link}">Read more</a>') as get:
                self.assertEqual(enrich(ROW), {})
                self.assertEqual(get.call_count, 1)
        with patch('enrich_v2.fetch') as get:
            for domain in ('127.0.0.1', 'accounts.sample.com', 'travel.chase.com', 'cititravel.com'):
                self.assertEqual(enrich({'domain': domain}), {})
            self.assertEqual(enrich(dict(ROW, portal='special')), {})
            self.assertEqual(enrich(dict(ROW, url='https://sample.com/sign-in')), {})
            get.assert_not_called()

    def test_private_redirect_is_never_followed(self):
        for robots in (True, False):
            response = MagicMock(status=302)
            response.getheader.return_value = '/login'
            with patch('metadata.PublicHTTPS') as connection, patch('metadata.check_robots'):
                connection.return_value.getresponse.return_value.__enter__.return_value = response
                with self.assertRaisesRegex(ValueError, 'out of scope'):
                    fetch('sample.com', 'https://sample.com/', time.monotonic() + 15,
                          robots=robots, allowed=public, body=True)
                self.assertEqual(connection.call_count, 1)

    def test_failed_followup_keeps_public_evidence(self):
        with patch('enrich_v2.fetch', side_effect=['<p>Hardware store</p><a href="/about">', TimeoutError()]):
            self.assertEqual(enrich(ROW), {'summary': 'Hardware store'})
        with patch('enrich_v2.fetch', side_effect=ValueError('disallowed')):
            self.assertEqual(enrich(ROW), {})
