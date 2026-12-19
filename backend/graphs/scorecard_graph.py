"""LangGraph Scorecard Pipeline: load_full_session -> carbon -> validate -> (retry) -> persist."""

from __future__ import annotations

import logging
import re
from typing import Any, Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from pydantic import ValidationError

from backend import db, llm
from backend.schemas import (
    EventRecord,
    FactsRecord,
    QuestionRecord,
    RubricScoreItem,
    ScorecardDraft,
    ScorecardResponse,
    SessionMetadata,
)

logger = logging.getLogger(__name__)

_VERDICT_RE = re.compile(
    r"\b(?:strong\s+hire|no[\s-]+hire|recommend\s+(?:hiring|rejecting)|verdict\s*:\s*(?:hire|reject))\b",
    re.IGNORECASE,
)


class ScorecardGraphState(TypedDict):
    db_path: str
    session_id: str
    session: SessionMetadata | None
    events: list[EventRecord]
    facts_list: list[FactsRecord]
    questions: list[QuestionRecord]
    raw_draft: ScorecardDraft | None
    valid_draft: ScorecardDraft | None
    retries: int
    retry_hint: str | None
    llm_error: str | None
    needs_retry: bool
    persisted_scorecard: ScorecardResponse | None


def _load_full_session_node(state: ScorecardGraphState) -> dict[str, Any]:
    db_path = state["db_path"]
    session_id = state["session_id"]
    session = db.get_session(db_path, session_id)
    events = db.list_events(db_path, session_id)
    facts_list = db.list_facts(db_path, session_id)
    questions = db.list_questions(db_path, session_id)
    logger.info(
        "Loaded session for scorecard session_id=%s events=%d facts=%d questions=%d",
        session_id,
        len(events),
        len(facts_list),
        len(questions),
    )
    return {
        "session": session,
        "events": events,
        "facts_list": facts_list,
        "questions": questions,
    }


def _draft_scorecard_node(state: ScorecardGraphState) -> dict[str, Any]:
    session = state["session"]
    if session is None:
        return {
            "raw_draft": None,
            "llm_error": f"Session {state['session_id']} not found",
            "retries": 1,
        }
    try:
        draft = llm.generate_carbon_scorecard_fn(
            session=session,
            events=state["events"],
            facts_list=state["facts_list"],
            questions=state["questions"],
            retry_hint=state.get("retry_hint"),
        )
        if not isinstance(draft, ScorecardDraft):
            draft = ScorecardDraft.model_validate(draft)
        return {"raw_draft": draft, "llm_error": None}
    except llm.LLMConfigError as exc:
        logger.warning(
            "Skipping scorecard generation (config) session_id=%s err=%s",
            state["session_id"],
            exc,
        )
        return {
            "raw_draft": None,
            "llm_error": str(exc),
            "retries": 1,
        }
    except (llm.LLMGenerationError, ValidationError, ValueError) as exc:
        logger.warning(
            "Scorecard generation failed session_id=%s retries=%d err=%s",
            state["session_id"],
            state["retries"],
            exc,
        )
        return {"raw_draft": None, "llm_error": str(exc)}


def _validate_citations_node(state: ScorecardGraphState) -> dict[str, Any]:
    db_path = state["db_path"]
    session_id = state["session_id"]
    session = state["session"]
    retries = state["retries"]
    raw_draft = state.get("raw_draft")

    if raw_draft is None or session is None:
        err = state.get("llm_error") or "No scorecard draft produced."
        if retries < 1 and session is not None:
            return {
                "valid_draft": None,
                "retries": retries + 1,
                "retry_hint": f"Previous output was invalid ({err}). Return strict JSON matching ScorecardDraft.",
                "llm_error": err,
                "needs_retry": True,
            }
        return {"valid_draft": None, "llm_error": err, "needs_retry": False}

    valid_event_ids = db.get_valid_event_ids(db_path, session_id)
    expected_dims = [dim.key for dim in session.rubric]
    errors: list[str] = []
    cleaned_scores: list[RubricScoreItem] = []
    seen_dims: set[str] = set()

    for item in raw_draft.scores:
        if item.dimension not in expected_dims:
            errors.append(f"Unknown rubric dimension '{item.dimension}'")
            continue
        if item.dimension in seen_dims:
            continue
        valid_cites = list(dict.fromkeys(eid for eid in item.event_ids if eid in valid_event_ids))
        if not valid_cites:
            errors.append(
                f"Dimension '{item.dimension}' cited no valid event_ids from {sorted(valid_event_ids)[:12]}"
            )
            continue
        if not (1 <= item.score <= 4):
            errors.append(f"Dimension '{item.dimension}' score {item.score} out of 1..4 range")
            continue
        seen_dims.add(item.dimension)
        cleaned_scores.append(
            RubricScoreItem(
                dimension=item.dimension,
                score=item.score,
                rationale=item.rationale.strip(),
                event_ids=valid_cites,
            )
        )

    missing_dims = [dim for dim in expected_dims if dim not in seen_dims]
    if missing_dims:
        errors.append(f"Missing rubric dimensions: {', '.join(missing_dims)}")

    all_text = " ".join(
        [raw_draft.summary, *raw_draft.strengths, *raw_draft.concerns]
        + [s.rationale for s in cleaned_scores]
    )
    if _VERDICT_RE.search(all_text):
        errors.append("Scorecard must not include automated hire/no-hire verdicts.")

    if not errors and len(cleaned_scores) == len(expected_dims):
        valid_draft = ScorecardDraft(
            scores=cleaned_scores,
            summary=raw_draft.summary.strip(),
            strengths=[s.strip() for s in raw_draft.strengths if s.strip()],
            concerns=[c.strip() for c in raw_draft.concerns if c.strip()],
        )
        return {
            "valid_draft": valid_draft,
            "llm_error": None,
            "needs_retry": False,
        }

    error_summary = "; ".join(errors) or "Invalid scorecard draft"
    if retries < 1:
        hint = (
            f"{error_summary}. Valid event_ids are: {sorted(valid_event_ids)}. "
            f"Required rubric dimensions: {expected_dims}. "
            "Do not output any hire/no-hire verdict."
        )
        logger.info("Retrying scorecard draft session_id=%s reason=%s", session_id, error_summary)
        return {
            "valid_draft": None,
            "retries": retries + 1,
            "retry_hint": hint,
            "llm_error": error_summary,
            "needs_retry": True,
        }

    return {
        "valid_draft": None,
        "llm_error": error_summary,
        "needs_retry": False,
    }


def _route_after_validate(
    state: ScorecardGraphState,
) -> Literal["draft_scorecard", "persist_or_error"]:
    if state.get("needs_retry"):
        return "draft_scorecard"
    return "persist_or_error"


def _persist_or_error_node(state: ScorecardGraphState) -> dict[str, Any]:
    valid_draft = state.get("valid_draft")
    if valid_draft is not None:
        persisted = db.upsert_scorecard_draft(state["db_path"], state["session_id"], valid_draft)
        return {"persisted_scorecard": persisted}
    existing = db.get_scorecard(state["db_path"], state["session_id"])
    return {
        "persisted_scorecard": existing
        or ScorecardResponse(
            session_id=state["session_id"],
            draft=None,
            final=None,
            decision=None,
            updated_at=None,
        )
    }


def build_scorecard_graph():
    """Compile and return the Scorecard LangGraph workflow."""
    graph = StateGraph(ScorecardGraphState)
    graph.add_node("load_full_session", _load_full_session_node)
    graph.add_node("draft_scorecard", _draft_scorecard_node)
    graph.add_node("validate_citations", _validate_citations_node)
    graph.add_node("persist_or_error", _persist_or_error_node)

    graph.add_edge(START, "load_full_session")
    graph.add_edge("load_full_session", "draft_scorecard")
    graph.add_edge("draft_scorecard", "validate_citations")
    graph.add_conditional_edges(
        "validate_citations",
        _route_after_validate,
        {
            "draft_scorecard": "draft_scorecard",
            "persist_or_error": "persist_or_error",
        },
    )
    graph.add_edge("persist_or_error", END)
    return graph.compile()


scorecard_pipeline = build_scorecard_graph()


def run_scorecard_pipeline(*, db_path: str, session_id: str) -> ScorecardResponse:
    """Execute the Scorecard LangGraph and return a typed ScorecardResponse."""
    initial_state: ScorecardGraphState = {
        "db_path": db_path,
        "session_id": session_id,
        "session": None,
        "events": [],
        "facts_list": [],
        "questions": [],
        "raw_draft": None,
        "valid_draft": None,
        "retries": 0,
        "retry_hint": None,
        "llm_error": None,
        "needs_retry": False,
        "persisted_scorecard": None,
    }
    final_state = scorecard_pipeline.invoke(initial_state)
    result = final_state.get("persisted_scorecard") or ScorecardResponse(
        session_id=session_id
    )
    return result.model_copy(
        update={
            "llm_error": final_state.get("llm_error"),
            "retries": final_state.get("retries", 0),
        }
    )
