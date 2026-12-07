from fastapi import APIRouter

from ..schemas import ChatRequest, ChatResponse
from ..services.rag import answer_question

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
async def chat(req: ChatRequest) -> ChatResponse:
    return await answer_question(req.message, req.mode)
