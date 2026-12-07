"""Shared, environment-driven configuration for Gemini requests."""

import os

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI


load_dotenv()

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
GEMINI_MAX_RETRIES = int(os.getenv("GEMINI_MAX_RETRIES", "0"))
GEMINI_REQUEST_TIMEOUT = float(os.getenv("GEMINI_REQUEST_TIMEOUT", "45"))


def create_gemini_model(*, temperature: float, max_tokens: int):
    """Create a fast, bounded Gemini client for one structured task."""
    return ChatGoogleGenerativeAI(
        model=GEMINI_MODEL,
        temperature=temperature,
        max_tokens=max_tokens,
        retries=GEMINI_MAX_RETRIES,
        request_timeout=GEMINI_REQUEST_TIMEOUT,
    )
