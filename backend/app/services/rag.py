"""RAG orchestration with hard grounding guarantees.

- Only records valid today (effective <= today <= expiry) reach the LLM.
- If nothing clears MIN_SIMILARITY, the LLM is never called: we refuse.
- Cards shown on screen are built from DB rows, never from model output.
- Refusals point to the physical office (the best-matching expired record's
  office if there is one, else the general help desk).
"""
import time
from datetime import date

from ..config import settings
from ..schemas import Card, ChatResponse, Mode
from . import embeddings, llm, logging_db, retrieval
from .retrieval import Hit


def to_card(h: Hit) -> Card:
    return Card(
        record_id=h.id, title=h.title, department=h.department, category=h.category,
        office_location=h.office_location, office_hours=h.office_hours,
        source_document=h.source_document, valid_until=h.expiry_date,
    )


def refusal(stale: Hit | None) -> ChatResponse:
    if stale is not None and stale.score >= settings.min_similarity:
        office = f"{stale.department}, {stale.office_location} ({stale.office_hours})"
        spoken = (
            "I'm sorry, I don't have up-to-date information on that. "
            f"Please visit the {stale.department} in person for the latest details."
        )
    else:
        office = settings.fallback_office
        spoken = (
            "I'm sorry, I don't have verified information on that. "
            "Please visit the Student Help Desk and they will be happy to help."
        )
    return ChatResponse(answer=spoken, answered=False, cards=[], fallback_office=office)


async def build_answer(
    question: str, hits: list[Hit], stale: Hit | None, generate=llm.generate
) -> tuple[ChatResponse, list[Hit]]:
    """Pure decision logic (no DB / network except `generate`) so it is unit-testable."""
    relevant = [h for h in hits if h.score >= settings.min_similarity]
    if not relevant:
        return refusal(stale), []

    result = await generate(question, relevant)
    if not result.answerable:
        return refusal(stale), []

    by_id = {h.id: h for h in relevant}
    used = [by_id[i] for i in dict.fromkeys(result.used_ids) if i in by_id] or relevant[:1]
    return (
        ChatResponse(answer=result.answer, answered=True, cards=[to_card(h) for h in used]),
        used,
    )


async def answer_question(
    question: str, mode: Mode, today: date | None = None
) -> ChatResponse:
    t0 = time.perf_counter()
    today = today or date.today()
    question = question.strip()

    vec = (await embeddings.embed([question]))[0]
    hits = await retrieval.search_active(vec, today, settings.top_k)
    stale = None
    if not any(h.score >= settings.min_similarity for h in hits):
        stale = await retrieval.search_inactive(vec, today)

    resp, used = await build_answer(question, hits, stale)

    await logging_db.log_query(
        mode, question, resp.answered, [h.id for h in used],
        hits[0].score if hits else None, int((time.perf_counter() - t0) * 1000),
    )
    return resp
