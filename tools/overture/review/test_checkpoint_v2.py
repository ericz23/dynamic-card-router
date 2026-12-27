import csv
import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

import batch_v2
import run_v2 as runner
from export_v2 import COLUMNS, cell, check, render
from review import read, save
from v2 import SEARCH_HOLD, search_request


def synthetic(payload):
    text = json.dumps(dict(label='retail', confidence=92, mixed=False, reason='Sells apparel'))
    parts = []
    if 'tools' in payload:
        text = 'Apparel shop.'
        parts.append(dict(type='web_search_call', action={'sources': [{'url': 'https://example.org/info'}]}))
    parts.append(dict(type='message', content=[dict(type='output_text', text=text)]))
    return dict(output=parts, status='completed', usage=dict(input_tokens=500, output_tokens=48))


class Checkpoints(unittest.TestCase):
    def test_uncertain_search_never_repeated(self):
        s = dict(runner.fresh(), approval=1)
        with patch.object(runner, 'api', side_effect=RuntimeError('transport failed')) as client:
            runner.wave(s, [('k', search_request({'name': 'Shop'}))], 'research', lambda: None)
        self.assertEqual(client.call_count, 1)
        self.assertEqual(s['spent'], SEARCH_HOLD)
        self.assertFalse(s['pending_calls'])
        self.assertTrue(s['research']['k']['uncertain'])

    def test_back_to_back_pilot_and_full(self):
        # Synthetic names and mocked providers exercise the same 100 + 15,150 split as GitHub.
        rows = {str(i): dict(name='Store ' + str(i), domain=f'merchant{i}.example.com')
                for i in range(15000)}
        rows.update({'curated:'+str(i): dict(name='Shop '+str(i), domain=f'service{i}.example.com')
                     for i in range(250)})
        sample = set(list(rows)[:100])
        index = {k: (r['name'], 'https://' + r['domain'], 'online-retail', 'keep')
                 for k, r in rows.items()}
        called = set()

        def batches(state, pending, checkpoint, accept, reserve, limit):
            self.assertFalse(called.intersection(pending))
            self.assertFalse(sample.intersection(pending))
            self.assertLess(state['spent'] + sum(map(reserve, pending.values())), limit)
            for key, payload in pending.items():
                accept(key, synthetic(payload))
            called.update(pending)
            checkpoint()

        with tempfile.TemporaryDirectory() as root, redirect_stdout(io.StringIO()):
            d = Path(root)
            with patch.multiple(runner, ROOT=d, STATE=d/'state.json', RECORDS=d/'records.json',
                                STAGE='pilot', catalog=lambda: (rows, {}), pilot=lambda *_: sample,
                                targets=lambda subset, *_: sorted(subset)[:4],
                                api=lambda endpoint, payload: synthetic(payload),
                                enrich=lambda _: {}), patch.object(batch_v2, 'run_batches', batches), \
                    patch.dict(runner.os.environ, GITHUB_RUN_ID='1', REVIEW_STOP=''):
                runner.prepare()
                runner.run()
                first = read(runner.STATE)
                self.assertTrue(first['pilot_ok'])
                self.assertEqual(first['usage']['pilot'][2], 100)
                runner.STAGE = 'full'
                with patch.object(runner, 'CONFIG', dict(source=1, approved_pilot=2)), self.assertRaises(ValueError):
                    runner.prepare()
                with patch.object(runner, 'CONFIG', dict(source=1, approved_pilot=1)):
                    runner.prepare()
                for step in ['first', 'research', '']:
                    runner.os.environ['REVIEW_STOP'] = step
                    runner.run()
                final = read(runner.STATE)
                self.assertEqual(len(called), 15150)
                self.assertEqual(len(final['results']), 15250)
                self.assertEqual(len(final['research']), 8)
                self.assertGreater(final['spent'], first['spent'])
                self.assertTrue(all(first['results'][k] == final['results'][k] for k in sample))
                output = d/'out.csv'
                with output.open('w', newline='') as f:
                    writer = csv.writer(f)
                    writer.writerow(COLUMNS)
                    writer.writerows(render(d, index))
                check(output, index)
                save(runner.STATE, dict(final, pending_calls={'missing': 100}))
                with self.assertRaises(ValueError):
                    next(render(d, index))

    def test_csv_safety(self):
        self.assertEqual(cell('  =1+2'), "'=1+2")
        self.assertEqual(cell('Store\nName'), 'Store Name')
