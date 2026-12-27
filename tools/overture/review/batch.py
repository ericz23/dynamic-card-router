"""Budgeted, resumable Responses API batches. Skip cached records and never auto-retry a POST."""
import json
import time
import uuid

from api import api
from review import ROOT, MODELS, check_budget, encode, fingerprint, request, reserve, save


def upload(lines):
    boundary = uuid.uuid4().hex
    multipart = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="purpose"\r\n\r\nbatch\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="merchants.jsonl"\r\n'
        f'Content-Type: application/jsonl\r\n\r\n{lines}\r\n--{boundary}--\r\n')
    return api('files', multipart.encode(), f'multipart/form-data; boundary={boundary}')['id']


def collect(result, expected, partial=False):
    """Verify every custom ID before updating the cache. Output order is arbitrary."""
    out = {}
    for line in result.splitlines():
        obj = json.loads(line)
        ref = obj['custom_id']
        response = obj.get('response')
        if ref not in expected or ref in out or not response or response.get('status_code') != 200:
            raise ValueError('Unexpected, duplicate or failed batch record. Check batch state.')
        out[ref] = response['body']
    if not partial and set(out) != set(expected):
        raise ValueError('Missing batch records. Stop without resubmitting.')
    return out


def run_batch(state, model, pending, accept):
    if not pending:
        return
    def checkpoint():
        save(ROOT / 'state.json', state)

    # Never start a stage unless there is room for all its sub-batches.
    ceiling = sum(reserve(request(row, model)) for row in pending.values())
    check_budget(state['spent'], ceiling)
    print(f'{model}: {len(pending)} uncached decisions. Reserve USD {ceiling/1e6:.4f}', flush=True)
    refs = sorted(pending)
    size = 15000 if model == MODELS[0] else 3000
    for pos in range(0, len(refs), size):
        chunk = refs[pos:pos+size]
        tag = fingerprint([model, chunk])
        job = state.get('active')
        if not job:
            lines = ''.join(encode(dict(custom_id=ref, method='POST', url='/v1/responses',
                                        body=request(pending[ref], model))) + '\n' for ref in chunk)
            file_id = upload(lines)
            state['active'] = job = dict(tag=tag, model=model, file=file_id)
            checkpoint()
            created = api('batches', dict(input_file_id=file_id, endpoint='/v1/responses',
                                          completion_window='24h', metadata={'review': tag}))
            job['id'] = created['id']
            checkpoint()
        if job['tag'] != tag or 'id' not in job:
            raise ValueError('Unresolved submission. Reconcile in the API dashboard before resuming.')
        while True:
            status = api('batches/' + job['id'])
            print('Batch', status['status'], status.get('request_counts'), flush=True)
            if status['status'] == 'completed':
                break
            if status['status'] not in ('validating', 'in_progress', 'finalizing'):
                errors = (status.get('errors') or {}).get('data') or []
                raise ValueError('Stopped batch. Inspect API dashboard. Error codes: ' +
                                 ', '.join(str(e.get('code')) for e in errors[:3]))
            if time.monotonic() >= DEADLINE:
                raise SystemExit('Batch still pending. Resume this checkpoint without resubmitting.')
            time.sleep(45)
        raw = api('files/' + status['output_file_id'] + '/content', raw=True) if status.get('output_file_id') else b''
        answers = collect(raw, set(chunk), partial=True)
        for ref in chunk:
            body = answers.get(ref)
            if not body or 'usage' not in body:
                # No usage returned. Keep the entire reservation until an operator reconciles it.
                state['spent'] += reserve(request(pending[ref], model))
                state.setdefault('quarantine', {})[ref] = 'missing_usage'
                continue
            try:
                accept(state, model, ref, body, False)
            except (KeyError, ValueError, TypeError):
                state.setdefault('quarantine', {})[ref] = 'invalid_response'
        state.setdefault('finished', []).append(job)
        del state['active']
        checkpoint()
        if state.get('quarantine'):
            raise ValueError('Partial batch saved. Reconcile quarantined records before any further submission.')


# Keep time available for the runner to upload a checkpoint. Both stages share this deadline.
DEADLINE = time.monotonic() + 150 * 60
