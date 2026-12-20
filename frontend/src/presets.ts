import type { CheckpointCreateRequest, RubricDimension } from "./types";

export const DEFAULT_RUBRIC: RubricDimension[] = [
  {
    key: "problem_framing",
    name: "Problem Framing",
    description:
      "Breaks requirements down clearly, identifies edge cases, and scopes prompts effectively.",
    scale_min: 1,
    scale_max: 4,
  },
  {
    key: "code_quality",
    name: "Code Quality",
    description:
      "Produces clean, idiomatic, minimal, and maintainable changes aligned with repo conventions.",
    scale_min: 1,
    scale_max: 4,
  },
  {
    key: "testing_rigor",
    name: "Testing Rigor",
    description:
      "Validates behavior with targeted tests covering happy paths and invalid/edge payloads.",
    scale_min: 1,
    scale_max: 4,
  },
  {
    key: "agent_oversight",
    name: "Agent Oversight",
    description:
      "Critically reviews agent output instead of blindly accepting unverified code.",
    scale_min: 1,
    scale_max: 4,
  },
  {
    key: "architectural_judgement",
    name: "Architectural Judgement",
    description:
      "Makes sensible trade-offs on validation boundaries, error semantics, and design clarity.",
    scale_min: 1,
    scale_max: 4,
  },
];

export interface ProblemPreset {
  id: string;
  tag: string;
  title: string;
  shortDesc: string;
  duration: string;
  repoUrl: string;
  description: string;
}

export const PROBLEM_PRESETS: ProblemPreset[] = [
  {
    id: "fastapi-validation",
    tag: "Python • FastAPI",
    title: "FastAPI Input Validation & Endpoint Test",
    shortDesc:
      "Add strict Pydantic validation to POST /tasks and pytest edge-case coverage",
    duration: "30 min • Default Demo",
    repoUrl: "https://github.com/AmanKadam-16/oculus-task-fastapi-validation.git",
    description:
      "Add strict Pydantic request validation to `POST /tasks` in `app.py`: reject empty or whitespace-only titles, enforce strict integer priority 1–5 (reject booleans and numeric strings), validate optional trimmed `tags`, reject unexpected extra fields, and expand `test_app.py` with pytest edge-case coverage.",
  },
  {
    id: "token-bucket",
    tag: "Python • Async Systems",
    title: "Async Token-Bucket Rate Limiter",
    shortDesc:
      "Harden per-client burst limiting with injected clock, locks & Retry-After",
    duration: "45 min • Intermediate",
    repoUrl: "https://github.com/AmanKadam-16/oculus-task-rate-limiter.git",
    description:
      "Harden `TokenBucketRateLimiter` in `limiter.py` for FastAPI: replace `time.time()` with an injectable monotonic clock, guard concurrent bursts with async locking, return HTTP 429 with positive integer `Retry-After` headers, bound per-client memory growth, and write deterministic pytest tests without sleeps.",
  },
  {
    id: "react-debounced-search",
    tag: "React • TypeScript",
    title: "React Debounced Search Hook",
    shortDesc:
      "Cancel stale requests with AbortController and cover race conditions",
    duration: "35 min • Frontend",
    repoUrl: "https://github.com/AmanKadam-16/oculus-task-react-search.git",
    description:
      "Upgrade `useDebouncedSearch` in `src/hooks/useDebouncedSearch.ts` with a 250ms debounce window, `AbortController` cancellation on query change/unmount, out-of-order response protection, clean empty-query resets, and Vitest tests proving stale responses never overwrite newer results.",
  },
  {
    id: "sql-pagination",
    tag: "Node.js • TypeScript • SQLite",
    title: "Cursor-Based Pagination Endpoint",
    shortDesc:
      "Replace offset pagination with stable keyset cursors on SQLite",
    duration: "40 min • Backend",
    repoUrl: "https://github.com/AmanKadam-16/oculus-task-cursor-pagination.git",
    description:
      "Refactor `GET /events` in `src/app.ts` from `OFFSET` pagination to opaque Base64URL keyset cursor pagination over SQLite. Guarantee deterministic `(created_at DESC, id DESC)` ordering across duplicate timestamps, stability under concurrent inserts, exact page boundaries, HTTP 400 on malformed cursors, and full Vitest coverage.",
  },
];

export const SAMPLE_SIMULATED_CHECKPOINTS: CheckpointCreateRequest[] = [
  {
    raw_transcript:
      "User: Add Pydantic request validation to POST /tasks in app.py. Reject empty titles and enforce priority 1 to 5.\nAgent: Added TaskCreate model with Field constraints and updated POST /tasks handler.",
    raw_diff:
      "diff --git a/app.py b/app.py\n--- a/app.py\n+++ b/app.py\n+class TaskCreate(BaseModel):\n+    title: str = Field(..., min_length=1)\n+    priority: int = Field(..., ge=1, le=5)\n-def create_task(payload: dict):\n+def create_task(payload: TaskCreate):\n",
  },
  {
    raw_transcript:
      "User: Write pytest coverage for valid, empty, whitespace, and out-of-range priority.\nAgent: Added 4 test functions to test_app.py.\n$ pytest -v\ntest_app.py::test_valid PASSED\ntest_app.py::test_empty PASSED\ntest_app.py::test_whitespace FAILED\ntest_app.py::test_priority_high PASSED\n=== 3 passed, 1 failed in 0.19s ===",
    raw_diff:
      "diff --git a/test_app.py b/test_app.py\n--- a/test_app.py\n+++ b/test_app.py\n+def test_valid(): assert True\n+def test_whitespace(): assert False\n",
  },
  {
    raw_transcript:
      "User: Strip title in a Pydantic field_validator and re-run tests.\nAgent: Added reject_blank_title validator.\n$ pytest -v\n=== 5 passed in 0.14s ===",
    raw_diff:
      "diff --git a/app.py b/app.py\n--- a/app.py\n+++ b/app.py\n+    @field_validator('title')\n+    @classmethod\n+    def reject_blank_title(cls, v: str) -> str:\n+        if not v.strip(): raise ValueError('blank')\n+        return v.strip()\n",
  },
];
