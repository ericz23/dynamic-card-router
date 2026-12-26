"""Partition the non-pilot sites. Every hostname is visited by at most one worker."""
import sys
from pathlib import Path

from metadata import collect
from review import catalog, pilot, save


if __name__ == '__main__':
    rows = catalog()
    part = int(sys.argv[1])
    domains = sorted(rows.keys() - pilot(rows))[part::8]
    hints = collect(domains)
    print(sum(map(bool, hints.values())), 'homepages with metadata out of', len(domains))
    save(Path(f'hints-{part}.json'), hints)
