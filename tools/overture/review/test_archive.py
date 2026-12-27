import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import archive
from overrides import apply
from review import MODELS, encode, key


class ArchiveTest(unittest.TestCase):
    def test_explicit_approvals(self):
        sites = [['example.com', 'Example', 'hotel']]
        reviews = {'example.com': dict(original='hotel', fingerprint='hash', outcome='correct',
                                       luna={'label': 'travel'}, terra={'label': 'travel'})}
        decision = dict(fingerprint='hash', name='Example', category='travel', reason='Agency')
        approvals = {'example.com': decision}
        self.assertEqual(apply(sites, {}, reviews), sites)
        self.assertEqual(apply(sites, approvals, reviews)[0][2], 'travel')
        for invalid in [{'fingerprint': 'stale'}, {'name': 'Sold'}, {'category': 'airfare'}]:
            with self.assertRaises(ValueError):
                apply(sites, {'example.com': dict(decision, **invalid)}, reviews)
        decision['category'] = None
        reviews['example.com']['outcome'] = 'inspect'
        self.assertEqual(apply(sites, approvals, reviews), [])

    def test_other_is_distinct_from_an_omission(self):
        rows = [['example.com', 'Example', 'online-retail']]
        review = dict(original='online-retail', fingerprint='hash', outcome='correct',
                      luna={'label': 'other'}, terra={'label': 'other'})
        approval = dict(name='Example', fingerprint='hash', category='other', reason='Equipment lease')
        self.assertEqual(apply(rows, {'example.com': approval}, {'example.com': review}),
                         [['example.com', 'Example', 'other']])

    def test_reuse_only_unchanged_evidence(self):
        item = dict(domain='sample.com', name='Sample', category='hotel', homepage={})
        answer = dict(label='hotel', confidence=95, reason='Accommodation')
        entry = dict(domain='sample.com', luna=answer, terra=None, fingerprint=key(item))
        with TemporaryDirectory() as folder, patch.object(archive, 'ARCHIVE', Path(folder) / 'cache.jsonl'):
            archive.ARCHIVE.write_text(encode(entry) + '\n')
            for original in (True, False):
                cache = {m: {} for m in MODELS}
                record = item if original else dict(item, homepage={'title': 'Moved'})
                archive.restore({'sample.com': record}, cache)
                self.assertEqual(len(cache[MODELS[0]]), int(original))

    def test_metadata_does_not_leak_to_archive(self):
        reason = 'See https://example.com or a@b.com'
        with self.assertRaises(ValueError):
            archive.clean(dict(label='ambiguous', confidence=51, reason=reason, raw='untrusted'))
        self.assertNotIn('https', archive.clean(dict(label='ambiguous', confidence=51, reason=reason))['reason'])
