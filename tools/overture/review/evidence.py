"""Join the optional Overture export to the exact packaged records, without paths or addresses."""
import json
from pathlib import Path

root = Path('.merchant-candidates')
expected = {domain: (name, category) for domain, name, category in json.loads(Path('data/overture-us.json').read_text())}
out = {}
with (root / 'us.jsonl').open() as stream:
    for line in stream:
        row = json.loads(line)
        domain = row['domain']
        if expected.get(domain) == (row['name'], row['category']) and row['consistent']:
            out[domain] = {key: row[key] for key in ('sample_label', 'total', 'mapped', 'votes')}
print(f'Found matching Overture evidence for {len(out)} / {len(expected)} merchants')
if len(out) != len(expected):
    raise SystemExit('Incomplete Overture export. Check the release and the input snapshot.')
(root / 'evidence.json').write_text(json.dumps(out, sort_keys=True))
