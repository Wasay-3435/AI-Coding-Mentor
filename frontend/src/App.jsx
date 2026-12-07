
import { useEffect, useState } from "react";
import {
  checkBackendHealth,
  createSession,
  analyzeCode,
  generateExercises,
  evaluateExercise,
  getSessionReport,
} from "./services/api";
import "./App.css";

const starterCode = {
  Python:
    'def greet(name):\n    message = "Hello, "\n    return message + name\n\nprint(greet("World"))',
  JavaScript:
    'function greet(name) {\n  const message = "Hello, ";\n  return message + name;\n}\n\nconsole.log(greet("World"));',
  Java:
    'public class Main {\n    public static String greet(String name) {\n        String message = "Hello, ";\n        return message + name;\n    }\n\n    public static void main(String[] args) {\n        System.out.println(greet("World"));\n    }\n}',
  "C++":
    '#include <iostream>\n#include <string>\nusing namespace std;\n\nstring greet(string name) {\n    return "Hello, " + name;\n}\n\nint main() {\n    cout << greet("World") << endl;\n    return 0;\n}',
};

function App() {
  const [language, setLanguage] = useState("Python");
  const [code, setCode] = useState(starterCode.Python);
  const [activeTab, setActiveTab] = useState("Analysis");

  const [sessionId, setSessionId] = useState(null);
  const [backendStatus, setBackendStatus] = useState("checking");
  const [progress, setProgress] = useState(null);
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState("");

  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [analysisElapsedSeconds, setAnalysisElapsedSeconds] = useState(0);
  const [error, setError] = useState("");

  const [exercises, setExercises] = useState([]);
  const [exercisesLoading, setExercisesLoading] = useState(false);
  const [exercisesError, setExercisesError] = useState("");

  // New state: each exercise has its own answer and evaluation result.
  const [exerciseAnswers, setExerciseAnswers] = useState({});
  const [evaluationResults, setEvaluationResults] = useState({});
  const [evaluatingExercises, setEvaluatingExercises] = useState({});
  const [evaluationErrors, setEvaluationErrors] = useState({});

  useEffect(() => {
    let active = true;

    checkBackendHealth()
      .then(() => {
        if (active) setBackendStatus("online");
      })
      .catch(() => {
        if (active) setBackendStatus("offline");
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      setAnalysisElapsedSeconds(0);
      return undefined;
    }

    const timer = window.setInterval(() => {
      setAnalysisElapsedSeconds((seconds) => seconds + 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [loading]);

  function isSessionNotFoundError(err) {
    return (
      err?.status === 404 &&
      typeof err.message === "string" &&
      err.message.startsWith("Learning session '")
    );
  }

  async function createFreshSession() {
    const session = await createSession();
    const id = session.session_id ?? session.id;

    if (!id) {
      throw new Error("The backend did not return a session ID.");
    }

    setSessionId(id);
    setProgress(null);
    setProgressError("");
    return id;
  }

  async function ensureSession() {
    if (sessionId) return sessionId;
    return createFreshSession();
  }

  async function withSessionRecovery(action) {
    const currentSessionId = await ensureSession();

    try {
      return {
        sessionId: currentSessionId,
        result: await action(currentSessionId),
      };
    } catch (err) {
      if (!isSessionNotFoundError(err)) throw err;

      const freshSessionId = await createFreshSession();
      return {
        sessionId: freshSessionId,
        result: await action(freshSessionId),
      };
    }
  }

  async function handleLoadProgress() {
    if (!sessionId) {
      setProgress(null);
      setProgressError("");
      return;
    }

    setProgressLoading(true);
    setProgressError("");

    try {
      let report;
      try {
        report = await getSessionReport(sessionId);
      } catch (err) {
        if (!isSessionNotFoundError(err)) throw err;
        const freshSessionId = await createFreshSession();
        report = await getSessionReport(freshSessionId);
      }
      setProgress(report);
    } catch (err) {
      setProgressError(
        err instanceof Error
          ? err.message
          : "Unable to load your learning progress."
      );
    } finally {
      setProgressLoading(false);
    }
  }

  function clearExerciseResults() {
    setExercises([]);
    setExercisesError("");
    setExerciseAnswers({});
    setEvaluationResults({});
    setEvaluatingExercises({});
    setEvaluationErrors({});
  }

  async function handleAnalyze() {
    if (!code.trim()) {
      setError("Please enter some code before requesting an analysis.");
      setAnalysis(null);
      setActiveTab("Analysis");
      return;
    }

    setLoading(true);
    setError("");
    setAnalysis(null);
    clearExerciseResults();
    setActiveTab("Analysis");

    try {
      const { sessionId: currentSessionId, result } = await withSessionRecovery(
        (id) => analyzeCode({ language, code, sessionId: id })
      );

      setAnalysis(result);
      if (activeTab === "Progress") {
        const report = await getSessionReport(currentSessionId);
        setProgress(report);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while analyzing your code."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerateExercises() {
    if (!analysis) {
      setExercisesError(
        "Analyze your code first to generate personalized exercises."
      );
      return;
    }

    setExercisesLoading(true);
    setExercisesError("");
    setExercises([]);
    setExerciseAnswers({});
    setEvaluationResults({});
    setEvaluationErrors({});

    try {
      const { sessionId: currentSessionId, result } = await withSessionRecovery(
        (id) =>
          generateExercises({
            language,
            code,
            analysis,
            sessionId: id,
            count: 3,
          })
      );

      if (!Array.isArray(result.exercises)) {
        throw new Error(
          "The backend response did not contain an exercises list."
        );
      }

      setExercises(result.exercises);
      if (activeTab === "Progress") {
        const report = await getSessionReport(currentSessionId);
        setProgress(report);
      }
    } catch (err) {
      setExercisesError(
        err instanceof Error
          ? err.message
          : "Something went wrong while generating exercises."
      );
    } finally {
      setExercisesLoading(false);
    }
  }

  // New handler: submit one exercise answer to the backend.
  async function handleEvaluateExercise(exercise, index) {
    const answer = exerciseAnswers[index] ?? "";

    if (!answer.trim()) {
      setEvaluationErrors((previous) => ({
        ...previous,
        [index]: "Please enter your solution before submitting.",
      }));
      return;
    }

    setEvaluatingExercises((previous) => ({
      ...previous,
      [index]: true,
    }));

    setEvaluationErrors((previous) => ({
      ...previous,
      [index]: "",
    }));

    try {
      const { sessionId: currentSessionId, result } = await withSessionRecovery(
        (id) => evaluateExercise({ language, exercise, answer, sessionId: id })
      );

      setEvaluationResults((previous) => ({
        ...previous,
        [index]: result,
      }));

      try {
        const report = await getSessionReport(currentSessionId);
        setProgress(report);
      } catch (reportError) {
        // The evaluation succeeded; the report can be refreshed when Progress opens.
        console.warn("Could not refresh the learning progress report.", reportError);
      }
    } catch (err) {
      setEvaluationErrors((previous) => ({
        ...previous,
        [index]:
          err instanceof Error
            ? err.message
            : "Something went wrong while evaluating your answer.",
      }));
    } finally {
      setEvaluatingExercises((previous) => ({
        ...previous,
        [index]: false,
      }));
    }
  }

  function changeLanguage(nextLanguage) {
    setLanguage(nextLanguage);
    setCode(starterCode[nextLanguage]);
    setAnalysis(null);
    setError("");
    clearExerciseResults();
  }

  function handleCodeChange(value) {
    setCode(value);
    setAnalysis(null);
    setError("");
    clearExerciseResults();
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="AI Coding Mentor home">
          <div className="brand-icon">&lt;/&gt;</div>
          <div className="brand-copy">
            <span className="brand-name">
              CodeMentor<span> AI</span>
            </span>
            <span className="brand-subtitle">
              YOUR PERSONAL CODING COACH
            </span>
          </div>
        </a>

        <div className="topbar-center" role="status" aria-live="polite">
          <span className={`status-dot status-${backendStatus}`} />
          <span>
            {backendStatus === "checking"
              ? "Connecting to API"
              : backendStatus === "online"
                ? "API online"
                : "API unavailable"}
          </span>
          <span className="topbar-divider">/</span>
          <span className="muted">
            {sessionId ? "Learning session active" : "New learning session"}
          </span>
        </div>

        <div className="topbar-right">
          <a
            className="project-link"
            href="https://github.com/Wasay-3435/AI-Coding-Mentor"
            target="_blank"
            rel="noreferrer"
            aria-label="View CodeMentor AI on GitHub"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.56.1.76-.24.76-.54v-2.08c-3.1.68-3.75-1.31-3.75-1.31-.5-1.3-1.23-1.65-1.23-1.65-1.01-.7.08-.69.08-.69 1.12.08 1.72 1.15 1.72 1.15.99 1.7 2.6 1.2 3.23.91.1-.72.39-1.2.7-1.48-2.47-.28-5.06-1.23-5.06-5.48 0-1.21.43-2.2 1.15-2.97-.12-.28-.5-1.41.11-2.94 0 0 .94-.3 3.06 1.13a10.64 10.64 0 0 1 5.57 0c2.12-1.43 3.06-1.13 3.06-1.13.61 1.53.23 2.66.11 2.94.72.77 1.15 1.76 1.15 2.97 0 4.26-2.6 5.2-5.08 5.47.4.35.76 1.02.76 2.06v3.05c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z"
              />
            </svg>
            <span>View project</span>
          </a>
        </div>
      </header>

      <main className="workspace">
        <section className="page-heading">
          <div>
            <div className="eyebrow">YOUR LEARNING WORKSPACE</div>
            <h1>
              Write code. <span>Understand more.</span>
            </h1>
            <p>
              Practice programming with a mentor that helps you learn, not
              just fix.
            </p>
          </div>

          <div className="session-chip">
            <span className="session-indicator" />
            {sessionId ? "Session active" : "Practice mode"}
          </div>
        </section>

        <section className="workspace-grid">
          <div className="editor-panel panel">
            <div className="panel-heading editor-heading">
              <div className="panel-title">
                <span className="file-icon">{"</>"}</span>
                <span>Code editor</span>
                <span className="file-tab">
                  main.
                  {language === "Python"
                    ? "py"
                    : language === "JavaScript"
                      ? "js"
                      : language === "Java"
                        ? "java"
                        : "cpp"}
                </span>
              </div>

              <label className="language-select">
                <span className="sr-only">Programming language</span>
                <select
                  value={language}
                  onChange={(event) => changeLanguage(event.target.value)}
                  disabled={loading || exercisesLoading}
                >
                  {Object.keys(starterCode).map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="editor-body">
              <div className="line-numbers" aria-hidden="true">
                {code.split("\n").map((_, index) => (
                  <span key={index}>{index + 1}</span>
                ))}
              </div>

              <label className="sr-only" htmlFor="code-input">
                Your code
              </label>
              <textarea
                id="code-input"
                className="code-input"
                spellCheck="false"
                autoCapitalize="off"
                autoComplete="off"
                value={code}
                disabled={loading || exercisesLoading}
                onChange={(event) => handleCodeChange(event.target.value)}
                aria-label="Code editor"
              />
            </div>

            <div className="editor-footer">
              <span>
                <span className="footer-dot" />
                {language}
              </span>
              <span>{code.split("\n").length} lines</span>
              <span>UTF-8</span>
            </div>

            <div className="editor-actions">
              <div className="editor-hint">
                <span className="hint-symbol">⌘</span>
                Learn by doing
              </div>

              <button
                className="primary-button"
                onClick={handleAnalyze}
                disabled={loading || exercisesLoading}
              >
                <span>{loading ? "◌" : "✦"}</span>
                {loading ? "Analyzing..." : "Analyze code"}
                {!loading && <span className="button-arrow">→</span>}
              </button>
            </div>
          </div>

          <section className="mentor-panel panel">
            <div className="mentor-heading">
              <div className="mentor-identity">
                <div className="mentor-icon">✳</div>
                <div>
                  <h2>AI Mentor</h2>
                  <span>Your personal programming guide</span>
                </div>
              </div>
              <span className="ai-badge">AI POWERED</span>
            </div>

            <nav className="mentor-tabs" aria-label="Mentor sections">
              {["Analysis", "Exercises", "Progress"].map((tab) => (
                <button
                  key={tab}
                  className={`mentor-tab ${activeTab === tab ? "active" : ""}`}
                  onClick={() => {
                    setActiveTab(tab);
                    if (tab === "Progress") {
                      handleLoadProgress();
                    }
                  }}
                >
                  <span>
                    {tab === "Analysis"
                      ? "◈"
                      : tab === "Exercises"
                        ? "⌘"
                        : "↗"}
                  </span>
                  {tab}
                </button>
              ))}
            </nav>

            <div className="mentor-content">
              {activeTab === "Analysis" && (
                <>
                  {loading && (
                    <div className="welcome-card analysis-loading" role="status" aria-live="polite">
                      <div className="welcome-icon">✦</div>
                      <div>
                        <h3>Reviewing your code...</h3>
                        <p>
                          {analysisElapsedSeconds < 20
                            ? "Gemini is checking syntax, behavior, and likely logic issues."
                            : "Gemini is still processing. Free-tier capacity can affect response time."}
                        </p>
                        <span className="analysis-elapsed">{analysisElapsedSeconds}s elapsed</span>
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="demo-notice" role="alert">
                      <span>!</span>
                      <div>
                        <strong>Analysis failed</strong>
                        <p>{error}</p>
                        <button
                          className="secondary-button"
                          onClick={handleAnalyze}
                          disabled={loading}
                        >
                          Try again
                        </button>
                      </div>
                    </div>
                  )}

                  {!loading && !error && !analysis && (
                    <>
                      <div className="welcome-card">
                        <div className="welcome-icon">✦</div>
                        <div>
                          <h3>Let's understand your code</h3>
                          <p>
                            Click Analyze code to receive a real AI-generated
                            review of your submission.
                          </p>
                        </div>
                      </div>

                      <div className="section-label">WHAT YOU'LL GET</div>

                      <div className="feature-row">
                        <div className="feature-icon purple">⌕</div>
                        <div>
                          <h4>Code review</h4>
                          <p>
                            Understand logic, bugs and possible improvements.
                          </p>
                        </div>
                      </div>

                      <div className="feature-row">
                        <div className="feature-icon green">✓</div>
                        <div>
                          <h4>Actionable feedback</h4>
                          <p>
                            Learn why a change matters, not just what to
                            change.
                          </p>
                        </div>
                      </div>

                      <div className="feature-row">
                        <div className="feature-icon orange">✧</div>
                        <div>
                          <h4>Personalized practice</h4>
                          <p>
                            Turn what you learn into your next coding
                            challenge.
                          </p>
                        </div>
                      </div>

                      <div className="mentor-tip">
                        <span>✧</span>
                        <p>
                          <strong>Learning tip</strong>
                          <br />
                          Try to explain what your code does before asking for
                          feedback.
                        </p>
                      </div>
                    </>
                  )}

                  {!loading && !error && analysis && (
                    <div className="analysis-results">
                      <div className="result-heading">
                        <span className="result-status">✓</span>
                        <div>
                          <h3>Analysis complete</h3>
                          <p>Your code has been reviewed.</p>
                        </div>
                      </div>

                      <div className="section-label">SUMMARY</div>
                      <div className="result-card">
                        <p>{analysis.summary}</p>
                      </div>

                      <div className="section-label">
                        ISSUES ({analysis.issues?.length ?? 0})
                      </div>

                      {analysis.issues?.length ? (
                        analysis.issues.map((issue, index) => (
                          <div className="issue-card" key={index}>
                            <div className="issue-meta">
                              <span className="issue-type">{issue.type}</span>
                              <span
                                className={`severity severity-${String(
                                  issue.severity
                                ).toLowerCase()}`}
                              >
                                {issue.severity}
                              </span>
                            </div>
                            <p>{issue.explanation}</p>
                          </div>
                        ))
                      ) : (
                        <div className="result-card">
                          <p>No issues were reported by the analysis.</p>
                        </div>
                      )}

                      <div className="section-label">SUGGESTIONS</div>

                      {analysis.suggestions?.length ? (
                        <ul className="suggestion-list">
                          {analysis.suggestions.map((suggestion, index) => (
                            <li key={index}>{suggestion}</li>
                          ))}
                        </ul>
                      ) : (
                        <div className="result-card">
                          <p>No additional suggestions were provided.</p>
                        </div>
                      )}

                      <button
                        className="secondary-button"
                        onClick={() => setActiveTab("Exercises")}
                      >
                        Continue to practice →
                      </button>
                    </div>
                  )}
                </>
              )}

              {activeTab === "Exercises" && (
                <div className="exercises-view">
                  <div className="exercise-intro">
                    <div>
                      <div className="section-label">PERSONALIZED PRACTICE</div>
                      <h3>Build your skills</h3>
                      <p>
                        Exercises are generated from your code and its analysis.
                      </p>
                    </div>

                    <button
                      className="primary-button generate-button"
                      onClick={handleGenerateExercises}
                      disabled={exercisesLoading || loading || !analysis}
                    >
                      {exercisesLoading
                        ? "Generating..."
                        : "✦ Generate exercises"}
                    </button>
                  </div>

                  {!analysis && (
                    <div className="empty-state">
                      <div className="empty-icon">⌘</div>
                      <h3>Analysis comes first</h3>
                      <p>
                        Analyze your code before generating exercises tailored
                        to your learning needs.
                      </p>
                      <button
                        className="secondary-button"
                        onClick={() => setActiveTab("Analysis")}
                      >
                        Go to analysis →
                      </button>
                    </div>
                  )}

                  {exercisesError && (
                    <div className="demo-notice" role="alert">
                      <span>!</span>
                      <div>
                        <strong>Exercise generation failed</strong>
                        <p>{exercisesError}</p>
                        <button
                          className="secondary-button"
                          onClick={handleGenerateExercises}
                          disabled={exercisesLoading || !analysis}
                        >
                          Try again
                        </button>
                      </div>
                    </div>
                  )}

                  {exercisesLoading && (
                    <div className="welcome-card">
                      <div className="welcome-icon">✦</div>
                      <div>
                        <h3>Creating your exercises...</h3>
                        <p>
                          The AI mentor is preparing practice tasks based on
                          your analysis.
                        </p>
                      </div>
                    </div>
                  )}

                  {!exercisesLoading &&
                    !exercisesError &&
                    exercises.length === 0 &&
                    analysis && (
                      <div className="empty-state exercise-empty">
                        <div className="empty-icon">✧</div>
                        <h3>Ready when you are</h3>
                        <p>
                          Generate a set of practice exercises to reinforce
                          what you've learned.
                        </p>
                      </div>
                    )}

                  {!exercisesLoading &&
                    exercises.map((exercise, index) => (
                      <article className="exercise-card" key={index}>
                        <div className="exercise-card-heading">
                          <span className="exercise-number">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span
                            className={`difficulty difficulty-${String(
                              exercise.difficulty
                            ).toLowerCase()}`}
                          >
                            {exercise.difficulty}
                          </span>
                        </div>

                        <h3>{exercise.title}</h3>
                        <div className="exercise-concept">
                          {exercise.concept}
                        </div>
                        <p className="exercise-instructions">
                          {exercise.instructions}
                        </p>

                        {exercise.starter_code && (
                          <>
                            <div className="section-label">STARTER CODE</div>
                            <pre className="exercise-code">
                              <code>{exercise.starter_code}</code>
                            </pre>
                          </>
                        )}

                        {exercise.expected_skills?.length > 0 && (
                          <div className="skill-list">
                            {exercise.expected_skills.map((skill, skillIndex) => (
                              <span key={skillIndex} className="skill-chip">
                                {skill}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Added answer editor, submission and feedback. */}
                        <div className="answer-section">
                          <label
                            className="answer-label"
                            htmlFor={`exercise-answer-${index}`}
                          >
                            Your solution
                          </label>

                          <textarea
                            id={`exercise-answer-${index}`}
                            className="answer-editor"
                            value={exerciseAnswers[index] ?? ""}
                            onChange={(event) => {
                              const value = event.target.value;

                              setExerciseAnswers((previous) => ({
                                ...previous,
                                [index]: value,
                              }));

                              setEvaluationErrors((previous) => ({
                                ...previous,
                                [index]: "",
                              }));
                            }}
                            placeholder="Write your solution here..."
                            spellCheck={false}
                            rows={7}
                          />

                          <button
                            type="button"
                            className="primary-button evaluate-button"
                            onClick={() =>
                              handleEvaluateExercise(exercise, index)
                            }
                            disabled={Boolean(evaluatingExercises[index])}
                          >
                            {evaluatingExercises[index]
                              ? "Evaluating..."
                              : "✦ Submit for evaluation"}
                          </button>

                          {evaluationErrors[index] && (
                            <div className="demo-notice evaluation-error" role="alert">
                              <span>!</span>
                              <div>
                                <strong>Evaluation failed</strong>
                                <p>{evaluationErrors[index]}</p>
                              </div>
                            </div>
                          )}

                          {evaluationResults[index] && (
                            <div className="evaluation-result">
                              <div className="evaluation-heading">
                                <h4>Evaluation results</h4>
                                <span className="evaluation-score">
                                  {evaluationResults[index].score}/100
                                </span>
                              </div>

                              <p>
                                <strong>Result: </strong>
                                {evaluationResults[index].is_correct
                                  ? "Correct"
                                  : "Needs improvement"}
                              </p>

                              {evaluationResults[index].feedback && (
                                <p>{evaluationResults[index].feedback}</p>
                              )}

                              {evaluationResults[index].explanation && (
                                <div className="evaluation-detail">
                                  <h5>Explanation</h5>
                                  <p>{evaluationResults[index].explanation}</p>
                                </div>
                              )}

                              {evaluationResults[index].hint && (
                                <div className="evaluation-detail">
                                  <h5>Hint</h5>
                                  <p>{evaluationResults[index].hint}</p>
                                </div>
                              )}

                              {evaluationResults[index].strengths?.length > 0 && (
                                <div className="evaluation-detail">
                                  <h5>What you did well</h5>
                                  <ul>
                                    {evaluationResults[index].strengths.map(
                                      (item, itemIndex) => (
                                        <li key={itemIndex}>{item}</li>
                                      )
                                    )}
                                  </ul>
                                </div>
                              )}

                              {evaluationResults[index].improvements?.length > 0 && (
                                <div className="evaluation-detail">
                                  <h5>Areas to improve</h5>
                                  <ul>
                                    {evaluationResults[index].improvements.map(
                                      (item, itemIndex) => (
                                        <li key={itemIndex}>{item}</li>
                                      )
                                    )}
                                  </ul>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </article>
                    ))}
                </div>
              )}

              {activeTab === "Progress" && (
                <div className="progress-view">
                  <div className="progress-heading">
                    <div>
                      <div className="section-label">YOUR LEARNING ACTIVITY</div>
                      <h3>Your learning journey</h3>
                      <p>Track your practice and identify what to work on next.</p>
                    </div>
                    {sessionId && (
                      <button
                        type="button"
                        className="secondary-button progress-refresh"
                        onClick={handleLoadProgress}
                        disabled={progressLoading}
                      >
                        {progressLoading ? "Refreshing..." : "Refresh report"}
                      </button>
                    )}
                  </div>

                  {!sessionId && (
                    <div className="empty-state progress-empty">
                      <div className="empty-icon">↗</div>
                      <h3>Your progress starts here</h3>
                      <p>Analyze some code to create a learning session. Your analyses, exercises, and evaluation results will appear here.</p>
                      <button
                        className="secondary-button"
                        onClick={() => setActiveTab("Analysis")}
                      >
                        Go to code analysis →
                      </button>
                    </div>
                  )}

                  {sessionId && progressLoading && (
                    <div className="welcome-card progress-loading" role="status" aria-live="polite">
                      <div className="welcome-icon">↻</div>
                      <div>
                        <h3>Loading your progress...</h3>
                        <p>Retrieving your latest learning-session report.</p>
                      </div>
                    </div>
                  )}

                  {sessionId && progressError && (
                    <div className="error-message" role="alert">
                      <strong>Unable to load progress</strong>
                      <p>{progressError}</p>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={handleLoadProgress}
                        disabled={progressLoading}
                      >
                        Try again
                      </button>
                    </div>
                  )}

                  {sessionId && progress && !progressLoading && (
                    <>
                      <div className="progress-summary-card">
                        <div className="progress-summary-top">
                          <span className="progress-kicker">SESSION OVERVIEW</span>
                          <span className="progress-session-date">
                            Started {new Date(progress.started_at).toLocaleString()}
                          </span>
                        </div>
                        <p>{progress.summary}</p>
                      </div>

                      <div className="progress-grid">
                        <div className="progress-card">
                          <span>Code analyses</span>
                          <strong>{progress.total_analyses}</strong>
                        </div>
                        <div className="progress-card">
                          <span>Exercises generated</span>
                          <strong>{progress.total_exercises_generated}</strong>
                        </div>
                        <div className="progress-card">
                          <span>Exercises attempted</span>
                          <strong>{progress.total_exercises_attempted}</strong>
                        </div>
                        <div className="progress-card">
                          <span>Average score</span>
                          <strong>{Number(progress.average_score).toFixed(1)}<small>%</small></strong>
                        </div>
                        <div className="progress-card">
                          <span>Correct answers</span>
                          <strong>{progress.correct_answers}</strong>
                        </div>
                      </div>

                      <section className="progress-section" aria-labelledby="progress-performance-title">
                        <div className="progress-section-heading">
                          <h4 id="progress-performance-title">Practice performance</h4>
                          <span>{progress.total_exercises_attempted} submitted</span>
                        </div>
                        {progress.total_exercises_attempted > 0 ? (
                          <>
                            <div className="progress-performance-row">
                              <span>Average score</span>
                              <strong>{Number(progress.average_score).toFixed(1)}%</strong>
                            </div>
                            <div className="progress-track" role="progressbar" aria-label="Average exercise score" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress.average_score)}>
                              <span style={{ width: `${Math.max(0, Math.min(100, progress.average_score))}%` }} />
                            </div>
                            <p className="progress-supporting-text">{progress.correct_answers} of {progress.total_exercises_attempted} submitted answers marked correct.</p>
                          </>
                        ) : (
                          <p className="progress-supporting-text">Submit a solution to one of your exercises to see your performance here.</p>
                        )}
                      </section>

                      <section className="progress-section" aria-labelledby="progress-concepts-title">
                        <div className="progress-section-heading">
                          <h4 id="progress-concepts-title">Concepts to practise</h4>
                          <span>{progress.concepts_to_practice.length} identified</span>
                        </div>
                        {progress.concepts_to_practice.length > 0 ? (
                          <div className="progress-concept-list">
                            {progress.concepts_to_practice.map((concept) => (
                              <span className="progress-concept-chip" key={concept}>{concept}</span>
                            ))}
                          </div>
                        ) : (
                          <p className="progress-supporting-text">No specific concepts have been flagged yet. Keep practising to build a clearer picture.</p>
                        )}
                      </section>

                      <section className="progress-section" aria-labelledby="progress-recommendations-title">
                        <div className="progress-section-heading">
                          <h4 id="progress-recommendations-title">Recommended next steps</h4>
                        </div>
                        <ul className="progress-recommendations">
                          {progress.recommendations.map((recommendation, index) => (
                            <li key={`${index}-${recommendation}`}>{recommendation}</li>
                          ))}
                        </ul>
                      </section>

                      <p className="progress-storage-note">Progress is stored in the active backend session. Restarting the backend currently clears session history.</p>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="mentor-footer">
              <span className="footer-sparkle">✳</span>
              <span>Built to help you think like a programmer.</span>
            </div>
          </section>
        </section>

        <footer className="app-footer">
          <span>
            CODEMENTOR AI <span className="footer-separator">/</span>{" "}
            LEARNING BY UNDERSTANDING
          </span>
          <span>
            Made for curious minds <span className="footer-heart">♥</span>
          </span>
        </footer>
      </main>
    </div>
  );
}

export default App;
