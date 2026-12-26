import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import patch

import batch
from review import MODELS, encode, key, LIMIT, request
from run import accept


def output(ref):
    answer = dict(label='hotel', confidence=95, reason='Lodging')
    body = {'status': 'completed', 'usage': {'input_tokens': 400, 'output_tokens': 55},
            'output': [{'type': 'message', 'content': [
                {'type': 'output_text', 'text': encode(answer)}]}]}
    return encode(dict(custom_id=ref, response=dict(status_code=200, body=body)))


class BatchTest(unittest.TestCase):
    def test_correlate(self):
        both = output('b') + '\n' + output('a')
        self.assertEqual(set(batch.collect(both, {'a', 'b'})), {'a', 'b'})
        for lines in (output('a'), both + '\n' + output('a'), both + '\n' + output('c')):
            with self.assertRaises(ValueError):
                batch.collect(lines, {'a', 'b'})

    def test_recovery_budget_and_cache(self):
        model = MODELS[0]
        record = dict(domain='example.com', category='hotel')
        ref = key(record)
        state = dict(cache={model: {}}, usage={}, spent=LIMIT)
        with TemporaryDirectory() as folder, patch.object(batch, 'ROOT', Path(folder)), \
                patch.object(batch, 'api') as client:
            with self.assertRaises(ValueError):
                batch.run_batch(state, model, {ref: record}, accept)
            client.assert_not_called()
            state['spent'] = 0
            client.side_effect = [{'id': 'file'}, {'id': 'batch'}, TimeoutError()]
            with self.assertRaises(TimeoutError):
                batch.run_batch(state, model, {ref: record}, accept)
            self.assertEqual(state['active']['id'], 'batch')
            client.reset_mock()
            client.side_effect = [dict(status='completed', output_file_id='results',
                                       request_counts={'failed': 0}), output(ref).encode()]
            batch.run_batch(state, model, {ref: record}, accept)
            self.assertEqual(client.call_count, 2)
            self.assertEqual(state['cache'][model][ref]['label'], 'hotel')
            self.assertEqual(state['spent'], 34)
            self.assertNotIn('active', state)
            self.assertEqual(request(record, model)['store'], False)

    def test_missing_result_is_reserved_and_quarantined(self):
        model = MODELS[0]
        record = dict(domain='example.com', category='hotel')
        ref = key(record)
        state = dict(cache={model: {}}, usage={}, spent=0)
        with TemporaryDirectory() as folder, patch.object(batch, 'ROOT', Path(folder)), \
                patch.object(batch, 'api') as client:
            client.side_effect = [{'id': 'file'}, {'id': 'job'},
                                  dict(status='completed', request_counts={'failed': 1})]
            with self.assertRaisesRegex(ValueError, 'Partial batch saved'):
                batch.run_batch(state, model, {ref: record}, accept)
            self.assertEqual(state['quarantine'][ref], 'missing_usage')
            self.assertNotIn(ref, state['cache'][model])
            self.assertGreater(state['spent'], 0)
