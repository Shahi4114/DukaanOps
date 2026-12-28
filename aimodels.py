import os
from openai import AsyncOpenAI
from dotenv import load_dotenv

load_dotenv()

api_key = os.getenv("chatgpt_luna")
if not api_key:
    raise RuntimeError("Missing 'chatgpt_luna' API key in environment variables.")

async_client = AsyncOpenAI(
    base_url="https://openrouter.ai/api/v1/",
    api_key=api_key,
)
