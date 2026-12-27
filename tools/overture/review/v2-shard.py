"""Public excerpts for a disjoint fraction of the unreviewed records. No API access."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys

from enrich_v2 import enrich
from review import save
from v2 import catalog, pilot

index = int(sys.argv[1])
if index not in range(8):
    raise ValueError('Invalid partition')
rows, old = catalog()
keys = sorted(rows.keys() - pilot(rows, old))[index::8]
with ThreadPoolExecutor(max_workers=32) as pool:
    hints = dict(zip(keys, pool.map(enrich, (rows[k] for k in keys))))
save(Path(f'excerpts-{index}.json'), hints)
print('Additional evidence', sum(map(bool, hints.values())), 'of', len(keys))
