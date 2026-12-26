"""Validate the complete archive and export only normalized, reusable decisions to Git."""
import json
import re
from pathlib import Path

from review import (ROOT, MODELS, catalog, decide, encode, key, read, validate, check_budget)

ARCHIVE = Path('data/merchant-reviews.jsonl')


def clean(result):
    if result is None:
        return None
    result = validate(result)
    # Keep public classifications and an explanation. Never export raw metadata, provider IDs or URLs.
    reason = ' '.join(result['reason'].split())
    if re.search(r'https?://|www\.|@|[<>]|\d{7}|sk-|[\u202a-\u202e\u2066-\u2069]', reason, re.I):
        reason = 'See review checkpoint.'
    return dict(label=result['label'], confidence=result['confidence'], reason=reason)


def export():
    snapshot = catalog()
    records = read(ROOT / 'records.json')
    state = read(ROOT / 'state.json')
    summary = read(ROOT / 'summary.json')
    if (set(records) != set(snapshot) or summary['total'] != len(records)
            or 'active' in state or not state.get('approval') or state.get('quarantine')):
        raise ValueError('Only a completed, approved full review can be archived')
    check_budget(state['spent'], 0)
    if len(state['cache'][MODELS[0]]) != len(snapshot) or len(state['cache'][MODELS[1]]) != summary['escalated']:
        raise ValueError('Model coverage mismatch')
    lines = []
    buckets = {}
    for domain, (name, category) in sorted(snapshot.items()):
        row = records[domain]
        if (row['domain'], row['name'], row['category']) != (domain, name, category):
            raise ValueError('Wrong dataset')
        ref = key(row)
        luna = clean(state['cache'][MODELS[0]][ref])
        terra = clean(state['cache'][MODELS[1]].get(ref))
        decision = decide(row, luna, terra)
        if decision == 'correct':
            print('Proposed', domain, category, luna['label'], luna['confidence'], terra['confidence'])
        buckets[decision] = buckets.get(decision, 0) + 1
        lines.append(encode(dict(domain=domain, original=category, fingerprint=ref,
                                 luna=luna, terra=terra, outcome=decision)))
    if buckets != summary['outcomes']:
        raise ValueError('Archive does not match review summary')
    ARCHIVE.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('Validated', len(lines), 'unique records, outcomes', buckets)


def restore(records, cache):
    """Only reuse judgments with exactly the current prompt, models and merchant evidence."""
    if not ARCHIVE.exists():
        return
    with ARCHIVE.open(encoding='utf-8') as fh:
        for line in fh:
            row = json.loads(line)
            current = records.get(row['domain'])
            if current is None or row['fingerprint'] != key(current):
                continue
            for model, field in zip(MODELS, ('luna', 'terra')):
                if row[field] is not None:
                    cache[model].setdefault(row['fingerprint'], validate(row[field]))


if __name__ == '__main__':
    export()
