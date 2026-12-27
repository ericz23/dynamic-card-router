"""Write a release candidate only from explicit, fingerprint-bound approvals."""
import json
from pathlib import Path

from archive import ARCHIVE
from review import CATEGORIES, DATA, ROOT, read


def apply(rows, approvals, reviews):
    result = []
    remaining = dict(approvals)
    for domain, name, category in rows:
        if domain not in remaining:
            result.append([domain, name, category])
            continue
        decision = remaining.pop(domain)
        review = reviews[domain]
        if (decision['fingerprint'] != review['fingerprint'] or category != review['original']
                or decision['name'] != name or not decision['reason'].strip()):
            raise ValueError('Stale or incomplete approval for ' + domain)
        replacement = decision['category']
        if replacement is None and review['outcome'] in ('inspect', 'abstain', 'exclude'):
            continue
        if (review['outcome'] != 'correct' or replacement not in CATEGORIES
                or replacement != review['luna']['label'] or replacement != review['terra']['label']):
            raise ValueError('Unconfirmed correction for ' + domain)
        result.append([domain, name, replacement])
    if remaining:
        raise ValueError('Approval references a missing merchant')
    return result


if __name__ == '__main__':
    from review import encode
    reviews = {r['domain']: r for r in map(json.loads, ARCHIVE.read_text().splitlines())}
    candidate = apply(read(DATA), read(Path('data/merchant-overrides.json')), reviews)
    ROOT.mkdir(exist_ok=True, parents=True)
    destination = ROOT / 'overture-us.json'
    destination.write_text('[\n' + ',\n'.join(map(encode, candidate)) + '\n]\n')
    print('Review candidate only:', destination, len(candidate), 'rows')
