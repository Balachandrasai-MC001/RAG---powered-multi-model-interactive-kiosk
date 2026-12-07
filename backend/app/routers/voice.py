import base64

from fastapi import APIRouter, File, HTTPException, UploadFile

from ..schemas import VoiceChatResponse
from ..services import speech
from ..services.rag import answer_question

router = APIRouter()

MAX_AUDIO_BYTES = 10 * 1024 * 1024


@router.post("/voice-chat", response_model=VoiceChatResponse)
async def voice_chat(audio: UploadFile = File(...)) -> VoiceChatResponse:
    data = await audio.read()
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, detail={"code": "audio_too_large", "message": "Recording too long"})

    # STT failure -> 422 with a code; the kiosk switches to text input instantly.
    try:
        transcript = await speech.transcribe(data, audio.content_type)
    except speech.STTError as e:
        raise HTTPException(422, detail={"code": "stt_failed", "message": str(e)})

    resp = await answer_question(transcript, "voice")

    # TTS failure is non-fatal: text + cards are always returned.
    tts = await speech.synthesize(resp.answer)
    return VoiceChatResponse(
        **resp.model_dump(),
        transcript=transcript,
        audio_base64=base64.b64encode(tts[0]).decode() if tts else None,
        audio_mime=tts[1] if tts else None,
    )
