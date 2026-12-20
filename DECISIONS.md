# Oculus — Architecture & Engineering Decisions (`DECISIONS.md`)

Key technical decisions, trade-offs, and monthly cost estimates for running **Oculus** locally and on **Google Cloud Run** under a **\$5/month hard cap**.

---

## System Architecture

```mermaid
flowchart LR
    C["Candidate Terminal / IDE<br/>(agy, Claude, Cursor, VS Code)"] -->|"interview_bridge.py<br/>git diff + terminal events"| CR
    I["Interviewer Browser<br/>(React + TS + Tailwind SPA)"] -->|"REST API + 3.5s polling"| CR

    subgraph GCP["Google Cloud (asia-south1 / us-central1)"]
        CR["Cloud Run Service<br/>FastAPI + LangGraph + Static SPA<br/>(min-instances=0, non-root)"]
        SM["Secret Manager<br/>GEMINI_API_KEY, DATABASE_URL"]
        CL["Cloud Logging & Alerts"]
        CR -.->|"runtime secrets"| SM
        CR --> CL
    end

    CR -->|"psycopg_pool (-pooler)<br/>prepare_threshold=None"| NEON[("Neon Postgres<br/>Serverless Free Tier")]
    CR -->|"google-genai Interactions API<br/>(untrusted XML delimiters)"| GEM["Gemini 4 Neon & Carbon"]
```

---

## Key Decisions & Trade-Offs

### 1. Single Cloud Run Container (FastAPI + Built React SPA)
- **Decision:** Serve the compiled Vite/React SPA directly from FastAPI inside one multi-stage Docker container (`Dockerfile`, non-root `appuser`, `min-instances=0`).
- **Trade-off:** Eliminates CORS complexity, separate hosting pipelines, and Firebase Hosting config for a small team. If static traffic ever grew dramatically, frontend assets could be split onto Firebase Hosting or Cloud CDN later with zero backend changes.

### 2. Persistence: Neon Postgres (with Automatic SQLite Fallback)
- **Decision:** Use **Neon Postgres** (`DATABASE_URL` pooled `-pooler` for runtime queries, `DATABASE_URL_UNPOOLED` for startup DDL) via `psycopg[binary,pool]` (`min_size=0`, `prepare_threshold=None`, `check_connection`), falling back automatically to SQLite when `DATABASE_URL` is unset.
- **Why not SQLite on Cloud Run?** Cloud Run `/tmp` is ephemeral RAM storage — scaling to zero wipes sessions and `>1` instance splits state.
- **Why Neon Postgres instead of Cloud SQL?** Cloud SQL incurs always-on per-hour charges (~$10+/mo), exceeding the \$5/mo hard cap. Neon Postgres Free Tier scales to zero automatically, supports standard relational SQL + foreign keys, and keeps Cloud Run completely stateless.
- **Why keep SQLite fallback?** Keeps `pytest` unit/API suites fast (<2s), offline, and 100% isolated from production data.

### 3. Model Inference: Tiered Gemini 4 Neon & Carbon via `google-genai`
- **Decision:** Keep the existing `google-genai` Interactions API (`GEMINI_API_KEY` stored in **GCP Secret Manager**), pairing **Gemini 4 Neon** (fast, low-cost live checkpoint follow-ups) with **Gemini 4 Carbon** (post-session rubric scorecard synthesis).
- **Trade-off vs. Vertex AI:** Staying on the Gemini Developer API avoids regional model-availability risk for Gemini 4 Interactions API and keeps GCP inference cost at \$0 on the DevStar quota. Because `backend/llm.py` already uses the unified `google-genai` SDK, switching to Vertex AI IAM auth later is a 1-line client configuration change (`vertexai=True`).

### 4. Deterministic Python Facts Engine + Human-Only Hiring Decisions
- **Decision:** Compute `tests_run`, `tests_passed`, `lines_changed`, `files_touched`, and `accepted_without_test` strictly in pure Python (`backend/facts.py`). Enforce strict Pydantic v2 schemas + SQLite/Postgres `event_id` citation verification + 1× LangGraph retry on hallucinated citations. Never allow Gemini to issue a hire/no-hire verdict.
- **Trade-off:** Adds 1 extra validation node in LangGraph (~1ms), dramatically increasing trust and auditability for hiring panels.

### 5. Untrusted Input Isolation (Prompt-Injection Hardening)
- **Decision:** Wrap all candidate prompts, terminal logs, and `git diff` summaries in `<untrusted_candidate_activity>` delimiters (`PROMPT_VERSION = "v1.1"`) and verify resistance via a 15-case live eval suite (`evals/run_evals.py`) including prompt-injection and XML-breakout attacks.

### 6. Real Starter Challenge Repositories (4 Public Repos)
- **Decision:** Host 4 self-contained public starter repositories (`oculus-task-fastapi-validation`, `oculus-task-rate-limiter`, `oculus-task-react-search`, `oculus-task-cursor-pagination`) on GitHub with baseline passing tests, subtle realistic traps, bundled `interview_bridge.py`, and cross-platform launchers (`interview.sh` + `interview.cmd`).
- **Trade-off:** Candidates get a realistic 1-command `git clone` experience without seeing other interview tasks or cloning Oculus itself.

---

## Monthly Cost Estimate (Hard Cap: \$5.00/mo)

| Service | Tier / Configuration | Estimated Monthly Cost |
| :--- | :--- | :--- |
| **Cloud Run** | `min-instances=0`, `max-instances=2`, 512MiB RAM, 1 vCPU (2M reqs + 360k vCPU-sec free/mo) | **\$0.00** |
| **Artifact Registry** | Single ~250MB image (0.5 GB free/mo) | **\$0.00** |
| **Secret Manager** | 2–3 active secret versions (`GEMINI_API_KEY`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`) (6 versions free/mo) | **\$0.00** |
| **Cloud Logging** | Default ingestion (50 GiB free/mo) | **\$0.00** |
| **Neon Postgres** | Free Tier (0.5 GiB storage, 190 compute hrs/mo, scales to zero) | **\$0.00** |
| **Gemini 4 Neon & Carbon** | DevStar Gemini API quota | **\$0.00** |
| **Total Estimated Monthly Cost** | Budget alerts set at 50% (\$2.50), 90% (\$4.50), 100% (\$5.00) | **~\$0.00 / mo** |
