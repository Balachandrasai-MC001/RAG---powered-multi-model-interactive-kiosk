from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(ROOT.parent / ".env", ROOT / ".env"), extra="ignore"
    )

    database_url: str = "postgresql://kiosk:kiosk@localhost:5432/kiosk"
    admin_key: str = "change-me"

    anthropic_api_key: str = ""
    llm_model: str = "claude-haiku-5-5"

    openai_api_key: str = ""
    embedding_model: str = "text-embedding-3-small"
    stt_model: str = "whisper-1"

    elevenlabs_api_key: str = ""
    elevenlabs_voice_id: str = "21m00Tcm4TlvDq8ikWAM"
    elevenlabs_model: str = "eleven_turbo_v2_5"

    top_k: int = 4
    min_similarity: float = 0.30
    fallback_office: str = "Student Help Desk, Admin Block, Ground Floor"
    cors_origins: str = "http://localhost:5173"

    embedding_dim: int = 1536


settings = Settings()
