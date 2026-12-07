"""Grounding tests: no DB or network needed."""
from datetime import date

import pytest

from app.schemas import CollegeRecord
from app.services import llm
from app.services.embeddings import hash_embed
from app.services.logging_db import scrub
from app.services.rag import build_answer
from app.services.retrieval import Hit, is_active


def hit(id="exam-001", score=0.6, dept="Examination Cell"):
    return Hit(
        id=id, department=dept, category="c", effective_date=date(2026, 8, 1),
        expiry_date=date(2027, 5, 31), office_location="Room 104",
        office_hours="9-4", source_document="Doc", title="T", content="Some content here.",
        score=score,
    )


async def never_called(*a, **k):
    raise AssertionError("LLM must not be called without relevant records")


def test_is_active_window():
    e, x = date(2026, 8, 1), date(2027, 5, 31)
    assert is_active(e, x, date(2026, 12, 7))
    assert is_active(e, x, e) and is_active(e, x, x)
    assert not is_active(e, x, date(2027, 6, 1))
    assert not is_active(e, x, date(2026, 7, 31))


@pytest.mark.asyncio
async def test_no_relevant_hits_refuses_without_llm():
    resp, used = await build_answer("what is the moon?", [hit(score=0.05)], None, never_called)
    assert not resp.answered and not resp.cards and used == []
    assert "Help Desk" in resp.fallback_office


@pytest.mark.asyncio
async def test_expired_match_routes_to_that_office():
    stale = hit(id="trn-000", score=0.7, dept="Transport Office")
    resp, _ = await build_answer("route 5 timing", [], stale, never_called)
    assert not resp.answered
    assert "Transport Office" in resp.fallback_office


@pytest.mark.asyncio
async def test_llm_says_unanswerable_refuses():
    async def gen(q, hits):
        return llm.LLMResult(False, "", [])

    resp, _ = await build_answer("q", [hit()], None, gen)
    assert not resp.answered and not resp.cards


@pytest.mark.asyncio
async def test_cards_come_from_db_and_ignore_invented_ids():
    async def gen(q, hits):
        return llm.LLMResult(True, "Apply within seven days.", ["exam-001", "made-up-999"])

    resp, used = await build_answer("revaluation", [hit()], None, gen)
    assert resp.answered
    assert [c.record_id for c in resp.cards] == ["exam-001"]
    assert resp.cards[0].office_location == "Room 104"


def test_parse_llm_json_variants():
    ok = llm.parse_llm_json('```json\n{"answerable": true, "answer": "Hi.", "used_ids": ["a"]}\n```')
    assert ok.answerable and ok.used_ids == ["a"]
    assert not llm.parse_llm_json("not json").answerable
    assert not llm.parse_llm_json('{"answerable": true, "answer": ""}').answerable


def test_schema_rejects_bad_dates():
    with pytest.raises(ValueError):
        CollegeRecord(
            id="x", department="d", category="c", effective_date="2027-01-01",
            expiry_date="2026-01-01", office_location="o", office_hours="h",
            source_document="s", title="t", content="long enough content",
        )


def test_scrub_pii():
    s = scrub("mail me at jo@college.edu or call 98765 43210")
    assert "@" not in s and "98765" not in s


def test_hash_embed_is_normalised_and_related():
    import math
    a = hash_embed("revaluation of answer script")
    b = hash_embed("How do I apply for revaluation?")
    c = hash_embed("bus route timing")
    assert abs(math.sqrt(sum(x * x for x in a)) - 1) < 1e-6
    dot = lambda u, v: sum(x * y for x, y in zip(u, v))
    assert dot(a, b) > dot(a, c)
