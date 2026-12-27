import csv
import json
from pathlib import Path
from unittest import TestCase

from policy_v2 import ARCHIVE, CURATED, OVERTURE, OUTPUT, decision


class PolicyTest(TestCase):
    def test_packaged_categories_match_every_unflagged_identity_and_no_exceptions(self):
        with ARCHIVE.open(newline='') as f:
            expected = {r['key']: r['classification'] for r in csv.DictReader(f)
                        if r['review'] == 'candidate'}
        data = json.loads(OVERTURE.read_text())
        source = json.loads(Path('data/overture-us.json').read_text())
        self.assertEqual(len(data['codes']), len(source))
        actual = {'curated:' + k: v for k, v in json.loads(CURATED.read_text()).items()}
        self.assertEqual(len(actual), 208)
        for (domain, _, _), code in zip(source, data['codes']):
            if code != -1:
                self.assertGreaterEqual(code, 0)
                actual[domain] = data['labels'][code]
        self.assertEqual(len(actual), 14169)
        self.assertEqual(actual, expected)

    def test_curated_approvals_match_exactly_the_flagged_service_ids(self):
        policy = json.loads(Path('data/curated-policy-v2.json').read_text())
        with ARCHIVE.open(newline='') as f:
            rows = {r['key'].removeprefix('curated:'): r for r in csv.DictReader(f)
                    if r['review'] == 'inspect' and r['previous_outcome'] == 'curated'}
        self.assertEqual(len(rows), 42)
        self.assertEqual(policy['mixed'], {k: r['classification'] for k, r in rows.items()
                                           if r['classification'] != 'shared_platform'})
        self.assertEqual(policy['marketplace'], {
            'aliexpress': 'retail', 'ebay': 'retail', 'etsy': 'retail', 'mercari': 'retail',
            'instacart': 'grocery',
        })
        self.assertEqual(set(policy['marketplace']),
                         {k for k, r in rows.items() if r['classification'] == 'shared_platform'})
        combined = {**policy['mixed'], **policy['marketplace']}
        self.assertEqual(sum(r['previous_category'] != combined[k] for k, r in rows.items()), 27)

    def test_only_flagged_overture_domains_receive_inspection_rules(self):
        with ARCHIVE.open(newline='') as f:
            rows = [r for r in csv.DictReader(f)
                    if r['review'] == 'inspect' and not r['key'].startswith('curated:')]
        self.assertEqual(len(rows), 1039)
        self.assertEqual(json.loads(OUTPUT.read_text()), {r['key']: decision(r) for r in rows})

    def test_unknown_and_shared_beat_any_confidence_or_mixed_flag(self):
        for label in ('shared_platform', 'ambiguous'):
            for score in ('30', '100'):
                row = dict(key='example.com', classification=label, confidence=score, mixed='1', reason='')
                self.assertEqual(decision(row), dict(kind=label))

    def test_threshold_and_service_evidence(self):
        row = dict(key='example.com', classification='hotel', confidence='84', mixed='1',
                   reason='A hotel with an on-site restaurant.')
        self.assertEqual(decision(row), dict(kind='suggestion', category='hotel'))
        row['confidence'] = '85'
        self.assertEqual(decision(row), dict(kind='mixed', category='hotel', services=['dining']))
        row['reason'] = 'Hotel with a spa.'
        self.assertEqual(decision(row), dict(kind='mixed', category='hotel'))
        row['mixed'] = '0'
        with self.assertRaises(ValueError):
            decision(row)

    def test_block_supplier_before_low_confidence_or_mixed(self):
        row = dict(key='example.com', classification='wholesale', confidence='75', mixed='1',
                   reason='Supplier of electrical components.')
        self.assertEqual(decision(row), dict(kind='supplier'))
        with self.assertRaises(ValueError):
            decision(dict(row, reason='Membership warehouse club.'))
