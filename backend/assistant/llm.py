"""
Optional language model for the assistant (D-077).

Off unless AI_API_URL and AI_MODEL are set in .env. When on, it helps read
searches and project briefs written in unusual ways; the rule-based
parser always runs first and is the fallback.

It talks to any service with the widely copied OpenAI "chat completions"
API, so Veen can pick a free one without code changes (Guardrail 4):
Groq or OpenRouter free models, Google Gemini's compatible endpoint,
DeepSeek, or Ollama running on his own computer.

SECURITY:
- the model's answer is never trusted: callers keep only values that
  match PhotoSathi's own lists (categories, districts, services);
- only what the person typed is sent, never names, emails or other data
  from the database;
- a slow or failing service is cut off after a few seconds and the free
  engine answers instead, so search never breaks.
"""

import hashlib
import json
import logging
import re

import requests
from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 8


def enabled() -> bool:
    """True when a model is configured in .env."""
    return bool(settings.AI_API_URL and settings.AI_MODEL)


def _json_from(text: str) -> dict | None:
    """The first JSON object in a reply, even inside ```json fences."""
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        return None
    try:
        value = json.loads(match.group(0))
    except json.JSONDecodeError:
        return None
    return value if isinstance(value, dict) else None


def ask_json(instructions: str, message: str) -> dict | None:
    """
    Ask the model for a JSON object.

    Args:
        instructions: what to extract and the exact JSON shape.
        message: the person's text (trimmed to 1,000 characters).

    Returns:
        The parsed object, or None when no model is set, the call fails,
        or the reply isn't JSON. Answers are cached for a day, so the same
        question never costs twice.
    """
    if not enabled():
        return None
    message = message.strip()[:1000]
    digest = hashlib.sha256(f"{instructions}\n{message}".encode()).hexdigest()
    key = f"ai:{settings.AI_MODEL}:{digest}"
    cached = cache.get(key)
    if cached is not None:
        return cached
    headers = {"Content-Type": "application/json"}
    if settings.AI_API_KEY:
        headers["Authorization"] = f"Bearer {settings.AI_API_KEY}"
    try:
        response = requests.post(
            f"{settings.AI_API_URL.rstrip('/')}/chat/completions",
            headers=headers,
            json={
                "model": settings.AI_MODEL,
                "temperature": 0,
                "messages": [
                    {"role": "system", "content": instructions},
                    {"role": "user", "content": message},
                ],
            },
            timeout=TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
    except (requests.RequestException, KeyError, IndexError, TypeError, ValueError):
        # Logged without the reply body: it could echo the API key back.
        logger.warning("AI service unavailable; using the built-in engine.")
        return None
    result = _json_from(content or "")
    if result is not None:
        cache.set(key, result, 60 * 60 * 24)
    return result
