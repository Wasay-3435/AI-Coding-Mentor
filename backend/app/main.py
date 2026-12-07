
import logging
import os
import time
from collections import deque
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.app.api.routes.code import router as code_router
from backend.app.api.routes.learning import router as learning_router
from backend.app.utils.exceptions import AIServiceError, AIResponseError

logging.basicConfig(level=logging.INFO)

frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
gemini_call_limit = int(os.getenv("GEMINI_CALL_LIMIT_PER_MINUTE", "10"))
gemini_call_timestamps = deque()
gemini_call_lock = Lock()
gemini_endpoints = {
    "/api/v1/analyze-code",
    "/api/v1/generate-exercises",
    "/api/v1/evaluate-exercise",
}


app = FastAPI(
    title="AI Coding Mentor",
    description="AI-powered coding mentorship platform",
    version="0.1.0",
)

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

@app.middleware("http")
async def limit_shared_gemini_usage(request: Request, call_next):
    if (
        gemini_call_limit > 0
        and request.method == "POST"
        and request.url.path in gemini_endpoints
    ):
        now = time.monotonic()
        with gemini_call_lock:
            while gemini_call_timestamps and now - gemini_call_timestamps[0] >= 60:
                gemini_call_timestamps.popleft()

            if len(gemini_call_timestamps) >= gemini_call_limit:
                return JSONResponse(
                    status_code=429,
                    content={
                        "error": "Shared AI request limit reached",
                        "message": (
                            "This public demo has reached its shared AI request "
                            "limit. Please wait a minute and try again."
                        ),
                    },
                )

            gemini_call_timestamps.append(now)

    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(AIServiceError)
async def ai_service_error_handler(
    request: Request,
    exc: AIServiceError,
):
    return JSONResponse(
        status_code=503,
        content={
            "error": "AI service unavailable",
            "message": exc.message,
        },
    )


@app.exception_handler(AIResponseError)
async def ai_response_error_handler(
    request: Request,
    exc: AIResponseError,
):
    return JSONResponse(
        status_code=502,
        content={
            "error": "Invalid AI response",
            "message": exc.message,
        },
    )


@app.get("/")
def root():
    index_file = frontend_dist / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    return {"message": "AI Coding Mentor API is running!"}


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(
    code_router,
    prefix="/api/v1",
    tags=["Code"],
)

app.include_router(
    learning_router,
    prefix="/api/v1",
    tags=["Learning"],
)

if frontend_dist.is_dir():
    app.mount(
        "/",
        StaticFiles(directory=frontend_dist, html=True),
        name="frontend",
    )
