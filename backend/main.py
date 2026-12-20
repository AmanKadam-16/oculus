"""FastAPI entrypoint serving REST API endpoints and the built React SPA."""

from __future__ import annotations

import logging
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend import db
from backend.config import configure_logging, get_settings
from backend.facts import aggregate_session_facts
from backend.graphs.checkpoint_graph import run_checkpoint_pipeline
from backend.graphs.scorecard_graph import run_scorecard_pipeline
from backend.schemas import (
    CheckpointCreateRequest,
    CheckpointResponse,
    QuestionRecord,
    QuestionUpdateRequest,
    ScorecardResponse,
    ScorecardUpdateRequest,
    SessionCreateRequest,
    SessionDetailResponse,
    SessionMetadata,
    SessionStatus,
    SessionSummary,
)
from backend.seed import seed_demo_session

logger = logging.getLogger(__name__)
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    configure_logging(settings.log_level)
    db.init_db(settings.effective_ddl_target)
    seed_demo_session(settings.effective_db_target)
    logger.info(
        "Started Oculus — Agent-Assisted Coding Interview Platform neon=%s carbon=%s db=%s",
        settings.neon_model,
        settings.carbon_model,
        db.mask_db_target(settings.effective_db_target),
    )
    try:
        yield
    finally:
        db.close_pools()


app = FastAPI(
    title="Oculus — Agent-Assisted Coding Interview Platform",
    version="1.0.0",
    lifespan=lifespan,
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check() -> dict[str, object]:
    cfg = get_settings()
    return {
        "status": "ok",
        "neon_model": cfg.neon_model,
        "carbon_model": cfg.carbon_model,
        "gemini_configured": bool(cfg.gemini_api_key),
        "db_backend": "postgres" if db.is_postgres(cfg.effective_db_target) else "sqlite",
    }


@app.get("/api/sessions", response_model=list[SessionSummary])
def list_sessions_endpoint() -> list[SessionSummary]:
    return db.list_sessions(get_settings().effective_db_target)


@app.post("/api/sessions", response_model=SessionMetadata, status_code=201)
def create_session_endpoint(payload: SessionCreateRequest) -> SessionMetadata:
    session_id = f"sess-{uuid.uuid4().hex[:8]}"
    created = db.create_session(
        get_settings().effective_db_target,
        session_id=session_id,
        task_title=payload.task_title,
        task_description=payload.task_description,
        repo_url=payload.repo_url,
        rubric=payload.rubric,
    )
    logger.info("Created session session_id=%s title=%s", session_id, created.task_title)
    return created


@app.get("/api/sessions/{session_id}", response_model=SessionDetailResponse)
def get_session_endpoint(session_id: str) -> SessionDetailResponse:
    db_path = get_settings().effective_db_target
    session = db.get_session(db_path, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found")
    checkpoints = db.list_checkpoints(db_path, session_id)
    events = db.list_events(db_path, session_id)
    facts = db.list_facts(db_path, session_id)
    questions = db.list_questions(db_path, session_id)
    scorecard = db.get_scorecard(db_path, session_id)
    last_ckpt_at = checkpoints[-1].created_at if checkpoints else None
    return SessionDetailResponse(
        session=session,
        checkpoints=checkpoints,
        events=events,
        facts=facts,
        aggregate_facts=aggregate_session_facts(facts),
        questions=questions,
        last_checkpoint_at=last_ckpt_at,
        scorecard=scorecard,
    )


@app.post("/api/sessions/{session_id}/checkpoints", response_model=CheckpointResponse)
def ingest_checkpoint_endpoint(
    session_id: str,
    payload: CheckpointCreateRequest,
) -> CheckpointResponse:
    db_path = get_settings().effective_db_target
    session = db.get_session(db_path, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found")
    if session.status == SessionStatus.ENDED:
        raise HTTPException(
            status_code=409,
            detail=f"Session '{session_id}' has already ended and cannot accept checkpoints.",
        )
    return run_checkpoint_pipeline(
        db_path=db_path,
        session_id=session_id,
        raw_transcript=payload.raw_transcript,
        raw_diff=payload.raw_diff,
    )


@app.patch("/api/questions/{question_id}", response_model=QuestionRecord)
def update_question_endpoint(
    question_id: str,
    payload: QuestionUpdateRequest,
) -> QuestionRecord:
    updated = db.update_question(
        get_settings().effective_db_target,
        question_id,
        status=payload.status,
        note=payload.note,
    )
    if updated is None:
        raise HTTPException(status_code=404, detail=f"Question '{question_id}' not found")
    return updated


@app.post("/api/sessions/{session_id}/end", response_model=ScorecardResponse)
def end_session_endpoint(session_id: str) -> ScorecardResponse:
    db_path = get_settings().effective_db_target
    session = db.get_session(db_path, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found")
    db.update_session_status(db_path, session_id, SessionStatus.ENDED)
    logger.info("Ended session session_id=%s; invoking Scorecard LangGraph", session_id)
    return run_scorecard_pipeline(db_path=db_path, session_id=session_id)


@app.get("/api/sessions/{session_id}/scorecard", response_model=ScorecardResponse)
def get_scorecard_endpoint(session_id: str) -> ScorecardResponse:
    db_path = get_settings().effective_db_target
    if db.get_session(db_path, session_id) is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found")
    scorecard = db.get_scorecard(db_path, session_id)
    if scorecard is None:
        return ScorecardResponse(session_id=session_id)
    return scorecard


@app.patch("/api/sessions/{session_id}/scorecard", response_model=ScorecardResponse)
def update_scorecard_endpoint(
    session_id: str,
    payload: ScorecardUpdateRequest,
) -> ScorecardResponse:
    db_path = get_settings().effective_db_target
    if db.get_session(db_path, session_id) is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found")
    valid_event_ids = db.get_valid_event_ids(db_path, session_id)
    if valid_event_ids:
        for item in payload.final.scores:
            bad = [eid for eid in item.event_ids if eid not in valid_event_ids]
            if bad:
                raise HTTPException(
                    status_code=422,
                    detail=f"Unknown event_ids in override for '{item.dimension}': {bad}",
                )
    return db.upsert_scorecard_final(
        db_path,
        session_id,
        final=payload.final,
        decision=payload.decision,
    )


# ---------------------------------------------------------------------------
# Static React SPA serving (production Cloud Run container)
# ---------------------------------------------------------------------------

if (FRONTEND_DIST / "assets").is_dir():
    app.mount(
        "/assets",
        StaticFiles(directory=str(FRONTEND_DIST / "assets")),
        name="assets",
    )


@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found")
    if FRONTEND_DIST.is_dir():
        candidate = (FRONTEND_DIST / full_path).resolve()
        if (
            full_path
            and candidate.is_file()
            and str(candidate).startswith(str(FRONTEND_DIST.resolve()))
        ):
            return FileResponse(str(candidate))
        index_file = FRONTEND_DIST / "index.html"
        if index_file.is_file():
            return FileResponse(str(index_file))
    return {
        "message": "Frontend bundle not built yet. Run `npm.cmd run build` inside frontend/.",
        "api_docs": "/docs",
    }
