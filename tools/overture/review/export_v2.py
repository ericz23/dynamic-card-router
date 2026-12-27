"""Validate the complete V2 checkpoint and export a reviewable CSV without raw website excerpts."""
import argparse
import csv
import json
import re
import subprocess
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

from review import fingerprint, read
from run_v2 import flagged
from v2 import LIMIT, MAX_SEARCH, OUTCOMES, VERSION, request

ARCHIVE = Path('data/merchant-classifications-v2.csv')
COLUMNS = ('key', 'name', 'url', 'overture_type', 'previous_category', 'previous_outcome',
           'classification', 'confidence', 'mixed', 'review', 'reason',
           'website_text', 'web_search', 'source_1', 'source_2', 'source_3', 'source_4', 'fingerprint')


def cell(value):
    # Data fields may come from public sites. Don't let a spreadsheet evaluate them.
    s = ' '.join(str(value).split())
    return "'" + s if s.startswith(('=', '+', '-', '@', '＝', '＋', '－', '＠')) else s


def merchant_index():
    # Read the exact service surfaces, including separate paths on shared domains.
    code = ("import {merchantCoverage} from './packages/merchants/src/catalog.ts'; "
            "console.log(JSON.stringify(merchantCoverage))")
    curated = json.loads(subprocess.check_output(
        ['node', '--experimental-strip-types', '--input-type=module', '-e', code]))
    outcomes = {r['domain']: r['outcome'] for r in map(json.loads,
                Path('data/merchant-reviews.jsonl').read_text().splitlines())}
    entries = {d: (n, 'https://' + d, c, outcomes[d]) for d, n, c in read(Path('data/overture-us.json'))}
    if len(entries) != 15000 or entries.keys() != outcomes.keys():
        raise ValueError('Source snapshot changed')
    entries.update({'curated:' + c['id']: (c['name'], c['url'], c['category'], 'curated') for c in curated})
    if len(entries) != 15250:
        raise ValueError('Missing service')
    return entries


def validate(state, summary, records, index):
    if (state['version'] != VERSION or state['input'] != fingerprint(records)
            or state.get('active') or state.get('quarantine') or state['pending_calls']
            or state['issues'] or not state.get('approval') or not state.get('pilot_ok')
            or not state.get('research_done') or not state.get('first_done')
            or not (0 < state['spent'] <= LIMIT) or sum(state['costs'].values()) != state['spent']
            or len(state['research']) > MAX_SEARCH or not state['research'].keys() <= index.keys()
            or records.keys() != index.keys() or state['results'].keys() != index.keys()
            or state['usage']['pilot'][2] != 100 or state['usage']['batch'][2] != 15150
            or summary['usd'] != state['spent'] / 1e6 or summary['records'] != len(index)
            or summary['searches'] != len(state['research']) or summary['curated'] != 250):
        raise ValueError('Only a complete, budgeted V2 checkpoint can be published')


def render(folder, index):
    state, summary, records = [read(folder / (name + '.json')) for name in ('state', 'summary', 'records')]
    validate(state, summary, records, index)
    seen = set()
    with (folder / 'classifications.jsonl').open() as f:
        for line in f:
            decision = json.loads(line)
            key = decision['key']
            name, url, old, outcome = index[key]
            row, result = records[key], state['results'][key]
            web = state['research'].get(key)
            ref = fingerprint(request(row, web))
            if (key in seen or row['name'] != name or row['domain'] != urlsplit(url).hostname
                    or row.get('url', url) != url or decision['fingerprint'] != ref
                    or decision['inspect'] != flagged(result)
                    or any(decision[k] != result[k] for k in ('label', 'confidence', 'mixed', 'reason'))):
                raise ValueError('Unexpected merchant, review flag or request fingerprint')
            seen.add(key)
            lookup = 'skipped' if web is None else ('sourced' if web['facts'] else 'inconclusive')
            # Search can also return account or password landing pages. Exclude them from public links.
            sources = [url for url in web['sources'] if not re.search(
                r'/(?:my-account|login|patient|patient-portal|password|signin|sign-in|orders|checkout)(?:/|$)',
                urlsplit(url).path, re.I)] if lookup == 'sourced' else []
            if len(sources) > 4:
                raise ValueError('Unexpected source count')
            yield [cell(v) for v in (key, name, url, row.get('sample_label', ''), old, outcome, result['label'],
                   result['confidence'], int(result['mixed']), 'inspect' if flagged(result) else 'candidate',
                   result['reason'], int(any(row.get(x) for x in ('homepage', 'summary', 'about'))),
                   lookup, *sources, *([''] * (4 - len(sources))), ref)]
    if seen != index.keys():
        raise ValueError('Incomplete classifications')


def check(file, index):
    seen, labels, flags = set(), Counter(), Counter()
    with file.open(newline='') as f:
        reader = csv.DictReader(f)
        if tuple(reader.fieldnames or []) != COLUMNS:
            raise ValueError('Wrong CSV format')
        for row in reader:
            k = row['key']
            name, url, previous, outcome = index[k]
            if (k in seen or (row['name'], row['url'], row['previous_category'], row['previous_outcome'])
                    != (cell(name), url, previous, outcome)
                    or row['classification'] not in OUTCOMES or row['mixed'] not in ('0', '1')
                    or row['website_text'] not in ('0', '1') or not 0 <= int(row['confidence']) <= 100
                    or row['web_search'] not in ('skipped', 'sourced', 'inconclusive')
                    or (row['web_search'] == 'sourced') != bool(row['source_1'])
                    or row['review'] not in ('candidate', 'inspect') or not row['reason']
                    or not re.fullmatch('[0-9a-f]{64}', row['fingerprint'])
                    or any(cell(v) != v for v in row.values())):
                raise ValueError('Unsafe or inconsistent CSV row')
            for field in ('source_1', 'source_2', 'source_3', 'source_4'):
                value = row[field]
                u = urlsplit(value)
                if value and (u.scheme not in ('http', 'https') or not u.hostname or u.username
                              or u.password or u.query or u.fragment):
                    raise ValueError('Unexpected source URL')
            result = dict(label=row['classification'], confidence=int(row['confidence']),
                          mixed=row['mixed']=='1', reason=row['reason'])
            if flagged(result) != (row['review'] == 'inspect'):
                raise ValueError('Review flag mismatch')
            labels[row['classification']] += 1
            flags[row['review']] += 1
            seen.add(k)
    if seen != index.keys():
        raise ValueError('Archive missing merchants')
    print('Verified unique classifications', len(seen), dict(flags), dict(labels))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--checkpoint', type=Path, help='Export a completed merchant-v2 artifact')
    args = parser.parse_args()
    index = merchant_index()
    if args.checkpoint:
        tmp = ARCHIVE.with_suffix('.tmp')
        with tmp.open('w', newline='') as f:
            writer = csv.writer(f, lineterminator='\n')
            writer.writerow(COLUMNS)
            writer.writerows(render(args.checkpoint, index))
        check(tmp, index)
        tmp.replace(ARCHIVE)
    else:
        check(ARCHIVE, index)
