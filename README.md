# CodeMentor AI

**Write code. Understand more.** CodeMentor AI is a programming learning workspace that explains code issues, creates focused practice exercises, and gives supportive feedback on a learner's solutions.

[Open the live application](https://ai-coding-mentor-3fzs.onrender.com) · [View the GitHub project](https://github.com/Wasay-3435/AI-Coding-Mentor)

## What it does

- Reviews Python, JavaScript, Java, and C++ code for syntax, runtime, and likely logic issues.
- Explains why an issue matters and suggests a next step.
- Generates practice exercises from the analysis and evaluates submitted answers.
- Summarizes activity in a learning-session report.
- Returns typed, structured responses from a FastAPI API powered by Gemini.

The app does not execute submitted code. Its analysis is based on the code provided.

## Technology

| Area | Stack |
| --- | --- |
| Frontend | React 19, Vite 8, CSS |
| API | Python, FastAPI, Pydantic |
| Model integration | LangChain, Google Gemini API |
| Hosting setup | Docker, Render Blueprint |

## Run locally

### Requirements

- Python 3.11 or newer
- Node.js 22 or newer
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

### 1. Configure the backend

From the project root:

```powershell
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Add your key to `.env`. Keep this file private; it is ignored by Git.

### 2. Start FastAPI

In the project root:

```powershell
uvicorn backend.app.main:app --reload
```

The API is at `http://127.0.0.1:8000`, the health check is at `/health`, and the interactive API docs are at `/docs`.

### 3. Start the frontend

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). Vite proxies `/api` and `/health` to FastAPI. For a separately hosted API, set `VITE_API_BASE_URL` to its API root, ending in `/api/v1`.

## Gemini response time

The app defaults to `gemini-3.5-flash-lite`, a fast, cost-efficient option. If Gemini returns a temporary overload or rate-limit error, code analysis tries `gemini-3.8-flash` once as a fallback. It avoids stacking retries before the fallback, bounds generated response sizes, records model-call duration in backend logs, and shows an elapsed timer in the browser.

Model and request settings are in `.env`:

```env
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_FALLBACK_MODEL=gemini-3.8-flash
GEMINI_MAX_RETRIES=0
GEMINI_REQUEST_TIMEOUT=45
GEMINI_CALL_LIMIT_PER_MINUTE=10
```

Set `GEMINI_MAX_RETRIES` to a number above zero if you want retries on each model. The configuration converts this value to Google's total-attempt setting; passing zero directly would select the SDK default rather than disabling retries. Both configured models are listed with free-tier access, but model availability and free-tier capacity vary. A fallback can improve resilience but cannot guarantee a response during a broader Google outage. [Model list](https://ai.google.dev/gemini-api/docs/models), [Gemini API pricing and free-tier details](https://ai.google.dev/gemini-api/docs/pricing).

## Deploy on Render

The root `Dockerfile` builds the React app and serves it with FastAPI from one HTTPS web service. `render.yaml` configures the service and its health check.

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and connect this repository.
3. When prompted, enter `GEMINI_API_KEY` in Render's environment setup. Do not put the key in `render.yaml` or the frontend.
4. Deploy the Blueprint. Render provides a public `onrender.com` URL for the app; the API is served on the same origin.
5. Open `/health` to confirm the service is responding and `/docs` to inspect the API.

The free Render plan is suitable for a public demo, but it spins down after 15 minutes without traffic and can take about a minute to wake. The app's learning sessions currently live in server memory, so a restart or spin-down clears them. For broader public use, add persistent storage and user-level request limits so visitors share neither one temporary session store nor an unbounded Gemini quota. [Render free-service behavior](https://render.com/docs/free), [Render Blueprint configuration](https://render.com/docs/blueprint-spec).

If the Blueprint already exists and you later add a new secret variable, enter it manually in the Render Dashboard; Render only prompts for `sync: false` secrets during initial Blueprint creation.

The default single-process demo permits 10 Gemini requests per minute for all visitors. This guard is configurable with `GEMINI_CALL_LIMIT_PER_MINUTE`; setting it to `0` disables it. The limit uses in-memory state, while all visitors share the server-side Gemini key and provider quota. Larger or scaled deployments need a shared rate limiter and user authentication.

For a frontend hosted on a different domain, set `VITE_API_BASE_URL` to the backend API root and add the frontend origin to `CORS_ORIGINS` on the backend.

## API

All API routes use the `/api/v1` prefix.

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/analyze-code` | Analyze a code sample |
| `POST` | `/generate-exercises` | Generate exercises from an analysis |
| `POST` | `/evaluate-exercise` | Evaluate a learner's answer |
| `POST` | `/sessions` | Create an in-memory learning session |
| `GET` | `/sessions/{session_id}/report` | Read its progress report |

The service health endpoint is `GET /health`.

## Project layout

```text
backend/app/        FastAPI routes, models, Gemini chains, services
frontend/src/       React workspace and API client
tests/              API, service, and evaluation test suites
Dockerfile          Multi-stage production image
render.yaml         Render Blueprint
```

## Development checks

Run the Python unit tests with:

```powershell
python -m unittest discover -s tests -v
```

Build the frontend with:

```powershell
cd frontend
npm run build
```

## Contributors

| Contributor | Focus |
| --- | --- |
| Syed Wasia Ali Shah | AI integration, backend development, LangChain pipelines, and API |
| Alexandra | UI/UX design and user flows |
| Salahuddin | Code review, workflow design, and coordination |

## License

MIT. See [LICENSE](LICENSE).
