"""Backend for the widget using any OpenAI compatible model, with streaming.

    pip install fastapi uvicorn httpx
    set LLM_API_KEY=sk-...            (export on macOS or Linux)
    uvicorn fastapi_server:app --port 8000

Then set data-endpoint="http://localhost:8000/chat" on the widget.
"""

import json
import os

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

BASE_URL = os.getenv("LLM_BASE_URL", "https://api.openai.com/v1")
MODEL = os.getenv("LLM_MODEL", "gpt-4o-mini")
API_KEY = os.getenv("LLM_API_KEY", "")
SYSTEM_PROMPT = os.getenv("SYSTEM_PROMPT", "You are a friendly, concise support assistant for our business.")

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("ALLOWED_ORIGINS", "*").split(","),
                   allow_methods=["POST"], allow_headers=["*"])


class ChatRequest(BaseModel):
    message: str
    history: list = []
    session_id: str = ""


@app.post("/chat")
async def chat(req: ChatRequest):
    history = [m for m in req.history if m.get("role") in ("user", "assistant")][-20:]
    messages = [{"role": "system", "content": SYSTEM_PROMPT}] + history + [{"role": "user", "content": req.message[:4000]}]

    async def stream():
        async with httpx.AsyncClient(timeout=60) as client:
            async with client.stream("POST", f"{BASE_URL}/chat/completions",
                                     headers={"Authorization": f"Bearer {API_KEY}"},
                                     json={"model": MODEL, "messages": messages, "stream": True}) as r:
                async for line in r.aiter_lines():
                    if not line.startswith("data: ") or line.endswith("[DONE]"):
                        continue
                    delta = json.loads(line[6:])["choices"][0]["delta"].get("content")
                    if delta:
                        yield f"data: {json.dumps({'delta': delta})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(stream(), media_type="text/event-stream")
