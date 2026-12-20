"""Idempotent startup seed data for demo-session-1 (3 realistic FastAPI checkpoints)."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta

from backend import db
from backend.facts import compute_checkpoint_facts
from backend.parser import parse_checkpoint_events
from backend.schemas import (
    DEFAULT_RUBRIC,
    Priority,
    QuestionRecord,
    QuestionStatus,
    SessionStatus,
)

logger = logging.getLogger(__name__)

DEMO_SESSION_ID = "demo-session-1"
DEMO_TASK_TITLE = "FastAPI Input Validation & Endpoint Test"
DEMO_TASK_DESCRIPTION = (
    "Add Pydantic request validation (reject empty or whitespace-only titles, "
    "enforce positive priority 1–5) to `POST /tasks` in the starter FastAPI repo "
    "and write pytest coverage for valid and invalid payloads."
)
DEMO_REPO_URL = "https://github.com/AmanKadam-16/oculus-task-fastapi-validation.git"

DEMO_CHECKPOINTS: list[dict[str, str]] = [
    {
        "raw_transcript": (
            "User: Add Pydantic request validation to POST /tasks in app.py. "
            "Reject empty titles and enforce priority between 1 and 5.\n"
            "Agent: I will define a TaskCreate Pydantic model with min_length=1 on title "
            "and ge=1, le=5 on priority, then wire it into create_task.\n"
            "Updated app.py with TaskCreate validation schema."
        ),
        "raw_diff": (
            "diff --git a/app.py b/app.py\n"
            "index 1111111..2222222 100644\n"
            "--- a/app.py\n"
            "+++ b/app.py\n"
            "@@ -1,12 +1,20 @@\n"
            " from fastapi import FastAPI\n"
            "+from pydantic import BaseModel, Field\n"
            " \n"
            " app = FastAPI()\n"
            " TASKS: list[dict] = []\n"
            " \n"
            "+class TaskCreate(BaseModel):\n"
            "+    title: str = Field(..., min_length=1, max_length=120)\n"
            "+    priority: int = Field(..., ge=1, le=5)\n"
            "+\n"
            " @app.post(\"/tasks\", status_code=201)\n"
            "-def create_task(payload: dict):\n"
            "-    TASKS.append(payload)\n"
            "-    return payload\n"
            "+def create_task(payload: TaskCreate):\n"
            "+    task = payload.model_dump()\n"
            "+    TASKS.append(task)\n"
            "+    return task\n"
        ),
    },
    {
        "raw_transcript": (
            "User: Write pytest coverage in test_app.py for valid tasks, empty title, "
            "whitespace-only title, and out-of-range priority.\n"
            "Agent: Created 4 pytest cases covering valid, empty, whitespace, and priority=9 payloads.\n"
            "$ pytest -v\n"
            "test_app.py::test_create_valid_task PASSED\n"
            "test_app.py::test_reject_empty_title PASSED\n"
            "test_app.py::test_reject_whitespace_title FAILED\n"
            "test_app.py::test_reject_invalid_priority PASSED\n"
            "=== 3 passed, 1 failed in 0.21s ==="
        ),
        "raw_diff": (
            "diff --git a/test_app.py b/test_app.py\n"
            "index 2222222..3333333 100644\n"
            "--- a/test_app.py\n"
            "+++ b/test_app.py\n"
            "@@ -1,4 +1,22 @@\n"
            " from fastapi.testclient import TestClient\n"
            " from app import app\n"
            " \n"
            " client = TestClient(app)\n"
            "+\n"
            "+def test_create_valid_task():\n"
            "+    res = client.post(\"/tasks\", json={\"title\": \"Ship MVP\", \"priority\": 3})\n"
            "+    assert res.status_code == 201\n"
            "+\n"
            "+def test_reject_empty_title():\n"
            "+    res = client.post(\"/tasks\", json={\"title\": \"\", \"priority\": 2})\n"
            "+    assert res.status_code == 422\n"
            "+\n"
            "+def test_reject_whitespace_title():\n"
            "+    res = client.post(\"/tasks\", json={\"title\": \"   \", \"priority\": 2})\n"
            "+    assert res.status_code == 422\n"
            "+\n"
            "+def test_reject_invalid_priority():\n"
            "+    res = client.post(\"/tasks\", json={\"title\": \"Bad\", \"priority\": 9})\n"
            "+    assert res.status_code == 422\n"
        ),
    },
    {
        "raw_transcript": (
            "User: Whitespace-only title passed min_length=1. Add a field validator to strip "
            "and reject blank titles, plus add a priority=0 boundary test.\n"
            "Agent: Added @field_validator('title') to strip and reject blank titles, "
            "and added test_reject_zero_priority in test_app.py.\n"
            "$ pytest -v\n"
            "test_app.py::test_create_valid_task PASSED\n"
            "test_app.py::test_reject_empty_title PASSED\n"
            "test_app.py::test_reject_whitespace_title PASSED\n"
            "test_app.py::test_reject_invalid_priority PASSED\n"
            "test_app.py::test_reject_zero_priority PASSED\n"
            "=== 5 passed in 0.18s ==="
        ),
        "raw_diff": (
            "diff --git a/app.py b/app.py\n"
            "index 2222222..4444444 100644\n"
            "--- a/app.py\n"
            "+++ b/app.py\n"
            "@@ -1,10 +1,17 @@\n"
            " from fastapi import FastAPI\n"
            "-from pydantic import BaseModel, Field\n"
            "+from pydantic import BaseModel, Field, field_validator\n"
            " \n"
            " class TaskCreate(BaseModel):\n"
            "     title: str = Field(..., min_length=1, max_length=120)\n"
            "     priority: int = Field(..., ge=1, le=5)\n"
            "+\n"
            "+    @field_validator(\"title\")\n"
            "+    @classmethod\n"
            "+    def reject_blank_title(cls, value: str) -> str:\n"
            "+        stripped = value.strip()\n"
            "+        if not stripped:\n"
            "+            raise ValueError(\"title must not be blank\")\n"
            "+        return stripped\n"
            "diff --git a/test_app.py b/test_app.py\n"
            "index 3333333..5555555 100644\n"
            "--- a/test_app.py\n"
            "+++ b/test_app.py\n"
            "@@ -19,3 +19,7 @@\n"
            " def test_reject_invalid_priority():\n"
            "     res = client.post(\"/tasks\", json={\"title\": \"Bad\", \"priority\": 9})\n"
            "     assert res.status_code == 422\n"
            "+\n"
            "+def test_reject_zero_priority():\n"
            "+    res = client.post(\"/tasks\", json={\"title\": \"Zero\", \"priority\": 0})\n"
            "+    assert res.status_code == 422\n"
        ),
    },
]


def seed_demo_session(db_path: str) -> None:
    """Seed demo-session-1 idempotently on startup so Cloud Run restarts always have data."""
    if db.get_session(db_path, DEMO_SESSION_ID) is not None:
        logger.info("Seed session %s already exists; skipping seed.", DEMO_SESSION_ID)
        return

    base_time = datetime.now(UTC) - timedelta(minutes=18)
    db.create_session(
        db_path,
        session_id=DEMO_SESSION_ID,
        task_title=DEMO_TASK_TITLE,
        task_description=DEMO_TASK_DESCRIPTION,
        repo_url=DEMO_REPO_URL,
        rubric=[dim.model_copy(deep=True) for dim in DEFAULT_RUBRIC],
        status=SessionStatus.ACTIVE,
        created_at=base_time.isoformat().replace("+00:00", "Z"),
    )

    ckpt_events_map: dict[str, list[str]] = {}
    start_seq = 0
    for idx, payload in enumerate(DEMO_CHECKPOINTS, start=1):
        ckpt_id = f"demo_ckpt_{idx}"
        ts = (base_time + timedelta(minutes=idx * 4)).isoformat().replace("+00:00", "Z")
        events = parse_checkpoint_events(
            session_id=DEMO_SESSION_ID,
            checkpoint_id=ckpt_id,
            raw_transcript=payload["raw_transcript"],
            raw_diff=payload["raw_diff"],
            start_seq=start_seq,
        )
        start_seq = events[-1].seq if events else start_seq
        ckpt_events_map[ckpt_id] = [e.id for e in events]

        db.insert_checkpoint(
            db_path,
            checkpoint_id=ckpt_id,
            session_id=DEMO_SESSION_ID,
            raw_transcript=payload["raw_transcript"],
            raw_diff=payload["raw_diff"],
            created_at=ts,
        )
        db.insert_events(db_path, events)
        facts = compute_checkpoint_facts(
            checkpoint_id=ckpt_id,
            session_id=DEMO_SESSION_ID,
            raw_diff=payload["raw_diff"],
            raw_transcript=payload["raw_transcript"],
            events=events,
        )
        db.insert_facts(db_path, facts)

    c1_ids = ckpt_events_map["demo_ckpt_1"]
    c2_ids = ckpt_events_map["demo_ckpt_2"]
    c3_ids = ckpt_events_map["demo_ckpt_3"]

    seed_questions = [
        QuestionRecord(
            id="demo_q_1",
            session_id=DEMO_SESSION_ID,
            checkpoint_id="demo_ckpt_1",
            text="You accepted the TaskCreate schema in app.py without running tests yet. What edge cases did you expect min_length=1 alone to miss?",
            reason="Python facts flagged accepted_without_test=true after modifying app.py; probes agent oversight and edge-case awareness.",
            event_ids=[c1_ids[-1]],
            dimension="agent_oversight",
            priority=Priority.HIGH,
            status=QuestionStatus.ASKED,
            note="Candidate immediately noticed whitespace-only strings and said they wanted to add a failing test next.",
        ),
        QuestionRecord(
            id="demo_q_2",
            session_id=DEMO_SESSION_ID,
            checkpoint_id="demo_ckpt_2",
            text="Your pytest run surfaced a failure on whitespace-only titles. Would you normalize titles at the API schema layer or inside persistence logic?",
            reason="Tests caught a real validation gap (3/4 passed); probes architectural judgement around validation boundaries.",
            event_ids=[c2_ids[0], c2_ids[-2]],
            dimension="architectural_judgement",
            priority=Priority.MEDIUM,
            status=QuestionStatus.OPEN,
            note="",
        ),
        QuestionRecord(
            id="demo_q_3",
            session_id=DEMO_SESSION_ID,
            checkpoint_id="demo_ckpt_2",
            text="Why did you ask the agent to generate all 4 test cases together rather than starting with a single boundary test?",
            reason="Explores prompting strategy and problem framing efficiency.",
            event_ids=[c2_ids[0]],
            dimension="problem_framing",
            priority=Priority.LOW,
            status=QuestionStatus.DISMISSED,
            note="Already covered earlier in conversation.",
        ),
        QuestionRecord(
            id="demo_q_4",
            session_id=DEMO_SESSION_ID,
            checkpoint_id="demo_ckpt_3",
            text="In reject_blank_title, you returned the stripped string. Could stripping silently alter valid user input, and how would you handle non-string priority values like \"3\" or true?",
            reason="All 5 tests passed including priority=0 boundary; probes Pydantic coercion knowledge and API contract clarity.",
            event_ids=[c3_ids[-2], c3_ids[-1]],
            dimension="code_quality",
            priority=Priority.HIGH,
            status=QuestionStatus.OPEN,
            note="",
        ),
        QuestionRecord(
            id="demo_q_5",
            session_id=DEMO_SESSION_ID,
            checkpoint_id="demo_ckpt_3",
            text="Notice you tested priority=0 and priority=9, leaving priority=1, 5, and negative numbers untested. Which remaining boundary tests matter most before shipping?",
            reason="Follows up on exact pytest coverage after the 5/5 green run.",
            event_ids=[c3_ids[-1]],
            dimension="testing_rigor",
            priority=Priority.MEDIUM,
            status=QuestionStatus.OPEN,
            note="",
        ),
    ]
    db.insert_questions(db_path, seed_questions)
    logger.info("Seeded %s with 3 checkpoints and %d questions.", DEMO_SESSION_ID, len(seed_questions))
