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
    tag: "Backend • Python",
    title: "FastAPI Input Validation & Endpoint Test",
    shortDesc:
      "Add Pydantic validation to POST /tasks and pytest edge-case coverage",
    duration: "30 min • Default Demo",
    repoUrl: "https://github.com/example/fastapi-validation-starter.git",
    description:
      "Add Pydantic request validation (reject empty or whitespace-only titles, enforce positive priority 1–5) to `POST /tasks` in the starter FastAPI repo and write pytest coverage for valid and invalid payloads.",
  },
  {
    id: "token-bucket",
    tag: "Systems • Python",
    title: "Async Token-Bucket Rate Limiter",
    shortDesc:
      "Implement per-client burst limiting middleware with deterministic clock tests",
    duration: "45 min • Intermediate",
    repoUrl: "https://github.com/example/rate-limiter-starter.git",
    description:
      "Implement an in-memory async token-bucket rate limiter dependency for FastAPI supporting configurable refill rate and burst capacity. Return HTTP 429 with `Retry-After` headers and write deterministic pytest unit tests using an injected clock.",
  },
  {
    id: "react-debounced-search",
    tag: "Frontend • TypeScript",
    title: "React Debounced Search Hook",
    shortDesc:
      "Cancel stale requests with AbortController and cover race conditions",
    duration: "35 min • Frontend",
    repoUrl: "https://github.com/example/react-search-starter.git",
    description:
      "Build a `useDebouncedSearch` TypeScript hook with a 250ms debounce window, `AbortController` cancellation for stale requests, loading/error states, and tests proving out-of-order responses never overwrite newer results.",
  },
  {
    id: "sql-pagination",
    tag: "API • Data",
    title: "Cursor-Based Pagination Endpoint",
    shortDesc:
      "Replace offset pagination with stable keyset cursors on SQLite",
    duration: "40 min • Backend",
    repoUrl: "https://github.com/example/cursor-pagination-starter.git",
    description:
      "Refactor `GET /events` from offset pagination to opaque cursor-based keyset pagination over SQLite. Ensure deterministic ordering on duplicate timestamps and write tests for empty pages, exact boundaries, and malformed cursors.",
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
