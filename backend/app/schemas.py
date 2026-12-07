from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class CollegeRecord(BaseModel):
    """Exact ingestion schema for all college information."""

    id: str = Field(min_length=1)
    department: str
    category: str
    effective_date: date
    expiry_date: date
    office_location: str
    office_hours: str
    source_document: str
    title: str
    content: str = Field(min_length=10)

    @model_validator(mode="after")
    def _dates_ordered(self):
        if self.expiry_date < self.effective_date:
            raise ValueError("expiry_date must not be before effective_date")
        return self


class Card(BaseModel):
    """On-screen detail card. Built from DB fields, never from LLM output."""

    record_id: str
    title: str
    department: str
    category: str
    office_location: str
    office_hours: str
    source_document: str
    valid_until: date


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    mode: Literal["text", "voice"] = "text"  # "voice" when transcribed in the browser


class ChatResponse(BaseModel):
    answer: str
    answered: bool
    cards: list[Card] = []
    fallback_office: str | None = None


class VoiceChatResponse(ChatResponse):
    transcript: str
    audio_base64: str | None = None
    audio_mime: str | None = None


class IngestRequest(BaseModel):
    records: list[CollegeRecord]


class IngestResponse(BaseModel):
    upserted: int
    ids: list[str]


Mode = Literal["text", "voice"]
