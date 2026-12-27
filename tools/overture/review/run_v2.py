"""One paid decision per merchant. All money in cumulative microdollars."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os
import sys
import time

from api import api
from enrich_v2 import enrich
from review import save
from v2 import (ROOT, LIMIT, MAX_SEARCH, SEARCH_HOLD, VERSION, LABELS, Counter, catalog, pilot,
                request, reserve, charge, search_request, parse_class, parse_research,
                fingerprint, read, targets, encode)

CONFIG = read(Path(__file__).with_name('v2-request.json'))
STAGE = CONFIG['stage']
STATE = ROOT / 'state.json'
RECORDS = ROOT / 'records.json'


def guard(spent, hold):
    if spent + hold > LIMIT:
        raise ValueError('Budget stop before submission. Checkpoint preserved.')


def fresh():
    return dict(version=VERSION, spent=0, results={}, research={}, usage={}, costs={},
                pending_calls={}, issues={}, created=os.environ.get('GITHUB_RUN_ID', 'offline'))


def prepare():
    ROOT.mkdir(parents=True, exist_ok=True)
    rows, old = catalog()
    sample = pilot(rows, old)
    if STAGE == 'pilot':
        if STATE.exists():
            raise ValueError('Cannot overwrite a paid pilot')
        chosen = sorted(sample)
        state, records = fresh(), {}
    else:
        state, records = read(STATE), read(RECORDS)
        if state['version'] != VERSION or state.get('pending_calls') or state.get('quarantine'):
            raise ValueError('Stale or unreconciled checkpoint')
        if state.get('input') != fingerprint(records):
            raise ValueError('Checkpoint evidence mismatch')
        if STAGE == 'full':
            if (str(CONFIG['source']) != state.get('pilot_run', state['created']) or set(records) != sample
                    or set(state['results']) != sample or not state.get('pilot_ok')
                    or state.get('approval') or CONFIG.get('approved_pilot') != CONFIG['source']):
                raise ValueError('Only a reviewed pilot can authorize expansion')
            state['approval'] = CONFIG['source']
            state.pop('research_done', None)
            chosen = sorted(rows.keys() - sample)
        elif STAGE == 'resume' and state.get('approval') and records.keys() == rows.keys():
            chosen = []
        elif STAGE == 'continue-pilot' and set(records) == sample and not state.get('approval'):
            chosen = []
        else:
            raise ValueError('Invalid resume request')
    for key, row in records.items():
        if {k: row[k] for k in rows[key]} != rows[key]:
            raise ValueError('Source record changed')
    print('Gathering bounded public evidence for', len(chosen), flush=True)
    if STAGE == 'full' and Path('.merchant-candidates/excerpts').exists():
        extras = {}
        for idx in range(8):
            part = read(Path(f'.merchant-candidates/excerpts/excerpts-{idx}.json'))
            if set(part) != set(chosen[idx::8]):
                raise ValueError('Wrong evidence partition')
            for key, detail in part.items():
                if set(detail) - {'summary', 'about'} or sum(len(v) for v in detail.values()) > 600:
                    raise ValueError('Invalid evidence')
                extras[key] = detail
        for k in chosen:
            records[k] = {**rows[k], **extras[k]}
    else:
        with ThreadPoolExecutor(max_workers=32) as pool:
            for i, (k, detail) in enumerate(zip(chosen, pool.map(enrich, (rows[k] for k in chosen))), 1):
                records[k] = {**rows[k], **detail}
                if i % 1000 == 0:
                    print('Website checks', i, flush=True)
    if chosen:
        state['targets'] = targets({k: records[k] for k in chosen}, old,
                                   MAX_SEARCH - len(state['research']))
        state['input'] = fingerprint(records)
        save(RECORDS, records)
        save(STATE, state)
    print('Records', len(records), 'priority lookups', len(state['targets']),
          'additional evidence', sum(bool(r.get('summary') or r.get('about')) for r in records.values()))


def bill(state, body, phase):
    amount = charge(body, research=phase == 'research', standard=phase == 'pilot')
    state['spent'] += amount
    state['costs'][phase] = state['costs'].get(phase, 0) + amount
    totals = state['usage'].setdefault(phase, [0, 0, 0])
    totals[0] += body['usage']['input_tokens']
    totals[1] += body['usage']['output_tokens']
    totals[2] += 1
    guard(state['spent'], 0)


def wave(state, tasks, phase, checkpoint):
    # Persist the reservation before POST. Never silently repeat an uncertain submission.
    def submit(item):
        k, payload = item
        for attempt in range(5):
            try:
                return k, api('responses', dict(payload, service_tier='default'))
            except RuntimeError as exc:
                if 'HTTP 429' in str(exc) and 'rate_limit_exceeded' in str(exc) and attempt < 4:
                    time.sleep(5 * (attempt + 1))
                    continue
                return k, str(exc)
    lookup = phase == 'research'
    holds = {k: SEARCH_HOLD if lookup else reserve(body, True) for k, body in tasks}
    guard(state['spent'], sum(holds.values()))
    state['pending_calls'] = holds
    checkpoint()
    with ThreadPoolExecutor(max_workers=6) as pool:
        for k, body in pool.map(submit, tasks):
            if isinstance(body, str):
                if 'HTTP 400 ' in body or 'HTTP 429 ' in body or 'HTTP 403 ' in body:
                    del state['pending_calls'][k]
                state['issues'][k] = body
                continue
            bill(state, body, phase)
            if lookup:
                try:
                    state['research'][k] = parse_research(body)
                except (ValueError, KeyError, TypeError):
                    state['research'][k] = dict(facts='', sources=[])
            else:
                state['results'][k] = parse_class(body)
            del state['pending_calls'][k]
            state['issues'].pop(k, None)
    checkpoint()
    # An inconclusive search POST is never repeated. Hold its full price and leave the
    # merchant for classification from the evidence we already have.
    if lookup and state.get('approval'):
        for k, issue in list(state['issues'].items()):
            if 'transport failed' in issue or 'HTTP 5' in issue:
                hold = state['pending_calls'].pop(k)
                state['spent'] += hold
                state['costs']['uncertain'] = state['costs'].get('uncertain', 0) + hold
                state['research'][k] = dict(facts='', sources=[], uncertain=True)
                del state['issues'][k]
        checkpoint()
    if state['issues'] or state['pending_calls']:
        raise ValueError('Stopped synchronous calls: ' + str(Counter(state['issues'].values())))


def report(state, rows, is_pilot):
    results = state['results']
    if results.keys() != rows.keys() or state['pending_calls'] or state.get('active') or state.get('quarantine'):
        raise ValueError('Incomplete review')
    researched = state['research']
    found = sum(bool(r['facts']) for r in researched.values())
    labels = Counter(r['label'] for r in results.values())
    stats = dict(records=len(rows), curated=sum(k.startswith('curated:') for k in rows),
                 searches=len(researched), sourced=found, labels=dict(labels),
                 usd=state['spent']/1e6, usage=state['usage'], costs=state['costs'],
                 supplemental=sum(bool(r.get('summary') or r.get('about')) for r in rows.values()),
                 mixed=sum(r['mixed'] for r in results.values()),
                 inspect=sum(flagged(r) for r in results.values()))
    if is_pilot:
        # Oversample difficult cases. Use the absolute lookup ceiling, not this sample's frequency.
        n = stats['searches']
        projected = (state['spent'] + 15150 * state['costs']['pilot']/200
                     + (MAX_SEARCH-n)*state['costs'].get('research', 0)/max(n, 1))
        stats['forecast_usd'] = round(projected / 1e6, 3)
        state['pilot_run'] = os.environ.get('GITHUB_RUN_ID', state['created'])
        state['pilot_ok'] = (len(results) == 100 and n >= 3 and found >= n/2
                             and stats['inspect'] <= 35 and projected < LIMIT)
        stats['pilot_ok'] = state['pilot_ok']
        save(STATE, state)
    save(ROOT / 'summary.json', stats)
    with (ROOT / 'classifications.jsonl').open('w') as out:
        for k, d in sorted(results.items()):
            r = rows[k]
            out.write(encode(dict(key=k, name=r['name'], domain=r['domain'], **d,
                                  inspect=flagged(d), sources=researched.get(k, {}).get('sources', []),
                                  researched=k in researched, fingerprint=fingerprint(request(r, researched.get(k)))))+'\n')
    print('Review summary', encode(stats))


def flagged(d):
    # A trade wholesaler can be labeled wholesale, but club rewards need separate proof.
    reason = d['reason'].casefold()
    boundary = ((d['label'] == 'wholesale' and not any(w in reason for w in ('club', 'membership')))
                or (d['label'] == 'cruise' and any(w in reason for w in ('tour', 'sightseeing', 'excursion')))
                or (d['label'] == 'home-services' and 'mural' in reason))
    return boundary or d['mixed'] or d['confidence'] < 85 or d['label'] not in LABELS


def run():
    state, rows = read(STATE), read(RECORDS)
    is_pilot = STAGE in ('pilot', 'continue-pilot')
    if (state['version'] != VERSION or fingerprint(rows) != state['input'] or state['pending_calls']
            or len(rows) != (100 if is_pilot else 15250) or (not is_pilot and not state.get('approval'))):
        raise ValueError('Review state does not match request')

    def checkpoint():
        save(STATE, state)

    def classify(k, body):
        bill(state, body, 'batch')
        state['results'][k] = parse_class(body)

    def batch(keys):
        from batch_v2 import run_batches
        pending = {k: request(rows[k], state['research'].get(k)) for k in sorted(keys)
                   if k not in state['results']}
        if pending:
            run_batches(state, pending, checkpoint, classify, reserve, LIMIT)

    target = state['targets']
    if not is_pilot and not state.get('first_done'):
        # Classify the straightforward records first. Release unused reservations before search.
        batch(rows.keys() - set(target))
        state['first_done'] = True
        checkpoint()
    if os.environ.get('REVIEW_STOP') == 'first':
        print('Initial batches finished', len(state['results']), 'spent USD', state['spent']/1e6)
        return
    if not state.get('research_done'):
        unresolved = [k for k in target if k not in state['research']]
        floor = sum(reserve(request(rows[k], state['research'].get(k)), is_pilot)
                    for k in rows.keys() - state['results'].keys())
        # Probe the first request on its own, then work in groups of six.
        for n in [0, *range(1, len(unresolved), 6)]:
            keys = unresolved[:1] if n == 0 else unresolved[n:n+6]
            if not keys:
                break
            # The web evidence is truncated to 260 characters. Reserve up to 4 bytes per character.
            if state['spent'] + floor + (SEARCH_HOLD + 2000)*len(keys) > LIMIT:
                print('Search stopped to protect the remaining decision budget')
                break
            wave(state, [(k, search_request(rows[k])) for k in keys], 'research', checkpoint)
            floor += 2000*len(keys)
            if n <= 1 or n % 60 == 1:
                print('Search progress', len(state['research']), 'spent USD', state['spent']/1e6)
        state['research_done'] = True
        checkpoint()
    if os.environ.get('REVIEW_STOP') == 'research':
        print('Searches finished', len(state['research']), 'spent USD', state['spent']/1e6)
        return
    if is_pilot:
        pending = sorted(rows.keys() - state['results'].keys())
        for n in range(0, len(pending), 5):
            wave(state, [(k, request(rows[k], state['research'].get(k)))
                         for k in pending[n:n+5]], 'pilot', checkpoint)
            print('Pilot decisions', len(state['results']), 'spent USD', state['spent']/1e6)
    else:
        batch(target)
    report(state, rows, is_pilot)


if __name__ == '__main__':
    {'prepare': prepare, 'run': run}[sys.argv[1]]()
