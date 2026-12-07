
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "/api/v1"
).replace(/\/+$/, "");

async function request(endpoint, options = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
  } catch {
    throw new Error(
      "Cannot connect to the AI Coding Mentor API. Check that the backend is online and try again."
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      data.message ||
      data.detail ||
      data.error ||
      `Request failed with status ${response.status}.`;

    const error = new Error(
      typeof message === "string" ? message : JSON.stringify(message)
    );
    error.status = response.status;
    throw error;
  }

  return data;
}

export async function checkBackendHealth() {
  const apiOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, "");
  const response = await fetch(`${apiOrigin}/health`);

  if (!response.ok) {
    throw new Error("The backend health check failed.");
  }

  return response.json();
}

export function createSession() {
  return request("/sessions", {
    method: "POST",
  });
}

export function analyzeCode({ language, code, sessionId }) {
  return request("/analyze-code", {
    method: "POST",
    body: JSON.stringify({
      language: language.toLowerCase(),
      code,
      ...(sessionId ? { session_id: sessionId } : {}),
    }),
  });
}

export function generateExercises({
  language,
  code,
  analysis,
  sessionId,
  count = 3,
}) {
  return request("/generate-exercises", {
    method: "POST",
    body: JSON.stringify({
      language: language.toLowerCase(),
      code,
      analysis,
      count,
      ...(sessionId ? { session_id: sessionId } : {}),
    }),
  });
}

export function evaluateExercise({
  language,
  exercise,
  answer,
  sessionId,
}) {
  return request("/evaluate-exercise", {
    method: "POST",
    body: JSON.stringify({
      language: language.toLowerCase(),
      exercise,
      answer,
      ...(sessionId ? { session_id: sessionId } : {}),
    }),
  });
}

export function getSessionReport(sessionId) {
  return request(`/sessions/${encodeURIComponent(sessionId)}/report`);
}
