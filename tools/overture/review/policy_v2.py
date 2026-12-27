"""Compile the reviewed Overture exceptions without changing either source snapshot."""
import argparse
from collections import Counter
import csv
import json
from pathlib import Path
import re

from export_v2 import ARCHIVE, check, merchant_index
from v2 import LABELS

OUTPUT = Path('data/overture-policy-v2.json')
# Neither industrial equipment nor specialized repair work establishes a home bonus.
SPECIALISTS = {
    'ditchwitchworx.com': 'home-improvement',
    'sunbeltsolomon.com': 'home-improvement',
    'woodscrw.com': 'home-improvement',
    'championaquariums.com': 'home-services',
    'mcgovernhardware.com': 'home-services',
    'tictocmurals.com': 'home-services',
}


def services(label, reason):
    # Only allow a second service when the archived evidence mentions it.
    # The worker also requires a matching, unambiguous checkout route.
    options = []
    if label == 'convenience' and re.search(r'\b(gas|fuel)\b', reason):
        options.append('gas')
    if label in ('dining', 'grocery', 'bakery') and re.search(r'\bcatering\b', reason):
        options.append('catering')
    if label in ('hotel', 'grocery', 'convenience', 'specialty-food') and re.search(
            r'\b(restaurants?|dining|café|cafe|taqueria|food court|prepared[ -](?:meals?|food)|cafeteria)\b',
            reason):
        options.append('dining')
    return options


def decision(row):
    key, label = row['key'], row['classification']
    reason = row['reason'].casefold()
    if label in ('ambiguous', 'shared_platform'):
        return dict(kind=label)
    if label not in LABELS:
        raise ValueError('Unsupported classification')
    if label == 'wholesale':
        if 'membership' in reason or 'club' in reason:
            raise ValueError('Review club eligibility for ' + key)
        return dict(kind='supplier')
    if key in SPECIALISTS:
        if SPECIALISTS[key] != label:
            raise ValueError('Review specialist mapping for ' + key)
        return dict(kind='specialist')
    if int(row['confidence']) < 85:
        return dict(kind='suggestion', category=label)
    if key == 'princewilliamsound.com' and label == 'cruise' and 'sightseeing' in reason:
        return dict(kind='excursion', category='activities')
    if row['mixed'] == '1':
        result = dict(kind='mixed', category=label)
        extra = services(label, reason)
        if extra:
            result['services'] = extra
        return result
    raise ValueError('Unhandled review boundary for ' + key)


def compile_policy():
    check(ARCHIVE, merchant_index())
    with ARCHIVE.open(newline='') as f:
        policy = {r['key']: decision(r) for r in csv.DictReader(f)
                  if r['review'] == 'inspect' and r['previous_outcome'] != 'curated'}
    counts = Counter(v['kind'] for v in policy.values())
    if len(policy) != 1039 or counts != dict(mixed=441, suggestion=441, supplier=30, specialist=6,
                                              excursion=1, ambiguous=118, shared_platform=2):
        raise ValueError('Review changed exceptions before promotion')
    print('Overture review policy', dict(counts))
    lines = [json.dumps(k) + ':' + json.dumps(policy[k], separators=(',', ':')) for k in sorted(policy)]
    return '{\n' + ',\n'.join(lines) + '\n}\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='Regenerate the checked-in worker data')
    content = compile_policy()
    if parser.parse_args().write:
        OUTPUT.write_text(content)
    elif OUTPUT.read_text() != content:
        raise SystemExit('Stale Overture policy. Review changes and run policy_v2.py --write.')
