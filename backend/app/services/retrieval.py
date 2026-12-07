from dataclasses import dataclass
from datetime import date

from ..db import pool, vec_literal


@dataclass
class Hit:
    id: str
    department: str
    category: str
    effective_date: date
    expiry_date: date
    office_location: str
    office_hours: str
    source_document: str
    title: str
    content: str
    score: float


def is_active(effective: date, expiry: date, today: date) -> bool:
    return effective <= today <= expiry


_COLS = (
    "id, department, category, effective_date, expiry_date, office_location, "
    "office_hours, source_document, title, content, "
    "1 - (embedding <=> $1::vector) AS score"
)


def _hit(row) -> Hit:
    return Hit(**dict(row))


async def search_active(vec: list[float], today: date, k: int) -> list[Hit]:
    """Top-k records that are valid today (effective <= today <= expiry)."""
    rows = await pool().fetch(
        f"SELECT {_COLS} FROM college_records "
        "WHERE effective_date <= $2 AND expiry_date >= $2 "
        "ORDER BY embedding <=> $1::vector LIMIT $3",
        vec_literal(vec), today, k,
    )
    return [_hit(r) for r in rows]


async def search_inactive(vec: list[float], today: date) -> Hit | None:
    """Best expired / not-yet-effective record. Used only to route a refusal
    to the right office; its content is never shown or given to the LLM."""
    row = await pool().fetchrow(
        f"SELECT {_COLS} FROM college_records "
        "WHERE NOT (effective_date <= $2 AND expiry_date >= $2) "
        "ORDER BY embedding <=> $1::vector LIMIT 1",
        vec_literal(vec), today,
    )
    return _hit(row) if row else None
