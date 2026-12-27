"""Submit one budgeted classification per merchant, with resumable Batch API jobs."""
import json
import time

from api import api
from batch import collect, upload
from review import encode, fingerprint

CHUNK = 2500
WALL_SECONDS = 220 * 60
MAX_RETRIES = 3
QUEUE_ERRORS = {'token_limit_exceeded', 'enqueued_token_limit_exceeded', 'rate_limit_exceeded'}


def wait(deadline, seconds=0):
    if time.monotonic() + seconds >= deadline:
        raise SystemExit('Batch time window reached. Resume the saved checkpoint.')
    if seconds:
        time.sleep(seconds)


def get(path, deadline, raw=False):
    # Polling and downloading never start another paid job.
    for attempt in range(MAX_RETRIES + 1):
        wait(deadline)
        try:
            return api(path, raw=raw)
        except RuntimeError as exc:
            transient = ('transport failed' in str(exc) or 'HTTP 5' in str(exc)
                         or 'HTTP 429 (rate_limit_exceeded)' in str(exc))
            if not transient or attempt == MAX_RETRIES:
                raise
            wait(deadline, 10 * 2**attempt)


def completed(job, deadline):
    while True:
        status = get('batches/' + job['id'], deadline)
        if status.get('input_file_id', job['file']) != job['file']:
            raise ValueError('Batch input differs from checkpoint')
        print('Batch', status['status'], status.get('request_counts'), flush=True)
        if status['status'] not in ('validating', 'in_progress', 'finalizing'):
            return status
        wait(deadline, 30)


def rejected(status):
    # Retry a definitively rejected queue submission, never a partially run job.
    counts = status.get('request_counts') or {}
    codes = {e.get('code') for e in (status.get('errors') or {}).get('data') or []}
    return (status['status'] == 'failed' and bool(codes) and codes <= QUEUE_ERRORS
            and not counts.get('completed') and not status.get('output_file_id')
            and not status.get('error_file_id'))


def outcomes(status, expected, deadline):
    """Validate both files before updating the ledger, including per-row 429s."""
    seen, retry, ok = set(), set(), []
    for field in ('output_file_id', 'error_file_id'):
        if not status.get(field):
            continue
        raw = get('files/' + status[field] + '/content', deadline, raw=True)
        for line in raw.splitlines():
            item = json.loads(line)
            ref = item['custom_id']
            if ref not in expected or ref in seen:
                raise ValueError('Unexpected or duplicate merchant in batch files')
            seen.add(ref)
            response = item.get('response') or {}
            body = response.get('body') or {}
            error = item.get('error') or body.get('error') or {}
            if response.get('status_code') == 200:
                ok.append(line)
            elif not body.get('usage') and (
                (not response and error.get('code') == 'batch_expired')
                or (response.get('status_code') == 429 and error.get('code') == 'rate_limit_exceeded')
            ):
                retry.add(ref)
    return collect(b'\n'.join(ok), expected, partial=True), retry


def settle(state, key, body, hold, accept):
    before = state['spent']
    if not isinstance(body, dict) or not body.get('usage'):
        reason = 'missing_usage'
    else:
        try:
            accept(key, body)
            if key in state['results'] and state['spent'] > before:
                return
        except (KeyError, TypeError, ValueError):
            pass
        reason = 'invalid_response'
    # Invalid schema with known usage may already have been debited by accept.
    if state['spent'] == before:
        state['spent'] += hold
    state['results'].pop(key, None)
    state.setdefault('quarantine', {})[key] = reason


def run_batches(state, pending, checkpoint, accept, reserve, limit):
    """Hold the entire remaining cost before each submission. All amounts are microdollars."""
    deadline = time.monotonic() + WALL_SECONDS
    if state.get('quarantine'):
        raise ValueError('Reconcile quarantined rows before submitting another batch')
    holds = {key: reserve(body) for key, body in pending.items() if key not in state['results']}
    while holds or state.get('active'):
        wait(deadline)
        job = state.get('active')
        if job:
            keys = job['keys']
            if not job.get('id'):
                raise ValueError('Unknown submission status. Reconcile the saved review tag before resuming.')
            if not set(keys) <= holds.keys():
                raise ValueError('Active batch differs from pending merchants')
        else:
            total = state['spent'] + sum(holds.values())
            if total > limit:
                raise ValueError(f'Batch budget stop. Spent plus reserve USD {total / 1e6:.6f}')
            keys = sorted(holds)[:state.get('batch_size', CHUNK)]
        tag = fingerprint([(key, pending[key]) for key in keys])
        refs = {fingerprint(key): key for key in keys}
        if job:
            if job['tag'] != tag:
                raise ValueError('Active batch differs from pending requests')
        else:
            lines = ''.join(encode(dict(custom_id=ref, method='POST', url='/v1/responses',
                                        body=pending[key])) + '\n' for ref, key in refs.items())
            print(f'Submitting {len(keys)} of {len(holds)} pending merchants. '
                  f'Spent plus reserve USD {total / 1e6:.4f}', flush=True)
            file_id = upload(lines)
            wait(deadline)
            state['active'] = job = dict(file=file_id, tag=tag, keys=keys)
            checkpoint()  # A timeout during POST leaves a tag, never a license to POST again.
            try:
                created = api('batches', dict(input_file_id=file_id, endpoint='/v1/responses',
                                               completion_window='24h', metadata={'review': tag}))
            except RuntimeError as exc:
                if 'HTTP 429 (rate_limit_exceeded)' not in str(exc):
                    raise
            else:
                job['id'] = created['id']
                checkpoint()

        status = completed(job, deadline) if 'id' in job else None
        if status is None or rejected(status):
            attempts = state['queue_retries'] = state.get('queue_retries', 0) + 1
            state['batch_size'] = max(1, len(keys) // 2)
            del state['active']
            checkpoint()
            if attempts > MAX_RETRIES:
                raise ValueError('Queue limit persisted. Resume after checking API limits.')
            wait(deadline, 30 * 2**(attempts - 1))
            continue
        if status['status'] not in ('completed', 'expired'):
            raise ValueError('Batch stopped. Reconcile the saved job before continuing.')

        answers, retry = outcomes(status, set(refs), deadline)
        for ref, key in refs.items():
            if ref in retry:
                counts = state.setdefault('batch_retries', {})
                counts[key] = counts.get(key, 0) + 1
                continue
            settle(state, key, answers.get(ref), holds.pop(key), accept)
        state.setdefault('finished', []).append(dict(id=job['id'], tag=tag, file=job['file'],
                                                     count=len(keys), retry=len(retry)))
        state['queue_retries'] = 0
        del state['active']
        checkpoint()
        if state.get('quarantine'):
            raise ValueError('Partial batch saved. Reconcile quarantined merchants before continuing.')
        if state['spent'] > limit:
            raise ValueError('Usage exceeded the reserved budget')
        if retry:
            attempts = max(state['batch_retries'][refs[ref]] for ref in retry)
            if attempts > MAX_RETRIES:
                raise ValueError('Unprocessed rows remain. Check the saved batch errors before resuming.')
            wait(deadline, 15 * 2**(attempts - 1))
