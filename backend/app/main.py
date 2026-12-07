from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import db
from .config import settings
from .routers import chat, ingest, voice
from .services import embeddings


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db.init_pool()
    yield
    await db.close_pool()


app = FastAPI(title="College AI Kiosk API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat.router, prefix="/api")
app.include_router(voice.router, prefix="/api")
app.include_router(ingest.router, prefix="/api")


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "llm": "anthropic" if settings.anthropic_api_key else "offline-extractive",
        "embeddings": "openai" if not embeddings.offline_mode() else "offline-hash",
        "stt": bool(settings.openai_api_key),
        "tts": bool(settings.elevenlabs_api_key),
    }
