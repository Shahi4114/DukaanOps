import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse



from aiagent import agent
from models import ChatRequest, to_pydantic_history
from websitebuilderService import router as website_builder_router

import logfire




app = FastAPI()

raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:3001")
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(website_builder_router)

logfire.configure(send_to_logfire="if-token-present")
logfire.instrument_pydantic_ai()

@app.post("/")
async def callLLM(request: ChatRequest):
    if not request.messages:
        raise HTTPException(status_code=400, detail="Messages list cannot be empty.")

    

    latest_prompt = request.messages[-1].content
    prior_history = to_pydantic_history(request.messages[:-1])

    async def generate_stream():
        try:
            async with agent.run_stream(
                latest_prompt,
                message_history=prior_history,
                
            ) as result:
                async for content in result.stream_text(delta=True):
                    if content:
                        yield content

        except Exception as e:
            print("OpenRouter error:", getattr(e, "body", e))
            yield f"\n[Backend Error: Unable to complete request. Please try again.]"

    return StreamingResponse(generate_stream(), media_type="text/plain")
