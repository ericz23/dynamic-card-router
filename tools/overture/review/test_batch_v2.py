import json
import unittest
from copy import deepcopy
from unittest.mock import patch

import batch_v2 as batch
from review import encode, fingerprint


def ok(key, usage=True):
    body = {'usage': {'input_tokens': 3, 'output_tokens': 1}} if usage else {}
    return dict(custom_id=fingerprint(key), response={'status_code': 200, 'body': body})


def rows(*items):
    return '\n'.join(map(encode, items)).encode()


def done(**fields):
    return dict(status='completed', output_file_id='out', **fields)


class V2BatchTest(unittest.TestCase):
    def setUp(self):
        self.state = {'spent': 10, 'results': {}}
        self.pending = {key: {'model': 'test', 'input': key} for key in ('a', 'b')}
        self.saves = []
        self.client = self.enterContext(patch.object(batch, 'api'))
        self.upload = self.enterContext(patch.object(batch, 'upload', return_value='file'))
        self.enterContext(patch.object(batch.time, 'sleep'))

    def process(self, calls, limit=30):
        self.client.side_effect = calls

        def accept(key, body):
            self.assertNotIn(key, self.state['results'])
            self.state['spent'] += body['usage']['input_tokens'] + body['usage']['output_tokens']
            if body.get('invalid'):
                raise ValueError('invalid')
            self.state['results'][key] = 'merchant'

        batch.run_batches(self.state, self.pending, lambda: self.saves.append(deepcopy(self.state)),
                          accept, lambda body: 10, limit)

    def uploaded(self):
        return [[json.loads(line)['custom_id'] for line in call.args[0].splitlines()]
                for call in self.upload.call_args_list]

    def test_budget_checks_whole_stage_and_skips_finished(self):
        self.state['batch_size'] = 1
        with self.assertRaisesRegex(ValueError, 'budget stop'):
            self.process([], limit=29)
        self.upload.assert_not_called()
        self.state['results']['b'] = 'cached'
        self.process([{'id': 'job'}, done(), rows(ok('a'))], limit=20)
        self.assertEqual(self.uploaded(), [[fingerprint('a')]])
        self.assertEqual(self.state['spent'], 14)
        self.assertEqual(self.state['results']['b'], 'cached')
        self.process([])
        self.assertEqual(self.upload.call_count, 1)

    def test_recovery_reuses_submitted_id_and_checks_request_contents(self):
        with self.assertRaises(TimeoutError):
            self.process([{'id': 'job'}, TimeoutError()])
        self.assertNotIn('id', self.saves[0]['active'])
        self.state = self.saves[-1]
        self.assertEqual(self.state['active']['id'], 'job')
        self.pending['a']['input'] = 'changed'
        with self.assertRaisesRegex(ValueError, 'differs'):
            self.process([])
        self.pending['a']['input'] = 'a'
        self.process([dict(status='validating'), done(), rows(ok('b'), ok('a'))])
        self.assertEqual(self.state['spent'], 18)
        self.assertEqual(set(self.state['results']), {'a', 'b'})
        self.assertNotIn('active', self.state)
        self.assertEqual(self.upload.call_count, 1)

    def test_unknown_submission_cannot_be_repeated(self):
        with self.assertRaises(TimeoutError):
            self.process([TimeoutError()])
        self.state = self.saves[-1]
        with self.assertRaisesRegex(ValueError, 'Unknown submission'):
            self.process([])
        self.assertEqual(self.client.call_count, 1)
        self.assertEqual(self.upload.call_count, 1)

    def test_expired_or_rate_limited_only_retries_confirmed_unprocessed_rows(self):
        expired = dict(custom_id=fingerprint('a'), response=None, error={'code': 'batch_expired'})
        limited = dict(custom_id=fingerprint('a'), response={'status_code': 429,
                       'body': {'error': {'code': 'rate_limit_exceeded'}}})
        self.process([{'id': 'one'}, dict(status='expired', output_file_id='out', error_file_id='err'),
                      rows(ok('b')), rows(expired), {'id': 'two'}, done(), rows(limited),
                      {'id': 'three'}, done(), rows(ok('a'))])
        self.assertEqual(self.uploaded(), [[fingerprint('a'), fingerprint('b')],
                                           [fingerprint('a')], [fingerprint('a')]])
        self.assertEqual(self.state['spent'], 18)
        self.assertEqual(self.state['batch_retries'], {'a': 2})

    def test_queue_rejection_reduces_chunk_then_rechecks_budget(self):
        rejected = dict(status='failed', errors={'data': [{'code': 'token_limit_exceeded'}]},
                        request_counts={'completed': 0})
        self.process([{'id': 'big'}, rejected, {'id': 'first'}, done(), rows(ok('a')),
                      {'id': 'last'}, done(), rows(ok('b'))])
        self.assertEqual([len(chunk) for chunk in self.uploaded()], [2, 1, 1])
        self.assertEqual(self.state['spent'], 18)

    def test_missing_usage_and_invalid_schema_are_quarantined(self):
        invalid = ok('a')
        invalid['response']['body']['invalid'] = True
        with self.assertRaisesRegex(ValueError, 'Partial batch saved'):
            self.process([{'id': 'batch'}, done(), rows(invalid, ok('b', usage=False))])
        self.assertEqual(self.state['spent'], 24)
        self.assertEqual(self.state['quarantine'], {'a': 'invalid_response', 'b': 'missing_usage'})
        with self.assertRaisesRegex(ValueError, 'quarantined'):
            self.process([])
        self.assertEqual(self.upload.call_count, 1)

    def test_ambiguous_error_never_retried(self):
        self.process_partial([{'id': 'job'}, done(error_file_id='err'), rows(ok('a')),
                              rows(dict(custom_id=fingerprint('b'), error={'code': 'server_error'}))])
        self.assertEqual(self.state['spent'], 24)
        self.assertEqual(self.state['results'], {'a': 'merchant'})
        self.assertEqual(self.upload.call_count, 1)

    def process_partial(self, calls):
        with self.assertRaisesRegex(ValueError, 'Partial batch saved'):
            self.process(calls)

    def test_duplicate_across_files_does_not_partially_apply(self):
        with self.assertRaisesRegex(ValueError, 'duplicate'):
            self.process([{'id': 'job'}, done(error_file_id='err'), rows(ok('a')), rows(ok('a'))])
        self.assertEqual(self.state['spent'], 10)
        self.assertEqual(self.state['active']['id'], 'job')

    def test_wall_limit_preserves_job(self):
        with patch.object(batch.time, 'monotonic', return_value=0), patch.object(batch, 'WALL_SECONDS', 20):
            with self.assertRaisesRegex(SystemExit, 'Resume'):
                self.process([{'id': 'job'}, dict(status='in_progress')])
        self.assertEqual(self.saves[-1]['active']['id'], 'job')
