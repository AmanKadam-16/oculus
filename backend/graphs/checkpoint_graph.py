"""LangGraph Checkpoint Pipeline: parse -> facts -> neon -> validate -> (retry) -> persist."""

from __future__ import annotations

import logging
import re
import uuid
from typing import Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from pydantic import ValidationError

from backend import db, llm
from backend.facts import compute_checkpoint_facts
from backend.parser import parse_checkpoint_events
from backend.schemas import (
    CheckpointResponse,
    EventRecord,
    FactsRecord,
    GeneratedQuestion,
    QuestionBatchOutput,
    QuestionRecord,
    QuestionStatus,
)

logger = logging.getLogger(__name__)


class CheckpointGraphState(TypedDict):
    db_path: str
    session_id: str
    ckpt_id: str
    raw_transcript: str
    raw_diff: str
    events: list[EventRecord]
    facts: FactsRecord | None
    raw_questions: list[GeneratedQuestion]
    valid_questions: list[QuestionRecord]
    retries: int
    retry_hint: str | None
    llm_error: str | None
    needs_retry: bool


def _normalize_text(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def _parse_events_node(state: CheckpointGraphState) -> dict[str, object]:
    db_path = state["db_path"]
    session_id = state["session_id"]
    checkpoint_id = state["ckpt_id"]

    start_seq = db.get_next_event_seq(db_path, session_id)
    events = parse_checkpoint_events(
        session_id=session_id,
        checkpoint_id=checkpoint_id,
        raw_transcript=state["raw_transcript"],
        raw_diff=state["raw_diff"],
        start_seq=start_seq,
        fallback_segmenter=llm.segment_transcript_fn,
    )

    # Persist checkpoint and normalized events immediately so SQLite holds
    # referential anchors even if the LLM call fails later.
    db.insert_checkpoint(
        db_path,
        checkpoint_id=checkpoint_id,
        session_id=session_id,
        raw_transcript=state["raw_transcript"],
        raw_diff=state["raw_diff"],
    )
    db.insert_events(db_path, events)

    logger.info(
        "Parsed checkpoint events session_id=%s checkpoint_id=%s count=%d",
        session_id,
        checkpoint_id,
        len(events),
    )
    return {"events": events}


def _compute_facts_node(state: CheckpointGraphState) -> dict[str, object]:
    facts = compute_checkpoint_facts(
        checkpoint_id=state["ckpt_id"],
        session_id=state["session_id"],
        raw_diff=state["raw_diff"],
        raw_transcript=state["raw_transcript"],
        events=state["events"],
    )
    db.insert_facts(state["db_path"], facts)
    logger.info(
        "Computed facts session_id=%s checkpoint_id=%s lines=%d files=%d tests=%d/%d no_test=%s",
        state["session_id"],
        state["ckpt_id"],
        facts.lines_changed,
        facts.files_touched,
        facts.tests_passed,
        facts.tests_run,
        facts.accepted_without_test,
    )
    return {"facts": facts}


def _generate_questions_node(state: CheckpointGraphState) -> dict[str, object]:
    db_path = state["db_path"]
    session_id = state["session_id"]
    session = db.get_session(db_path, session_id)
    if session is None:
        return {
            "raw_questions": [],
            "llm_error": f"Session {session_id} not found",
        }
    facts = state["facts"]
    if facts is None:
        return {"raw_questions": [], "llm_error": "Facts not computed"}

    previous_questions = db.list_questions(db_path, session_id)
    try:
        output = llm.generate_neon_questions_fn(
            session=session,
            new_events=state["events"],
            facts=facts,
            previous_questions=previous_questions,
            retry_hint=state.get("retry_hint"),
        )
        if not isinstance(output, QuestionBatchOutput):
            output = QuestionBatchOutput.model_validate(output)
        return {
            "raw_questions": list(output.questions),
            "llm_error": None,
        }
    except llm.LLMConfigError as exc:
        logger.warning(
            "Skipping question generation (config) session_id=%s checkpoint_id=%s err=%s",
            session_id,
            state["ckpt_id"],
            exc,
        )
        # Do not retry missing API key configuration errors.
        return {
            "raw_questions": [],
            "llm_error": str(exc),
            "retries": 1,
        }
    except (llm.LLMGenerationError, ValidationError, ValueError) as exc:
        logger.warning(
            "Question generation failed session_id=%s checkpoint_id=%s retries=%d err=%s",
            session_id,
            state["ckpt_id"],
            state["retries"],
            exc,
        )
        return {
            "raw_questions": [],
            "llm_error": str(exc),
        }


def _validate_citations_node(state: CheckpointGraphState) -> dict[str, object]:
    db_path = state["db_path"]
    session_id = state["session_id"]
    checkpoint_id = state["ckpt_id"]
    retries = state["retries"]

    valid_event_ids = db.get_valid_event_ids(db_path, session_id)
    previous_questions = db.list_questions(db_path, session_id)
    blocked_texts = {
        _normalize_text(q.text)
        for q in previous_questions
        if q.status in (QuestionStatus.ASKED, QuestionStatus.DISMISSED)
    }
    session = db.get_session(db_path, session_id)
    valid_dimensions = {d.key for d in session.rubric} if session else set()
    default_dim = session.rubric[0].key if session and session.rubric else "code_quality"

    raw_questions = state.get("raw_questions", [])
    accepted: list[QuestionRecord] = []
    reasons_failed: list[str] = []

    for candidate in raw_questions:
        cleaned_ids = [eid for eid in candidate.event_ids if eid in valid_event_ids]
        # Deduplicate while preserving order
        cleaned_ids = list(dict.fromkeys(cleaned_ids))
        if not cleaned_ids:
            reasons_failed.append(
                f"Question '{candidate.text[:40]}' cited no valid event_ids from {sorted(valid_event_ids)[:10]}"
            )
            continue
        if _normalize_text(candidate.text) in blocked_texts:
            reasons_failed.append(
                f"Question '{candidate.text[:40]}' duplicates an asked/dismissed question"
            )
            continue
        dimension = candidate.dimension if candidate.dimension in valid_dimensions else default_dim
        accepted.append(
            QuestionRecord(
                id=f"q_{uuid.uuid4().hex[:10]}",
                session_id=session_id,
                checkpoint_id=checkpoint_id,
                text=candidate.text.strip(),
                reason=candidate.reason.strip(),
                event_ids=cleaned_ids,
                dimension=dimension,
                priority=candidate.priority,
                status=QuestionStatus.OPEN,
                note="",
            )
        )
        if len(accepted) >= 3:
            break

    # If the LLM error was a non-retryable config error, do not retry.
    if state.get("llm_error") and retries >= 1:
        return {
            "valid_questions": [],
            "needs_retry": False,
        }

    if accepted:
        return {
            "valid_questions": accepted,
            "llm_error": None,
            "needs_retry": False,
        }

    error_summary = (
        state.get("llm_error")
        or "; ".join(reasons_failed)
        or "No schema-valid questions referencing existing event_ids were produced."
    )
    if retries < 1 and valid_event_ids:
        logger.info(
            "Retrying checkpoint question generation session_id=%s checkpoint_id=%s reason=%s",
            session_id,
            checkpoint_id,
            error_summary,
        )
        hint = (
            f"{error_summary}. Valid event_ids in SQLite are: {sorted(valid_event_ids)}. "
            "Return 1 to 3 distinct JSON questions each citing at least one valid event_id."
        )
        return {
            "valid_questions": [],
            "retries": retries + 1,
            "retry_hint": hint,
            "llm_error": error_summary,
            "needs_retry": True,
        }

    return {
        "valid_questions": [],
        "llm_error": error_summary,
        "needs_retry": False,
    }


def _route_after_validate(
    state: CheckpointGraphState,
) -> Literal["generate_questions", "persist_or_error"]:
    if state.get("needs_retry"):
        return "generate_questions"
    return "persist_or_error"


def _persist_or_error_node(state: CheckpointGraphState) -> dict[str, object]:
    valid_questions = state.get("valid_questions", [])
    if valid_questions:
        db.insert_questions(state["db_path"], valid_questions)
        logger.info(
            "Persisted %d validated questions session_id=%s checkpoint_id=%s",
            len(valid_questions),
            state["session_id"],
            state["ckpt_id"],
        )
    elif state.get("llm_error"):
        logger.warning(
            "Checkpoint completed without questions session_id=%s checkpoint_id=%s err=%s",
            state["session_id"],
            state["ckpt_id"],
            state["llm_error"],
        )
    return {}


def build_checkpoint_graph():
    """Compile and return the Checkpoint LangGraph workflow."""
    graph = StateGraph(CheckpointGraphState)
    graph.add_node("parse_events", _parse_events_node)
    graph.add_node("compute_facts", _compute_facts_node)
    graph.add_node("generate_questions", _generate_questions_node)
    graph.add_node("validate_citations", _validate_citations_node)
    graph.add_node("persist_or_error", _persist_or_error_node)

    graph.add_edge(START, "parse_events")
    graph.add_edge("parse_events", "compute_facts")
    graph.add_edge("compute_facts", "generate_questions")
    graph.add_edge("generate_questions", "validate_citations")
    graph.add_conditional_edges(
        "validate_citations",
        _route_after_validate,
        {
            "generate_questions": "generate_questions",
            "persist_or_error": "persist_or_error",
        },
    )
    graph.add_edge("persist_or_error", END)
    return graph.compile()


checkpoint_pipeline = build_checkpoint_graph()


def run_checkpoint_pipeline(
    *,
    db_path: str,
    session_id: str,
    raw_transcript: str,
    raw_diff: str,
) -> CheckpointResponse:
    """Execute the Checkpoint LangGraph end-to-end and return a typed API response."""
    checkpoint_id = f"ckpt_{uuid.uuid4().hex[:10]}"
    initial_state: CheckpointGraphState = {
        "db_path": db_path,
        "session_id": session_id,
        "ckpt_id": checkpoint_id,
        "raw_transcript": raw_transcript,
        "raw_diff": raw_diff,
        "events": [],
        "facts": None,
        "raw_questions": [],
        "valid_questions": [],
        "retries": 0,
        "retry_hint": None,
        "llm_error": None,
        "needs_retry": False,
    }
    final_state = checkpoint_pipeline.invoke(initial_state)
    facts = final_state["facts"]
    assert facts is not None
    return CheckpointResponse(
        checkpoint_id=checkpoint_id,
        events=final_state["events"],
        facts=facts,
        questions=final_state["valid_questions"],
        llm_error=final_state["llm_error"],
        retries=final_state["retries"],
    )
