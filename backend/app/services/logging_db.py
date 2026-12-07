"""Anonymized query logging. No session, IP or user identifiers are stored."""
import re

from ..db import pool

_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_DIGITS = re.compile(r"\d[\d\s-]{5,}\d")  # phone numbers, roll numbers, ids


def scrub(text: str) -> str:
    text = _EMAIL.sub("[email]", text)
    text = _DIGITS.sub("[number]", text)
    return text[:300]


async def log_query(
    mode: str, query: str, answered: bool, record_ids: list[str],
    top_score: float | None, latency_ms: int,
) -> None:
    try:
        await pool().execute(
            "INSERT INTO query_logs (mode, query_text, answered, record_ids, top_score, latency_ms) "
            "VALUES ($1, $2, $3, $4, $5, $6)",
            mode, scrub(query), answered, record_ids, top_score, latency_ms,
        )
    except Exception:  # logging must never break a student's answer
        pass
