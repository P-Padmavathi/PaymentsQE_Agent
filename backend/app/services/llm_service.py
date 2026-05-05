"""
LLM abstraction — supports OpenAI, Gemini, Claude, Azure AI Foundry.
Identical routing to figma-test-agent/llm_service.py.
"""
import asyncio
import logging
import os
from typing import Optional

import httpx

logger = logging.getLogger(__name__)

_AZURE_SSL_VERIFY: bool = (
    os.getenv("AZURE_SSL_VERIFY", "true").strip().lower() not in ("false", "0", "no")
)
_AZURE_API_VERSION_RESPONSES = "2025-04-01-preview"
_AZURE_API_VERSION_CHAT = "2024-12-01-preview"
_AZURE_MAX_RETRIES = 2
_AZURE_TIMEOUT = 90.0


class LLMError(Exception):
    pass


async def chat_completion(
    provider: str,
    api_key: str,
    model: str,
    messages: list[dict],
    base_url: Optional[str] = None,
    temperature: float = 0.7,
    max_tokens: int = 1024,
) -> str:
    if provider == "gemini":
        return await _gemini_chat(api_key, model, messages, temperature, max_tokens)
    if provider == "azure-foundry":
        return await _azure_foundry_chat(api_key, model, messages, base_url, temperature, max_tokens)
    if provider == "openai":
        return await _openai_chat(api_key, model, messages, base_url, temperature, max_tokens)
    if provider == "claude":
        return await _claude_chat(api_key, model, messages, temperature, max_tokens)
    raise LLMError(f"Unsupported provider: {provider}")


# ── Azure AI Foundry ──────────────────────────────────────────────────────────

def _az_strip_base(endpoint: str) -> str:
    base = endpoint.split("?")[0].rstrip("/")
    for suffix in (
        "/anthropic/v1/messages",
        "/models/chat/completions",
        "/openai/responses",
        "/openai/v1/chat/completions",
        "/openai/v1",
        "/openai/deployments",
        "/chat/completions",
    ):
        if base.endswith(suffix):
            base = base[: -len(suffix)].rstrip("/")
    return base


def _az_is_gpt(model: str) -> bool:
    return (model or "").lower().startswith("gpt-")


def _az_is_claude(model: str) -> bool:
    return (model or "").lower().startswith("claude-")


def _az_messages_to_prompt(messages: list[dict]) -> str:
    parts = []
    for m in messages:
        role = m.get("role", "user")
        content = m.get("content", "")
        if role == "system":
            parts.append(f"Instructions:\n{content}")
        else:
            parts.append(content)
    return "\n\n".join(parts)


async def _azure_post(url: str, headers: dict, payload: dict) -> dict:
    last_exc: Optional[Exception] = None
    for attempt in range(_AZURE_MAX_RETRIES + 1):
        try:
            async with httpx.AsyncClient(timeout=_AZURE_TIMEOUT, verify=_AZURE_SSL_VERIFY) as client:
                resp = await client.post(url, json=payload, headers=headers)
                if resp.status_code in (429, 503):
                    if attempt < _AZURE_MAX_RETRIES:
                        await asyncio.sleep(2 ** attempt)
                        continue
                    raise LLMError(f"Azure rate-limited: HTTP {resp.status_code}")
                if resp.status_code >= 400:
                    body = resp.text[:500] if resp.text else "(empty)"
                    logger.warning("Azure HTTP %d — URL: %s — Body: %s", resp.status_code, url, body)
                resp.raise_for_status()
                return resp.json()
        except (LLMError, httpx.HTTPStatusError):
            raise
        except Exception as exc:
            last_exc = exc
            if attempt < _AZURE_MAX_RETRIES:
                await asyncio.sleep(2 ** attempt)
                continue
    raise LLMError(f"Azure request failed: {last_exc}") from last_exc


async def _azure_call_responses(base, api_key, model, messages, temperature, max_tokens) -> str:
    url = f"{base}/openai/responses?api-version={_AZURE_API_VERSION_RESPONSES}"
    prompt = _az_messages_to_prompt(messages)
    payload = {
        "model": model,
        "input": [{"role": "user", "content": prompt}],
        "temperature": temperature,
        "max_output_tokens": max_tokens,
    }
    headers = {"Content-Type": "application/json", "api-key": api_key}
    data = await _azure_post(url, headers, payload)
    for item in data.get("output", []):
        if item.get("type") == "message":
            for part in item.get("content", []):
                if part.get("type") in ("output_text", "text"):
                    return part.get("text", "")
    choices = data.get("choices", [])
    if choices:
        return choices[0].get("message", {}).get("content", "")
    raise LLMError(f"Could not extract text from Azure GPT response. Keys: {list(data.keys())}")


async def _azure_call_anthropic(base, api_key, model, messages, temperature, max_tokens) -> str:
    url = f"{base}/anthropic/v1/messages"
    system = next((m["content"] for m in messages if m["role"] == "system"), None)
    user_messages = [m for m in messages if m["role"] != "system"]
    payload: dict = {"model": model, "max_tokens": max_tokens, "temperature": temperature, "messages": user_messages}
    if system:
        payload["system"] = system
    headers = {"Content-Type": "application/json", "x-api-key": api_key, "anthropic-version": "2023-06-01"}
    data = await _azure_post(url, headers, payload)
    parts = [item.get("text", "") for item in data.get("content", []) if item.get("type") == "text"]
    if parts:
        return "\n".join(parts)
    raise LLMError(f"Could not extract text from Azure Claude response. Keys: {list(data.keys())}")


async def _azure_call_chat_completions(base, api_key, model, messages, temperature, max_tokens) -> str:
    url = f"{base}/models/chat/completions"
    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"}
    payload = {"model": model, "messages": messages, "temperature": temperature, "max_tokens": max_tokens}
    data = await _azure_post(url, headers, payload)
    choices = data.get("choices", [])
    if choices:
        return choices[0].get("message", {}).get("content", "")
    raise LLMError(f"Could not extract text from Azure Chat Completions response. Keys: {list(data.keys())}")


async def _azure_foundry_chat(api_key, model, messages, base_url, temperature, max_tokens) -> str:
    base = _az_strip_base((base_url or "").rstrip("/"))
    if _az_is_gpt(model):
        if "services.ai.azure.com" in base:
            base = base.replace("services.ai.azure.com", "cognitiveservices.azure.com")
        return await _azure_call_responses(base, api_key, model, messages, temperature, max_tokens)
    if "cognitiveservices.azure.com" in base:
        base = base.replace("cognitiveservices.azure.com", "services.ai.azure.com")
    if _az_is_claude(model):
        return await _azure_call_anthropic(base, api_key, model, messages, temperature, max_tokens)
    return await _azure_call_chat_completions(base, api_key, model, messages, temperature, max_tokens)


# ── Other providers ───────────────────────────────────────────────────────────

async def _openai_chat(api_key, model, messages, base_url, temperature, max_tokens) -> str:
    url = (base_url or "https://api.openai.com/v1").rstrip("/") + "/chat/completions"
    payload = {"model": model, "messages": messages, "temperature": temperature, "max_tokens": max_tokens}
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(url, json=payload, headers={"Authorization": f"Bearer {api_key}"})
        resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"]


async def _gemini_chat(api_key, model, messages, temperature, max_tokens) -> str:
    contents = [
        {"role": m["role"] if m["role"] != "system" else "user", "parts": [{"text": m["content"]}]}
        for m in messages
    ]
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "contents": contents,
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens},
    }
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
    return resp.json()["candidates"][0]["content"]["parts"][0]["text"]


async def _claude_chat(api_key, model, messages, temperature, max_tokens) -> str:
    system = next((m["content"] for m in messages if m["role"] == "system"), None)
    user_messages = [m for m in messages if m["role"] != "system"]
    payload: dict = {"model": model, "max_tokens": max_tokens, "temperature": temperature, "messages": user_messages}
    if system:
        payload["system"] = system
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            "https://api.anthropic.com/v1/messages",
            json=payload,
            headers={"x-api-key": api_key, "anthropic-version": "2023-06-01"},
        )
        resp.raise_for_status()
    return resp.json()["content"][0]["text"]


async def validate_provider(provider: str, api_key: str, model: str, base_url: Optional[str] = None) -> bool:
    try:
        await chat_completion(
            provider=provider, api_key=api_key, model=model,
            messages=[{"role": "user", "content": "ping"}],
            base_url=base_url, max_tokens=5,
        )
        return True
    except Exception as exc:
        logger.warning("Provider validation failed for %s/%s: %s", provider, model, exc)
        return False
