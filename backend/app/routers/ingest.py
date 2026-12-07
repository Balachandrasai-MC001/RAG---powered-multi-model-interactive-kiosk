from fastapi import APIRouter, Header, HTTPException

from ..config import settings
from ..db import pool, vec_literal
from ..schemas import IngestRequest, IngestResponse
from ..services import embeddings

router = APIRouter()

UPSERT = """
INSERT INTO college_records
  (id, department, category, effective_date, expiry_date, office_location,
   office_hours, source_document, title, content, embedding, updated_at)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::vector, now())
ON CONFLICT (id) DO UPDATE SET
  department=EXCLUDED.department, category=EXCLUDED.category,
  effective_date=EXCLUDED.effective_date, expiry_date=EXCLUDED.expiry_date,
  office_location=EXCLUDED.office_location, office_hours=EXCLUDED.office_hours,
  source_document=EXCLUDED.source_document, title=EXCLUDED.title,
  content=EXCLUDED.content, embedding=EXCLUDED.embedding, updated_at=now()
"""


async def upsert_records(records) -> list[str]:
    vecs = await embeddings.embed([embeddings.record_embedding_text(r) for r in records])
    async with pool().acquire() as conn:
        async with conn.transaction():
            for r, v in zip(records, vecs):
                await conn.execute(
                    UPSERT, r.id, r.department, r.category, r.effective_date, r.expiry_date,
                    r.office_location, r.office_hours, r.source_document, r.title, r.content,
                    vec_literal(v),
                )
    return [r.id for r in records]


@router.post("/ingest", response_model=IngestResponse)
async def ingest(req: IngestRequest, x_admin_key: str = Header(default="")) -> IngestResponse:
    if x_admin_key != settings.admin_key:
        raise HTTPException(401, "Invalid admin key")
    ids = await upsert_records(req.records)
    return IngestResponse(upserted=len(ids), ids=ids)
