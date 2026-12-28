from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from models import ChatRequest, to_pydantic_history
from pydantic_ai import UsageLimits
from aiagent import agent

router = APIRouter()





@router.post("/website-builder")
async def websiteBuilder(request: ChatRequest):
    if not request.messages:
        raise HTTPException(status_code=400, detail="Messages list cannot be empty.")

    latest_prompt = request.messages[-1].content
    prior_history = to_pydantic_history(request.messages[:-1])

    async def generate_stream():
        try:
            async with agent.run_stream(
                latest_prompt,
                message_history=prior_history,
                usage_limits=UsageLimits(request_limit=12),
            ) as result:
                async for content in result.stream_text(delta=True):
                    if content:
                        yield content
        except Exception as e:
            print("OpenRouter error:", getattr(e, "body", e))
            yield f"\n[Backend Error: {str(e)}]"

    return StreamingResponse(generate_stream(), media_type="text/plain")
