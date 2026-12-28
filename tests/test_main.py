from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


# --- Helper to mock PydanticAI's async context manager `agent.run_stream` ---
class FakeStreamResult:
    def __init__(self, chunks=None, error=None):
        self.chunks = chunks or []
        self.error = error

    async def stream_text(self, delta=True):
        if self.error:
            raise self.error
        for chunk in self.chunks:
            yield chunk


class FakeRunStreamContext:
    def __init__(self, chunks=None, error=None):
        self.result = FakeStreamResult(chunks=chunks, error=error)

    async def __aenter__(self):
        return self.result

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        return False


# ==================== STRAIGHT CASES ====================

@patch("main.agent.run_stream")
def test_single_turn_chat_stream(mock_run_stream):
    """
    TC-01 | Straight Case: Single-turn chat stream
    Sends 1 user message to POST / and verifies streamed chunks and empty history.
    """
    mock_run_stream.return_value = FakeRunStreamContext(chunks=["Hello", " ", "world!"])

    payload = {
        "messages": [{"role": "user", "content": "Hi there"}]
    }
    response = client.post("/", json=payload)

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/plain")
    assert response.text == "Hello world!"

    mock_run_stream.assert_called_once()
    args, kwargs = mock_run_stream.call_args
    assert args[0] == "Hi there"
    assert kwargs["message_history"] == []


@patch("main.agent.run_stream")
def test_multi_turn_chat_with_history(mock_run_stream):
    """
    TC-02 | Straight Case: Multi-turn conversation with prior history
    Sends 3 messages and verifies only the last message is sent as latest_prompt
    while the first 2 are converted into message_history.
    """
    mock_run_stream.return_value = FakeRunStreamContext(chunks=["Paris is the capital."])

    payload = {
        "messages": [
            {"role": "user", "content": "Hello"},
            {"role": "assistant", "content": "Hi! How can I help?"},
            {"role": "user", "content": "What is the capital of France?"}
        ]
    }
    response = client.post("/", json=payload)

    assert response.status_code == 200
    assert response.text == "Paris is the capital."

    args, kwargs = mock_run_stream.call_args
    assert args[0] == "What is the capital of France?"
    assert len(kwargs["message_history"]) == 2


def test_cors_allowed_origin():
    """
    TC-03 | Straight Case: CORS Preflight Check
    Verifies http://localhost:3001 is allowed by CORSMiddleware.
    """
    headers = {
        "Origin": "http://localhost:3001",
        "Access-Control-Request-Method": "POST",
    }
    response = client.options("/", headers=headers)

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3001"


def test_website_builder_router_included():
    """
    TC-04 | Straight Case: Router Registration
    Verifies website_builder_router routes are registered in the FastAPI schema.
    """
    response = client.get("/openapi.json")
    assert response.status_code == 200
    paths = response.json().get("paths", {})
    assert any("website" in path for path in paths)


# ==================== EDGE CASES ====================



def test_empty_messages_list_returns_422():
    """
    TC-05 | Edge Case: Empty messages array
    Sends {"messages": []} and verifies Pydantic validation rejects it with HTTP 422.
    """
    response = client.post("/", json={"messages": []})
    assert response.status_code == 422



@patch("main.agent.run_stream")
def test_stream_skips_empty_chunks(mock_run_stream):
    """
    TC-07 | Edge Case: Empty delta chunks during streaming
    Verifies empty strings ("") yielded by the LLM are skipped cleanly.
    """
    mock_run_stream.return_value = FakeRunStreamContext(chunks=["", "Chunk1", "", "Chunk2", ""])

    payload = {"messages": [{"role": "user", "content": "Test chunks"}]}
    response = client.post("/", json=payload)

    assert response.status_code == 200
    assert response.text == "Chunk1Chunk2"


@patch("main.agent.run_stream")
def test_openrouter_exception_handled_in_stream(mock_run_stream):
    """
    TC-08 | Edge Case: Upstream OpenRouter/Agent failure mid-stream
    Simulates an exception inside agent.run_stream and verifies the stream
    yields a safe generic '[Backend Error: ...]' message without leaking internal details.
    """
    mock_run_stream.return_value = FakeRunStreamContext(
        error=RuntimeError("OpenRouter rate limit exceeded")
    )

    payload = {"messages": [{"role": "user", "content": "Trigger error"}]}
    response = client.post("/", json=payload)

    assert response.status_code == 200
    assert "[Backend Error: Unable to complete request. Please try again.]" in response.text
    assert "OpenRouter rate limit exceeded" not in response.text




def test_blank_prompt_message_returns_422():
    """
    TC-09 | Edge Case: User sends an empty string content
    Sends {"messages": [{"role": "user", "content": ""}]} and verifies Pydantic blocks it with HTTP 422.
    """
    payload = {"messages": [{"role": "user", "content": ""}]}
    response = client.post("/", json=payload)
    assert response.status_code == 422


def test_cors_allows_docker_frontend_port_3000():
    """
    TC-10 | Intentionally Failing Test: Docker Frontend CORS Check
    Verifies http://localhost:3000 is allowed by CORSMiddleware.
    Currently FAILS because main.py only lists http://localhost:3001.
    """
    headers = {
        "Origin": "http://localhost:3000",
        "Access-Control-Request-Method": "POST",
    }
    response = client.options("/", headers=headers)

    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"

