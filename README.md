# SignalLoop — Agent-Assisted Coding Interview Platform

Evidence-linked live interview cockpit and post-session rubric scorecard powered by **FastAPI**, **LangGraph**, **Gemini 4 Neon & Carbon**, **React + TypeScript + Tailwind**, and a zero-dependency local **`interview-bridge` CLI**.

## Architecture
- **Backend (`backend/`):** FastAPI REST API + SQLite (6 tables, auto-seeded `demo-session-1` on startup) + two LangGraph pipelines (`checkpoint_graph.py` with Gemini 4 Neon, `scorecard_graph.py` with Gemini 4 Carbon) with strict Pydantic v2 validation, SQLite `event_id` referential integrity checks, and 1× retry on schema/citation failure.
- **Deterministic Facts (`backend/facts.py`):** 100% pure Python engine calculating `tests_run`, `tests_passed`, `lines_changed`, `files_touched`, and `accepted_without_test`.
- **Frontend (`frontend/`):** Multica.ai-inspired React 18 + TypeScript (strict) + Vite + Tailwind workspace featuring Light/Dark/System theme toggle, Home preset launcher, Live Interviewer Cockpit (3.5s auto-polling, clickable `event_id` citation chips), Post-Session Scorecard with human overrides, and minimal Candidate onboarding brief.
- **Local Capture (`bridge/interview_bridge.py`):** Standalone Python stdlib CLI supporting CLI agent PTY wrapping, `--watch` mode for GUI IDEs, and `--replay` mode for demo reliability.
- **Starter Task (`starter-task/`):** Sample FastAPI coding task repo (`app.py`, `test_app.py`, `interview.sh`).

## Local Setup

### 1. Backend
```bash
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt   # Windows (or source .venv/bin/activate)
copy .env.example .env                         # Optional: set GEMINI_API_KEY
.venv\Scripts\uvicorn backend.main:app --reload --port 8080
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev      # Dev server on http://localhost:5173 (proxies /api -> 8080)
npm run build    # Production bundle served directly by FastAPI on :8080
```

### 3. Run Tests & Lint
```bash
.venv\Scripts\python -m pytest -v
.venv\Scripts\ruff check backend tests bridge
```

### 4. Candidate Bridge CLI
```bash
# CLI Agent Mode (POSIX PTY / Windows subprocess)
./bridge/interview.sh <session_id> gemini

# GUI IDE Mode (polls git diff every 3s)
./bridge/interview.sh <session_id> --watch

# Demo Replay Mode (streams 3 seeded FastAPI checkpoints)
python bridge/interview_bridge.py <session_id> --replay --server http://127.0.0.1:8080
```

## Cloud Run Deployment (Future)
```bash
gcloud run deploy interview-platform --source . --region asia-south1 --allow-unauthenticated --set-env-vars GEMINI_API_KEY=your_key
```
