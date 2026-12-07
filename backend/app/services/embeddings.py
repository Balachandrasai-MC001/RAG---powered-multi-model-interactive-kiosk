"""Embeddings: OpenAI when a key is set, otherwise a deterministic hashed
bag-of-words vector so the demo and tests run fully offline.

NOTE: vectors from the two modes are not comparable. If you switch modes,
re-run ingestion.
"""
import hashlib
import math
import re

import httpx

from ..config import settings

_STOP = {
    "a", "an", "the", "is", "are", "was", "were", "do", "does", "did", "i", "my", "me",
    "we", "you", "to", "of", "for", "in", "on", "at", "and", "or", "it", "this", "that",
    "can", "how", "what", "when", "where", "which", "who", "please", "tell", "about",
    "be", "by", "with", "from", "as", "will", "there", "have", "has", "if", "any",
}


def _stem(w: str) -> str:
    for suf in ("ing", "ies", "es", "ed", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            return w[: -len(suf)]
    return w


def hash_embed(text: str, dim: int | None = None) -> list[float]:
    dim = dim or settings.embedding_dim
    vec = [0.0] * dim
    for tok in re.findall(r"[a-z0-9]+", text.lower()):
        if tok in _STOP:
            continue
        h = int(hashlib.md5(_stem(tok).encode()).hexdigest(), 16)
        vec[h % dim] += 1.0
    norm = math.sqrt(sum(x * x for x in vec)) or 1.0
    return [x / norm for x in vec]


def offline_mode() -> bool:
    return not settings.openai_api_key


async def embed(texts: list[str]) -> list[list[float]]:
    if offline_mode():
        return [hash_embed(t) for t in texts]
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.post(
            "https://api.openai.com/v1/embeddings",
            headers={"Authorization": f"Bearer {settings.openai_api_key}"},
            json={"model": settings.embedding_model, "input": texts},
        )
        r.raise_for_status()
        data = sorted(r.json()["data"], key=lambda d: d["index"])
        return [d["embedding"] for d in data]


def record_embedding_text(rec) -> str:
    """Text embedded per record (title + context improves retrieval)."""
    return f"{rec.title}. {rec.department} - {rec.category}. {rec.content}"
