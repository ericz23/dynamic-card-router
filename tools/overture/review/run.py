"""Execute a pilot, or an explicitly approved continuation with the original pilot ledger."""
from concurrent.futures import ThreadPoolExecutor
from review import (ROOT, CONFIG, MODELS, read, save, key, request, reserve, parse, validate,
                    cost, check_budget, escalate, report, catalog, pilot)
from api import api


def accept(state, model, ref, body, standard):
    usage = body['usage']
    inputs, outputs = usage['input_tokens'], usage['output_tokens']
    if not all(type(n) is int and n >= 0 for n in (inputs, outputs)):
        raise ValueError('Missing billed usage')
    writes = (usage.get('input_tokens_details') or {}).get('cache_write_tokens', 0)
    charge = cost(model, inputs + writes * 0.25, outputs, standard)
    state['spent'] += charge
    totals = state['usage'].setdefault(model, [0, 0])
    totals[0] += inputs
    totals[1] += outputs
    state['cache'][model][ref] = parse(body)
    check_budget(state['spent'], 0)


def run_pilot(state, model, pending):
    if not pending:
        return
    requests = [(f, request(record, model)) for f, record in pending.items()]
    hold = sum(reserve(body, True) for _, body in requests)
    check_budget(state['spent'], hold)
    if hold > 400_000:
        raise ValueError('Unexpected pilot request size')
    print(f'{model}: {len(requests)} standard pilot requests. Reserve USD {hold / 1e6:.4f}', flush=True)
    # Check permissions on the first request before opening a small concurrent wave.
    def submit(pair):
        ref, payload = pair
        return ref, api('responses', dict(payload, service_tier='default'))
    for offset in range(0, len(requests), 5):
        wave = requests[offset:offset+5]
        if offset == 0:
            ref, data = submit(wave.pop(0))
            accept(state, model, ref, data, True)
        with ThreadPoolExecutor(max_workers=5) as pool:
            for ref, data in pool.map(submit, wave):
                accept(state, model, ref, data, True)
        save(ROOT / 'state.json', state)


def run():
    config = read(CONFIG)
    stage = config['stage']
    records = read(ROOT / 'records.json')
    rows = catalog()
    if set(records) != (pilot(rows) if stage in ('pilot', 'recheck') else set(rows)):
        raise ValueError('Unexpected input set')
    state_file = ROOT / 'state.json'
    state = read(state_file) if state_file.exists() else dict(
        spent=0, usage={}, cache={m: {} for m in MODELS})
    if stage == 'pilot' and state_file.exists():
        raise ValueError('Refusing to repeat a paid pilot')
    if stage != 'pilot' and not state_file.exists():
        raise ValueError('Checkpoint missing')
    if stage == 'resume' and 'approval' not in state:
        raise ValueError('Missing pilot approval')
    if stage in ('pilot', 'full'):
        from archive import restore
        restore(records, state['cache'])
    if state.get('quarantine'):
        raise ValueError('Unresolved records. Check the saved ledger before a paid retry.')
    # A prompt/schema revision changes every key. Never expand a legacy pilot into
    # a full paid run without evaluating the revised classification instructions.
    if stage in ('full', 'resume'):
        if any(key(records[d]) not in state['cache'][MODELS[0]] for d in pilot(rows)):
            raise ValueError('Pilot predates the current review. Run a fresh pilot before continuing.')
    if stage == 'full':
        state['approval'] = config['approved_pilot']
        save(state_file, state)
    for index, model in enumerate(MODELS):
        pending = {}
        for record in records.values():
            ref = key(record)
            if index and not escalate(record, state['cache'][MODELS[0]][ref]):
                continue
            if ref in state['cache'][model]:
                validate(state['cache'][model][ref])
            else:
                pending[ref] = record
        if stage in ('pilot', 'recheck'):
            run_pilot(state, model, pending)
        else:
            from batch import run_batch
            run_batch(state, model, pending, accept)
        save(state_file, state)
        print('Tokens (input, output)', state['usage'], flush=True)
    report(records, state['cache'], state['spent'], stage)


if __name__ == '__main__':
    run()
