"""Speech-to-text (OpenAI Whisper) and text-to-speech (ElevenLabs)."""
import httpx

from ..config import settings


class STTError(Exception):
    pass


_EXT = {"webm": "webm", "ogg": "ogg", "mp4": "mp4", "mpeg": "mp3", "wav": "wav", "x-wav": "wav"}


def _filename(content_type: str | None) -> str:
    sub = (content_type or "").split("/")[-1].split(";")[0].strip().lower()
    return f"audio.{_EXT.get(sub, 'webm')}"


async def transcribe(audio: bytes, content_type: str | None) -> str:
    if not settings.openai_api_key:
        raise STTError("Speech-to-text is not configured")
    if len(audio) < 1000:
        raise STTError("Recording too short")
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.post(
                "https://api.openai.com/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                data={"model": settings.stt_model, "language": "en"},
                files={"file": (_filename(content_type), audio, content_type or "audio/webm")},
            )
            r.raise_for_status()
            text = r.json().get("text", "").strip()
    except httpx.HTTPError as e:
        raise STTError(f"Transcription failed: {e}") from e
    if not text:
        raise STTError("No speech detected")
    return text


async def synthesize(text: str) -> tuple[bytes, str] | None:
    """Returns (mp3 bytes, mime) or None. Never raises: text is always shown anyway."""
    if not settings.elevenlabs_api_key:
        return None
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.post(
                f"https://api.elevenlabs.io/v1/text-to-speech/{settings.elevenlabs_voice_id}",
                params={"output_format": "mp3_44100_64"},
                headers={"xi-api-key": settings.elevenlabs_api_key},
                json={"text": text, "model_id": settings.elevenlabs_model},
            )
            r.raise_for_status()
            return r.content, "audio/mpeg"
    except httpx.HTTPError:
        return None
