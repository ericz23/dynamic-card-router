"""Prepare public evidence with no API key in the process."""
from metadata import collect
from review import ROOT, CONFIG, catalog, pilot, read, save, key


def prepare():
    config = read(CONFIG)
    stage = config['stage']
    if stage not in ('pilot', 'recheck', 'full', 'resume'):
        raise ValueError('Invalid stage')
    rows = catalog()
    subset = pilot(rows) if stage in ('pilot', 'recheck') else set(rows)
    source = read(ROOT / 'evidence.json')
    prior = read(ROOT / 'records.json') if (ROOT / 'records.json').exists() else {}
    records = {}
    for d in sorted(subset):
        name, category = rows[d]
        stats = source[d]
        if not 0 < stats['votes'] <= stats['mapped'] <= stats['total']:
            raise ValueError('Invalid listing counts')
        records[d] = dict(name=name, domain=d, category=category, **stats)
    pending = [d for d, row in records.items() if d not in prior or
               any(prior[d].get(k) != v for k, v in row.items())]
    print(f'Collecting public metadata for {len(pending)} of {len(subset)} domains', flush=True)
    if stage == 'full' and (ROOT.parent / 'hints').exists():
        new = {}
        for index in range(8):
            new.update(read(ROOT.parent / 'hints' / f'hints-{index}.json'))
        if set(new) != set(pending):
            raise ValueError('Metadata partitions do not match the remaining merchants')
    else:
        new = collect(pending)
    for d, record in records.items():
        record['homepage'] = new[d] if d in new else prior[d]['homepage']
    if stage == 'resume' and (pending or not read(ROOT / 'state.json').get('approval')):
        raise ValueError('Resume requires a checked, unchanged full-run snapshot')
    if stage == 'full':
        stats = read(ROOT / 'summary.json')
        if (stats['stage'] not in ('pilot', 'recheck') or stats['total'] != 100 or stats['projected_usd'] > 10
                or any(key(records[d]) != key(prior[d]) for d in pilot(rows))
                or config.get('approved_pilot') != config['source']):
            raise ValueError('Pilot evidence, approval or projection failed')
    save(ROOT / 'records.json', records)
    print(f"Homepage metadata for {sum(bool(r['homepage']) for r in records.values())}/{len(records)} domains")


if __name__ == '__main__':
    prepare()
