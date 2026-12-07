"""Shared, environment-driven configuration for Gemini requests."""

import os

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI


load_dotenv()

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
GEMINI_FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.8-flash").strip()
GEMINI_MAX_RETRIES = max(0, int(os.getenv("GEMINI_MAX_RETRIES", "0")))
GEMINI_REQUEST_TIMEOUT = float(os.getenv("GEMINI_REQUEST_TIMEOUT", "45"))


def create_gemini_model(
    *,
    temperature: float,
    max_tokens: int,
    model_name: str | None = None,
):
    """Create a fast, bounded Gemini client for one structured task."""
    return ChatGoogleGenerativeAI(
        model=model_name or GEMINI_MODEL,
        temperature=temperature,
        max_tokens=max_tokens,
        # LangChain forwards this as Google's total-attempt count. Zero selects
        # the SDK default instead of disabling retries, so keep the env setting
        # as retry-count semantics and convert it to total attempts here.
        retries=GEMINI_MAX_RETRIES + 1,
        request_timeout=GEMINI_REQUEST_TIMEOUT,
    )
