# Agent-Assisted Coding Interview Platform — Antigravity Build Spec

> **Context:** Gemini 4 Sprint: Idea Sprints – Road to MVP (Pune, Dec 19–20, 2026)
> **Deadline:** Sunday, Dec 20, 2026 at 11:59 PM IST
> **Deployment Target:** Single Google Cloud Run service (FastAPI serving API + built React SPA) with a seeded demo interview loaded on startup.

---

## 1. Mission & User Experience Scenario

### Core Loop (MVP)
Prove one end-to-end loop with **zero manual transcript uploads**:
1. Interviewer creates a session with a problem statement (task title, description, starter repo URL, and rubric) or launches the seeded demo.
2. Candidate opens their link, clones the task repo, and runs one command (`./interview.sh <session_id> gemini` or `--watch` for GUI IDEs).
3. The local **`interview-bridge` CLI** silently captures terminal/agent activity + `git diff` and streams checkpoints automatically to Cloud Run.
4. A **LangGraph** workflow on the backend normalizes events, computes **hard facts in Python** (never by the LLM), calls **Gemini 4 Neon** for 1–3 evidence-linked follow-up questions, validates `event_ids`, and retries once on schema failure.
5. The **Interviewer React Dashboard** auto-refreshes with the live timeline, facts, and suggested questions; the interviewer marks questions `asked` or `dismissed` and adds notes.
6. On session end, a **LangGraph** scorecard graph invokes **Gemini 4 Carbon** to draft an evidence-linked rubric scorecard; the interviewer can override scores and record a final decision.

### How We Set the Problem Statement
The problem statement is configured per interview session and flows to both the Candidate UI and the Gemini prompts:
1. **Session Creation (`POST /api/sessions` or Home Page Form):**
   * **Fields:** `task_title`, `task_description` (Markdown), `repo_url` (Git URL of the starter task repo), and `rubric` (5 dimensions on a 1–4 scale, pre-filled with sensible defaults).
   * **Preset Templates (UI Dropdown):** Include 1–2 built-in presets on the Home page (including the seeded FastAPI task) so an interviewer can spin up a session in one click without typing a prompt from scratch.
2. **Candidate Delivery (`/candidate/:sessionId`):**
   * Renders the exact `task_title` and `task_description`, plus a 1-click copy block:
     ```bash
     git clone <repo_url> && cd <repo_dir> && ./interview.sh <session_id> gemini
     ```
3. **LLM Grounding:**
   * Both `Gemini 4 Neon` (live questions) and `Gemini 4 Carbon` (scorecard) receive `task_title`, `task_description`, and `rubric` in their system context so every follow-up question and score is anchored to what the candidate was actually asked to build.
4. **Seeded Demo Problem Statement (`demo-session-1`):**
   * **Title:** *FastAPI Input Validation & Endpoint Test*
   * **Description:** *"Add Pydantic request validation (reject empty titles, enforce positive priority 1–5) to `POST /tasks` in the starter FastAPI repo and write pytest coverage for valid and invalid payloads."*
   * **Starter Repo:** Lightweight local/GitHub FastAPI repo containing `app.py`, `test_app.py`, and `interview.sh`.

### UI Split: Interviewer vs. Candidate
* **Interviewer UI (Primary React Dashboard — `/interviewer/:sessionId`):**
  * Session creator (with problem statement presets) + instant **"Launch Seeded Demo"** button on `/`.
  * Live auto-polling (every 3–4s) 3-column dashboard: **Event Timeline**, **Deterministic Hard Facts**, and **Suggested Follow-Up Questions** (with `Asked` / `Dismissed` toggles and inline notes).
  * **End Session & Scorecard View:** Displays Gemini 4 Carbon's evidence-linked rubric scores, allows inline score overrides, and saves the final human decision.
* **Candidate UI (Minimal Onboarding & Status Page — `/candidate/:sessionId`):**
  * **No manual transcript upload.**
  * Displays the problem statement (`task_title` + `task_description`), repo clone URL, and a **one-click copy command** to start the local bridge.
  * Shows a live **Connection & Sync Indicator** (e.g., *"Bridge Connected • Last checkpoint synced 12s ago"*).

### Strict Non-Goals (DO NOT BUILD IN MVP)
* No authentication, user accounts, or multi-tenancy.
* No external databases (SQLite only; seed demo data on startup to survive Cloud Run restarts).
* No automated hire/no-hire verdicts from Gemini (human interviewer decides).
* No screen, camera, or full-duplex audio streaming in the core MVP (Phase 7 stretch only).

---

## 2. Engineering & GenAI Coding Standards

All generated code must follow production-grade Python, GenAI, and React standards:

* **Pydantic v2 Everywhere:**
  * Use `pydantic>=2.0` for all FastAPI request/response DTOs, SQLite serialization boundaries, and Gemini structured output schemas (`response_schema`).
  * Use `pydantic-settings` (`BaseSettings`) in `backend/config.py` for environment variables (`GEMINI_API_KEY`, `NEON_MODEL`, `CARBON_MODEL`, `DB_PATH`, `LOG_LEVEL`)—never scatter `os.getenv()` across modules.
  * Enforce field constraints (`Field(..., min_length=1, max_length=...)`, `Literal[...]`, `Annotated`) and `@field_validator` where appropriate.
* **Strict Typing & Modern Python (3.11+):**
  * Full type annotations on all functions, methods, and LangGraph state definitions (`TypedDict` or Pydantic `BaseModel` state).
  * Use `enum.StrEnum` for closed sets (`EventType`, `QuestionStatus`, `SessionStatus`, `Priority`).
  * No bare `except:`; catch specific exceptions and return structured FastAPI `HTTPException` payloads.
* **GenAI & LangGraph Best Practices:**
  * Keep prompts in a dedicated `backend/prompts.py` module (never inline giant prompt strings inside route handlers).
  * Separate **deterministic nodes** (parsing, diff math, `event_id` validation) from **probabilistic LLM nodes** inside LangGraph.
  * Always validate LLM outputs against Pydantic schemas + server-side referential integrity (`event_ids` must exist in SQLite) before persisting.
  * Never let LLM failures crash the API—handle retries cleanly inside LangGraph conditional edges and surface typed error states.
* **Observability & Code Hygiene:**
  * Use Python's `logging` module with structured context (e.g., `session_id`, `checkpoint_id`, `model`, `latency_ms`)—no raw `print()` statements in backend code.
  * Keep FastAPI routes thin; delegate business logic to `services/` or `graphs/`.
  * Format & lint Python with `ruff` conventions; use **TypeScript strict mode** (`"strict": true`) in the React frontend with typed API clients (`frontend/src/api.ts`).

---

## 3. Locked Tech Stack & Model Mapping

| Layer | Technology / Model | Purpose |
| :--- | :--- | :--- |
| **Backend API** | Python 3.11+, FastAPI, Uvicorn | REST API + serves production React `dist/` bundle |
| **Validation & Config** | Pydantic v2, `pydantic-settings` | Strict DTOs, structured LLM schemas, typed env config |
| **Agentic Orchestration** | **LangGraph** (`langgraph`) | Stateful graphs for Checkpoint Pipeline & Scorecard Pipeline (deterministic nodes, `event_id` validation, conditional 1x retry) |
| **AI SDK** | `google-genai` (called inside LangGraph nodes) | Direct structured JSON output calls to Gemini 4 models |
| **Live Questions Model** | `Gemini 4 Neon` (Text-out, 40K RPM) | Low-latency structured JSON follow-up questions + fallback text normalization |
| **Scorecard Model** | `Gemini 4 Carbon` (Text-out, 20K RPM) | Long-context post-session rubric scorecard synthesis |
| **Frontend** | **React 18 + TypeScript + Vite + Tailwind CSS** | Clean, type-safe SPA for Interviewer Dashboard & Candidate Onboarding |
| **Local Capture** | Python `interview-bridge` CLI (`pty` + `git diff`) | Zero-friction candidate capture for any CLI agent or GUI IDE (`--watch`) |
| **Database** | SQLite (`sqlite3`) | Lightweight persistence; auto-seeded on startup |
| **Deployment** | Multi-stage Docker + Google Cloud Run | Builds React frontend + runs FastAPI on `$PORT` (default `8080`) |

---

## 4. Recommended Repository Structure

```text
.
├── Dockerfile                   # Multi-stage: Node (build React) -> Python (FastAPI)
├── requirements.txt             # fastapi, uvicorn, langgraph, google-genai, pydantic, pydantic-settings
├── bridge/
│   ├── interview_bridge.py      # Standalone Python CLI (PTY wrapper + --watch + --replay)
│   └── interview.sh             # One-line launcher script included in candidate task repo
├── backend/
│   ├── main.py                  # FastAPI app, API routes, startup seeding, React static serving
│   ├── config.py                # Pydantic BaseSettings (GEMINI_API_KEY, model names, DB path)
│   ├── db.py                    # SQLite connection helper & schema initialization
│   ├── schemas.py               # Pydantic v2 models, StrEnums, and Gemini structured output schemas
│   ├── prompts.py               # Versioned system/user prompt templates for Neon & Carbon
│   ├── parser.py                # Deterministic parser (JSONL/text + git diff)
│   ├── facts.py                 # Deterministic Python hard-facts calculator
│   ├── graphs/
│   │   ├── checkpoint_graph.py  # LangGraph: parse -> facts -> neon -> validate -> (retry) -> save
│   │   └── scorecard_graph.py   # LangGraph: load_context -> carbon -> validate -> (retry) -> save
│   └── seed.py                  # Seeded FastAPI demo session (3 checkpoints)
├── frontend/                    # React + TypeScript (strict) + Vite + Tailwind CSS
│   ├── package.json
│   └── src/
│       ├── App.tsx              # Router: /, /interviewer/:id, /candidate/:id
│       ├── types.ts             # TypeScript interfaces mirroring backend Pydantic schemas
│       ├── api.ts               # Typed fetch client for FastAPI endpoints
│       ├── pages/
│       │   ├── Home.tsx         # Problem statement creator (with presets) + Launch Seeded Demo
│       │   ├── Interviewer.tsx  # Live polling dashboard + Scorecard override view
│       │   └── Candidate.tsx    # Task brief + 1-click CLI command + live sync status
│       └── components/
│           ├── Timeline.tsx     # Event stream with type badges & event_id anchors
│           ├── FactsPanel.tsx   # Deterministic metrics (tests run/passed, diff size, alerts)
│           ├── QuestionCard.tsx # Suggested question + evidence chips + asked/dismissed/note
│           └── Scorecard.tsx    # Rubric table with inline score overrides & final decision
└── tests/
    ├── test_facts.py            # Unit tests for deterministic facts engine
    └── test_api.py              # End-to-end API & LangGraph validation tests
```

---

## 5. Candidate Capture: `interview-bridge` CLI (`bridge/interview_bridge.py`)

Eliminates manual uploads while supporting **any coding harness**:
1. **CLI Agent Mode (Default):**
   * Command: `./interview.sh <session_id> gemini` (or `claude`, `codex`, `bash`).
   * Spawns the agent inside a Python pseudo-terminal (`pty`). The candidate interacts with their agent completely normally.
   * Buffers stdin/stdout in memory and strips ANSI escape codes.
2. **GUI IDE Mode (`--watch`):**
   * Command: `./interview.sh <session_id> --watch` (for Cursor, Antigravity, VS Code).
   * Polls `git diff` every 3 seconds and optionally tails local agent log directories (`~/.gemini/`, `~/.claude/projects/`).
3. **Automatic Checkpoint Triggers:**
   * Fires an async `POST /api/sessions/{id}/checkpoints` whenever:
     * `git diff` hash changes (file edited/accepted), OR
     * A test command completes (`pytest`, `npm test`, `go test`), OR
     * Terminal output goes idle for ~6 seconds after an agent turn.
4. **Demo Safety (`--replay`):**
   * Streams the 3 seeded checkpoints with a 2-second delay so the live demo is 100% immune to venue Wi-Fi or external agent hiccups.

---

## 6. LangGraph Workflows (`backend/graphs/`)

### Graph 1: Checkpoint Pipeline (`checkpoint_graph.py`)
```text
[parse_events] -> [compute_facts] -> [generate_questions (Gemini 4 Neon)] -> [validate_citations]
                                                 ^                                    |
                                                 |____ (invalid & retries < 1) _______|
                                                                                      v
                                                                             [persist_or_error]
```
* **`parse_events` (Deterministic + Fallback):** Parses structured JSONL/text + `git diff` into common events (`prompt`, `agent_action`, `file_change`, `command`, `test_run`) with sequential IDs (`evt_001`, `evt_002`). If raw unstructured text arrives from an unknown harness, uses a fast `Gemini 4 Neon` extraction call to segment it into the 5 event types.
* **`compute_facts` (100% Python, No LLM):** Calculates `lines_changed`, `files_touched`, `tests_run`, `tests_passed`, and `accepted_without_test` (`lines_changed > 0 and not tests_run`).
* **`generate_questions` (`Gemini 4 Neon`):** Receives task, rubric, **only new events since last checkpoint**, computed facts, and previously asked/dismissed questions. Returns 1–3 structured JSON questions probing candidate judgement.
* **`validate_citations`:** Verifies Pydantic schema and confirms every question cites at least one existing `event_id` in SQLite. Drops ungrounded items; if 0 valid questions remain or JSON fails, routes back to `generate_questions` **once** with an error-correction hint, then surfaces a clean error.

### Graph 2: Scorecard Pipeline (`scorecard_graph.py`)
```text
[load_full_session] -> [draft_scorecard (Gemini 4 Carbon)] -> [validate_citations] -> [persist_or_error]
                                    ^                                  |
                                    |___ (invalid & retries < 1) ______|
```
* **`draft_scorecard` (`Gemini 4 Carbon`):** Ingests task, rubric (1–4 scale across 5 dimensions), full event log, all computed facts, and interviewer notes/question statuses. Outputs structured `scores[]`, `summary`, `strengths[]`, and `concerns[]`. Never recommends hire/no-hire.

---

## 7. Database Schema (SQLite)

Initialize all 6 tables on FastAPI startup:
* `sessions`: `id`, `task_title`, `task_description`, `repo_url`, `rubric_json`, `status` (`active`|`ended`), `created_at`
* `checkpoints`: `id`, `session_id`, `raw_transcript`, `raw_diff`, `created_at`
* `events`: `id` (`evt_001`), `session_id`, `checkpoint_id`, `seq`, `type`, `summary`, `payload_json`
* `facts`: `checkpoint_id`, `session_id`, `tests_run`, `tests_passed`, `lines_changed`, `files_touched`, `accepted_without_test`
* `questions`: `id`, `session_id`, `checkpoint_id`, `text`, `reason`, `event_ids_json`, `dimension`, `priority`, `status` (`open`|`asked`|`dismissed`), `note`
* `scorecards`: `session_id`, `draft_json`, `final_json`, `decision`, `updated_at`

---

## 8. API Contract

| Method | Endpoint | Behavior |
| :--- | :--- | :--- |
| `POST` | `/api/sessions` | Create session (`task_title`, `task_description`, `repo_url`, `rubric`). Returns `session_id`. |
| `POST` | `/api/sessions/{id}/checkpoints` | Ingest `{ raw_transcript, raw_diff }` from `interview-bridge`. Runs **Checkpoint LangGraph**. Returns `200` with events, facts, and questions. |
| `GET` | `/api/sessions/{id}` | Returns session metadata, timeline, facts, questions, and `last_checkpoint_at`. **Polled by Interviewer & Candidate React UIs every 3–4s.** |
| `PATCH` | `/api/questions/{id}` | Update `status` (`asked` \| `dismissed` \| `open`) and/or `note`. |
| `POST` | `/api/sessions/{id}/end` | Mark session `ended` and run **Scorecard LangGraph**. Returns draft scorecard. |
| `GET` | `/api/sessions/{id}/scorecard` | Return draft scorecard, interviewer overrides (`final_json`), and `decision`. |
| `PATCH` | `/api/sessions/{id}/scorecard` | Persist interviewer score overrides (`final_json`) and `decision`. |

---

## 9. Antigravity Phased Execution Plan

Execute strictly in order:
1. **Phase 1 — Backend Scaffold & Standards:** Set up `backend/` with `config.py` (`pydantic-settings`), `db.py`, `schemas.py` (Pydantic v2 + `StrEnum`), `prompts.py`, and `requirements.txt`. Verify SQLite initialization.
2. **Phase 2 — Parser & Deterministic Facts:** Implement `parser.py` and `facts.py`. Pass `tests/test_facts.py`.
3. **Phase 3 — LangGraph + Gemini 4 Integration:** Implement `checkpoint_graph.py` (`Gemini 4 Neon`) and `scorecard_graph.py` (`Gemini 4 Carbon`) with `event_id` validation and 1x retry.
4. **Phase 4 — FastAPI Routes & Startup Seed:** Wire all 7 `/api/*` endpoints in `main.py` and add `seed.py` (`demo-session-1` with 3 checkpoints). Pass `tests/test_api.py`.
5. **Phase 5 — React Frontend (TypeScript Strict):** Scaffold Vite + React + TypeScript + Tailwind in `frontend/`. Build `Home` (with problem statement presets), `Interviewer` (live polling dashboard + scorecard override), and `Candidate` (task brief + 1-click bridge command + live sync badge). Configure FastAPI to serve `frontend/dist`.
6. **Phase 6 — `interview-bridge` CLI & Cloud Run Deploy:** Build `bridge/interview_bridge.py` (PTY + `--watch` + `--replay`), create multi-stage `Dockerfile`, deploy to Cloud Run, and verify all 9 Acceptance Criteria.
7. **Phase 7 — Stretch Goals (Only After 100% Green on Cloud Run):**
   * Clickable `event_id` chips in React that scroll/highlight the exact event in `Timeline.tsx`.
   * `Gemini Transcribe 1` mic toggle on `Interviewer.tsx` to capture the candidate's spoken answer to a follow-up question and attach it as an interviewer note.

---

## 10. Acceptance Criteria (Cloud Run Verification)

- [ ] `POST /api/sessions/{id}/checkpoints` returns `200` and persists normalized events and Python-computed facts.
- [ ] Each checkpoint yields 1–3 questions, each citing at least one valid `event_id`.
- [ ] Facts (`tests_run`, `tests_passed`, `lines_changed`, `files_touched`, `accepted_without_test`) are computed in Python and match seeded data.
- [ ] Interviewer React page updates automatically without manual reload.
- [ ] Marking a question `asked` or `dismissed` persists and prevents it from being suggested again.
- [ ] `POST /api/sessions/{id}/end` returns a schema-valid scorecard where every score cites valid `event_ids`.
- [ ] Interviewer score overrides and final decision persist across refreshes.
- [ ] Invalid Gemini output triggers 1 retry in LangGraph, then displays a clean error toast (never a blank page).
- [ ] Single Cloud Run container serves both React UI and FastAPI API with `demo-session-1` seeded on startup.