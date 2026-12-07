# CodeMentor AI frontend

React and Vite client for the AI Coding Mentor project. See the [root README](../README.md) for the full setup and deployment instructions.

## Local development

From this directory:

```bash
npm ci
npm run dev
```

Run the FastAPI backend from the project root at `http://127.0.0.1:8000`. Vite proxies `/api` and `/health` to that server.

For a separately hosted API, set `VITE_API_BASE_URL` to the backend API root, including `/api/v1`. Add the frontend origin to the backend's `CORS_ORIGINS` list.
