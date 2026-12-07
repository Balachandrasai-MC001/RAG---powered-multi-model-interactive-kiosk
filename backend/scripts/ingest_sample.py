"""Load backend/data/sample_records.json (or a given file) into Postgres.

Usage (from backend/):  python -m scripts.ingest_sample [path/to/records.json]
"""
import asyncio
import json
import sys
from pathlib import Path

from app import db
from app.routers.ingest import upsert_records
from app.schemas import CollegeRecord

DEFAULT = Path(__file__).resolve().parents[1] / "data" / "sample_records.json"


async def main(path: Path) -> None:
    records = [CollegeRecord(**r) for r in json.loads(path.read_text(encoding="utf-8"))]
    await db.init_pool()
    try:
        ids = await upsert_records(records)
    finally:
        await db.close_pool()
    print(f"Ingested {len(ids)} records from {path.name}: {', '.join(ids)}")


if __name__ == "__main__":
    asyncio.run(main(Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT))
