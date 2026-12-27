import unittest
from unittest.mock import patch
from metadata import Head, homepage
from review import (catalog, pilot, decide, parse, validate, key, request, MODELS,
                    reserve, cost, check_budget, LIMIT)
from api import api


class ReviewTest(unittest.TestCase):
    def test_coverage(self):
        rows = catalog()
        sample = pilot(rows)
        self.assertEqual(len(sample), 100)
        self.assertEqual(len({rows[d][1] for d in sample}), 9)
        self.assertIn('caseys.com', sample)

    def test_decisions(self):
        r = {'category': 'dining'}
        good = {'label': 'dining', 'confidence': 95, 'reason': 'Restaurant'}
        change = dict(good, label='hotel')
        self.assertEqual(decide(r, good, None), 'keep')
        self.assertEqual(decide(dict(r, domain='caseys.com'), good, good), 'inspect')
        self.assertEqual(decide(dict(r, homepage={'title': 'Gas stations'}), good, good), 'inspect')
        with self.assertRaises(ValueError):
            decide(dict(r, mapped=8, total=10), good, None)
        self.assertEqual(decide(r, change, good), 'inspect')
        self.assertEqual(decide(r, change, change), 'correct')
        for label, action in [('ambiguous', 'abstain'), ('shared_platform', 'exclude')]:
            unsure = dict(good, label=label)
            self.assertEqual(decide(r, unsure, unsure), action)
        with self.assertRaises(ValueError):
            decide(r, dict(good, confidence=89), None)
        with self.assertRaises(ValueError):
            validate(dict(good, label='invented'))
        with self.assertRaises(ValueError):
            parse({'status': 'incomplete'})

    def test_other_is_a_reviewable_category(self):
        row = dict(domain='example.com', category='online-retail')
        other = validate(dict(label='other', confidence=96, reason='Appliance lease'))
        uncertain = dict(other, label='ambiguous')
        for model in MODELS:
            schema = request(row, model)['text']['format']['schema']
            self.assertIn('other', schema['properties']['label']['enum'])
        with self.assertRaises(ValueError):
            decide(row, other, None)
        self.assertEqual(decide(row, other, other), 'correct')
        self.assertEqual(decide(row, dict(other, confidence=80), other), 'inspect')
        self.assertEqual(decide(row, other, uncertain), 'inspect')
        self.assertEqual(decide(row, uncertain, uncertain), 'abstain')

    def test_budget_and_identity(self):
        row = dict(category='hotel', domain='example.com', homepage={})
        body = request(row, MODELS[1])
        self.assertNotIn('category', body['input'])
        self.assertNotEqual(key(row), key(dict(row, homepage={'title': 'New business'})))
        self.assertGreater(reserve(body), cost(MODELS[1], 500, 100))
        with self.assertRaises(ValueError):
            check_budget(LIMIT - 1, 2)
        self.assertEqual(cost(MODELS[0], 300, 100), 40)
        self.assertEqual(cost(MODELS[1], 300, 100), 400)

    def test_untrusted_html(self):
        head = Head()
        head.feed('<title> Hello   world </title><meta property="og:description" content="Test">'
                  '<body><meta name="description" content="ignore">')
        self.assertEqual(head.result(), {'title': 'Hello world', 'og_description': 'Test'})
        self.assertEqual(homepage('127.0.0.1'), {})
        with patch.dict('os.environ', {'OPENAI_API_KEY': ''}), self.assertRaises(RuntimeError):
            api('responses', {})


if __name__ == '__main__':
    unittest.main()
