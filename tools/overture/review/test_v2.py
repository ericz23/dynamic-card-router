import unittest
import json
from run_v2 import guard, flagged
from v2 import (LABELS, LIMIT, parse_research, parse_class, request, charge, reserve,
                priority, targets, search_request)


def answer(text):
    return dict(status='completed', output=[dict(type='message', content=[
        dict(type='output_text', text=text)])])


class V2Test(unittest.TestCase):
    def test_categories(self):
        self.assertEqual(len(LABELS), 50)
        for label in [*LABELS, 'ambiguous', 'shared_platform', 'invented']:
            body = answer(json.dumps(dict(label=label, mixed=False, confidence=95, reason='Store')))
            if label == 'invented':
                with self.assertRaises(ValueError):
                    parse_class(body)
            else:
                d = parse_class(body)
                self.assertEqual(flagged(d), label not in LABELS or label == 'wholesale')
                self.assertTrue(flagged(dict(d, mixed=True)))
                self.assertTrue(flagged(dict(d, confidence=40)))

    def test_blind_and_selective(self):
        row = dict(name='Fixture Furniture', domain='fixture.com', sample_label='furniture_store',
                   category='wrong', outcome='inspect')
        self.assertNotIn('wrong', request(row)['input'])
        self.assertNotIn('inspect', request(row)['input'])
        self.assertEqual(priority(row, 'inspect'), 0)
        other = dict(row, name='Ambiguous')
        self.assertEqual(targets({'a': other, 'b': other}, {'a': 'inspect', 'b': 'keep'}, 1), ['a'])
        self.assertEqual(search_request(row)['max_tool_calls'], 1)
        self.assertNotIn('tools', request(row))

    def test_source_and_budget(self):
        msg = answer('Furniture retailer')
        msg['output'].append(dict(type='web_search_call',
                                  action=dict(sources=[dict(url='https://example.com/info?secret=no')])))
        self.assertEqual(parse_research(msg)['sources'], ['https://example.com/info'])
        msg['output'][-1]['action']['sources'] = []
        self.assertEqual(parse_research(msg)['facts'], '')
        body = dict(usage=dict(input_tokens=1000, output_tokens=60))
        self.assertEqual(charge(body), 650)
        self.assertEqual(charge(body, research=True), 10130)
        self.assertGreater(reserve(request({})), charge(body))
        with self.assertRaises(ValueError):
            guard(LIMIT-100, charge(body))
