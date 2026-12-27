"""Optional refresh only. Output one candidate per domain without paths or addresses."""
import argparse
import json
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[2]
RELEASE = "2026-12-16.0"
SOURCE = f"s3://overturemaps-us-west-2/release/{RELEASE}/theme=places/type=place/*.parquet"


def extract(source, output):
    rules = json.loads(Path(__file__).with_name("categories.json").read_text())
    with duckdb.connect(config={"threads": 4, "memory_limit": "2GB"}) as db:
        if source.startswith("s3://"):
            db.execute("SET s3_region = 'us-west-2'")
        for level in ("primary", "basic"):
            db.execute(f"CREATE TABLE map_{level} (label VARCHAR PRIMARY KEY, category VARCHAR)")
            db.executemany(
                f"INSERT INTO map_{level} VALUES (?, ?)",
                [(item, category) for category, items in rules[level].items() for item in items],
            )
        db.read_parquet(source).create_view("places")
        # Count unmapped listings on a candidate site too. A hotel with many
        # unrelated restaurant listings is a poor domain-wide dining signal.
        db.execute(r"""
            CREATE TEMP TABLE listings AS
            SELECT regexp_extract(lower(websites[1]),
                      '^https?://(?:www[0-9]*\.)?([a-z0-9-]+\.[a-z]{2,24})(?:[/?#]|$)', 1) AS domain,
                   trim(names."primary") AS name, taxonomy."primary" AS label,
                   coalesce(p.category, b.category) AS category, confidence
            FROM places
            LEFT JOIN map_primary p ON taxonomy."primary" = p.label
            LEFT JOIN map_basic b ON basic_category = b.label
            WHERE addresses[1].country = 'US' AND websites[1] IS NOT NULL
              AND operating_status = 'open' AND confidence >= 0.8 AND names."primary" IS NOT NULL
        """)
        # Group before choosing the most common name. Explicit tie breaks
        # make the result independent of file order and parallel execution.
        db.execute("""CREATE TEMP VIEW candidates_by_domain AS
            WITH candidates AS (
                SELECT domain, name, category, count(*) AS votes, max(confidence) AS score,
                       min(label) AS sample_label
                FROM listings
                WHERE domain <> '' AND domain IN (SELECT domain FROM listings WHERE category IS NOT NULL)
                GROUP BY domain, name, category
            ), ranked AS (
                SELECT *, sum(votes) OVER w AS total,
                       sum(votes) FILTER (category IS NOT NULL) OVER w AS mapped,
                       min(category) OVER w AS first_category, max(category) OVER w AS last_category
                FROM candidates WINDOW w AS (PARTITION BY domain)
            )
            SELECT domain, name, category, total, score, sample_label, votes, mapped, first_category = last_category AS consistent
            FROM ranked WHERE category IS NOT NULL
            QUALIFY row_number() OVER (PARTITION BY domain ORDER BY votes DESC, score DESC, name, category) = 1
            ORDER BY domain
        """)
        output.parent.mkdir(parents=True, exist_ok=True)
        db.execute("COPY candidates_by_domain TO ? (FORMAT JSON)", [str(output)])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", default=SOURCE, help="Local Parquet glob or Overture S3 path")
    args = parser.parse_args()
    extract(args.source, ROOT / ".merchant-candidates" / "us.jsonl")
