"""Pydantic v2 schemas, StrEnums, and Gemini structured output contracts."""

from __future__ import annotations

from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator


class EventType(StrEnum):
    PROMPT = "prompt"
    AGENT_ACTION = "agent_action"
    FILE_CHANGE = "file_change"
    COMMAND = "command"
    TEST_RUN = "test_run"


class QuestionStatus(StrEnum):
    OPEN = "open"
    ASKED = "asked"
    DISMISSED = "dismissed"


class SessionStatus(StrEnum):
    ACTIVE = "active"
    ENDED = "ended"


class Priority(StrEnum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class Decision(StrEnum):
    STRONG_HIRE = "strong_hire"
    HIRE = "hire"
    LEAN_NO = "lean_no"
    NO_HIRE = "no_hire"
    NEEDS_FOLLOWUP = "needs_followup"


class RubricDimension(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=100)
    description: str = Field(..., min_length=1, max_length=500)
    scale_min: int = Field(default=1, ge=1, le=1)
    scale_max: int = Field(default=4, ge=4, le=4)


DEFAULT_RUBRIC: list[RubricDimension] = [
    RubricDimension(
        key="problem_framing",
        name="Problem Framing",
        description="Breaks requirements down clearly, identifies edge cases, and scopes prompts effectively.",
    ),
    RubricDimension(
        key="code_quality",
        name="Code Quality",
        description="Produces clean, idiomatic, minimal, and maintainable changes aligned with repo conventions.",
    ),
    RubricDimension(
        key="testing_rigor",
        name="Testing Rigor",
        description="Validates behavior with targeted tests covering happy paths and invalid/edge payloads.",
    ),
    RubricDimension(
        key="agent_oversight",
        name="Agent Oversight",
        description="Critically reviews agent output instead of blindly accepting unverified code.",
    ),
    RubricDimension(
        key="architectural_judgement",
        name="Architectural Judgement",
        description="Makes sensible trade-offs on validation boundaries, error semantics, and design clarity.",
    ),
]


# ---------------------------------------------------------------------------
# Core domain / API DTOs
# ---------------------------------------------------------------------------


class SessionCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task_title: str = Field(..., min_length=1, max_length=200)
    task_description: str = Field(..., min_length=1, max_length=8000)
    repo_url: str = Field(
        default="https://github.com/AmanKadam-16/oculus-task-fastapi-validation.git",
        min_length=1,
        max_length=500,
    )
    rubric: list[RubricDimension] = Field(
        default_factory=lambda: [dim.model_copy(deep=True) for dim in DEFAULT_RUBRIC],
        min_length=1,
        max_length=10,
    )

    @field_validator("task_title", "task_description", "repo_url")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field must not be blank")
        return stripped


class SessionMetadata(BaseModel):
    id: str
    task_title: str
    task_description: str
    repo_url: str
    rubric: list[RubricDimension]
    status: SessionStatus
    created_at: str


class SessionSummary(BaseModel):
    id: str
    task_title: str
    repo_url: str
    status: SessionStatus
    created_at: str
    checkpoint_count: int = 0
    open_question_count: int = 0
    last_checkpoint_at: str | None = None
    has_scorecard: bool = False


class EventRecord(BaseModel):
    id: str = Field(..., pattern=r"^evt_\d{3,}$")
    session_id: str
    checkpoint_id: str
    seq: int = Field(..., ge=1)
    type: EventType
    summary: str = Field(..., min_length=1, max_length=400)
    payload: dict[str, Any] = Field(default_factory=dict)


class FactsRecord(BaseModel):
    checkpoint_id: str
    session_id: str
    tests_run: int = Field(..., ge=0)
    tests_passed: int = Field(..., ge=0)
    lines_changed: int = Field(..., ge=0)
    files_touched: int = Field(..., ge=0)
    accepted_without_test: bool


class AggregateFacts(BaseModel):
    total_checkpoints: int = Field(..., ge=0)
    total_tests_run: int = Field(..., ge=0)
    total_tests_passed: int = Field(..., ge=0)
    total_lines_changed: int = Field(..., ge=0)
    total_files_touched: int = Field(..., ge=0)
    any_accepted_without_test: bool = False
    latest_tests_run: int = Field(..., ge=0)
    latest_tests_passed: int = Field(..., ge=0)


class CheckpointRecord(BaseModel):
    id: str
    session_id: str
    raw_transcript: str
    raw_diff: str
    created_at: str


class QuestionRecord(BaseModel):
    id: str
    session_id: str
    checkpoint_id: str
    text: str
    reason: str
    event_ids: list[str]
    dimension: str
    priority: Priority
    status: QuestionStatus
    note: str = ""


class QuestionUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: QuestionStatus | None = None
    note: str | None = Field(default=None, max_length=2000)


class CheckpointCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    raw_transcript: str = Field(default="", max_length=200_000)
    raw_diff: str = Field(default="", max_length=200_000)


class CheckpointResponse(BaseModel):
    checkpoint_id: str
    events: list[EventRecord]
    facts: FactsRecord
    questions: list[QuestionRecord]
    llm_error: str | None = None
    retries: int = 0


# ---------------------------------------------------------------------------
# Gemini Structured Output Schemas
# ---------------------------------------------------------------------------


class GeneratedQuestion(BaseModel):
    text: str = Field(..., min_length=5, max_length=400, description="Follow-up interview question.")
    reason: str = Field(
        ...,
        min_length=5,
        max_length=500,
        description="Why this question probes candidate judgement based on the evidence.",
    )
    event_ids: list[str] = Field(
        ...,
        min_length=1,
        description="Existing event IDs (e.g. evt_001) supporting this question.",
    )
    dimension: str = Field(..., min_length=1, max_length=64, description="Rubric dimension key.")
    priority: Priority = Field(..., description="Urgency/value priority: high, medium, or low.")


class QuestionBatchOutput(BaseModel):
    questions: list[GeneratedQuestion] = Field(
        ...,
        min_length=1,
        max_length=3,
        description="1 to 3 evidence-linked follow-up questions.",
    )


class TranscriptSegment(BaseModel):
    type: EventType
    summary: str = Field(..., min_length=1, max_length=300)
    detail: str = Field(default="", max_length=2000)


class TranscriptSegmentationOutput(BaseModel):
    events: list[TranscriptSegment] = Field(default_factory=list, max_length=50)


class RubricScoreItem(BaseModel):
    dimension: str = Field(..., min_length=1, max_length=64, description="Rubric dimension key.")
    score: int = Field(..., ge=1, le=4, description="Evidence-backed score on 1-4 scale.")
    rationale: str = Field(..., min_length=5, max_length=1000)
    event_ids: list[str] = Field(
        ...,
        min_length=1,
        description="At least one valid event_id supporting this score.",
    )


class ScorecardDraft(BaseModel):
    scores: list[RubricScoreItem] = Field(..., min_length=1, max_length=10)
    summary: str = Field(..., min_length=10, max_length=2000)
    strengths: list[str] = Field(default_factory=list, max_length=10)
    concerns: list[str] = Field(default_factory=list, max_length=10)


class ScorecardUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    final: ScorecardDraft
    decision: Decision | None = None


class ScorecardResponse(BaseModel):
    session_id: str
    draft: ScorecardDraft | None = None
    final: ScorecardDraft | None = None
    decision: Decision | None = None
    updated_at: str | None = None
    llm_error: str | None = None
    retries: int = 0


class SessionDetailResponse(BaseModel):
    session: SessionMetadata
    checkpoints: list[CheckpointRecord]
    events: list[EventRecord]
    facts: list[FactsRecord]
    aggregate_facts: AggregateFacts
    questions: list[QuestionRecord]
    last_checkpoint_at: str | None = None
    scorecard: ScorecardResponse | None = None
