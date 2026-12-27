"""Chat with a language model on your own computer instead of Groq.

Ollama, llama.cpp's server and Text Generation Inference all answer `/v1/chat/completions`. The Groq
library asks `/openai/v1/...`, so a hook takes `/openai` out of the path. The rest of the app
does not notice the difference. Set `LOCAL_LLM_URL` and `LOCAL_LLM_MODEL`; see docs/LOCAL_AI.md.
"""

import groq
import httpx

from app.core.config import get_settings

TIMEOUT_S = 180.0  # a laptop is slow


def _shorten(request: httpx.Request) -> None:
    request.url = request.url.copy_with(path=request.url.path.replace("/openai/v1", "/v1", 1))


async def _shorten_async(request: httpx.Request) -> None:
    _shorten(request)


def _base() -> str:
    url = get_settings().local_llm_url
    if not url:
        raise ValueError("LOCAL_LLM_URL is not set")
    return url.rstrip("/").removesuffix("/v1")


def client(transport: httpx.BaseTransport | None = None) -> groq.Groq:
    http = httpx.Client(event_hooks={"request": [_shorten]}, timeout=TIMEOUT_S, transport=transport)
    return groq.Groq(api_key="local", base_url=_base(), max_retries=0, http_client=http)


def async_client(transport: httpx.AsyncBaseTransport | None = None) -> groq.AsyncGroq:
    http = httpx.AsyncClient(
        event_hooks={"request": [_shorten_async]}, timeout=TIMEOUT_S, transport=transport
    )
    return groq.AsyncGroq(api_key="local", base_url=_base(), max_retries=0, http_client=http)
