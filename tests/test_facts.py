"""Unit tests for deterministic parser and hard-facts engine."""

from __future__ import annotations

import json

from backend.facts import (
    aggregate_session_facts,
    compute_checkpoint_facts,
    compute_diff_metrics,
    compute_test_metrics,
)
from backend.parser import parse_checkpoint_events
from backend.schemas import EventType

SAMPLE_MULTI_FILE_DIFF = """diff --git a/app.py b/app.py
index 1111111..2222222 100644
--- a/app.py
+++ b/app.py
@@ -1,4 +1,9 @@
 from fastapi import FastAPI
+from pydantic import BaseModel, Field
+
+class TaskCreate(BaseModel):
+    title: str = Field(..., min_length=1)
+    priority: int = Field(..., ge=1, le=5)
-def create_task(payload: dict):
+def create_task(payload: TaskCreate):
     return payload
diff --git a/test_app.py b/test_app.py
new file mode 100644
index 0000000..3333333
--- /dev/null
+++ b/test_app.py
@@ -0,0 +1,4 @@
+def test_valid_task():
+    assert True
"""


def test_compute_diff_metrics_multi_file() -> None:
    lines_changed, files_touched = compute_diff_metrics(SAMPLE_MULTI_FILE_DIFF)
    # app.py: 6 added + 1 removed = 7; test_app.py: 2 added = 2 -> total 9
    assert lines_changed == 9
    assert files_touched == 2


def test_compute_diff_metrics_empty() -> None:
    assert compute_diff_metrics("") == (0, 0)
    assert compute_diff_metrics("   \n  ") == (0, 0)


def test_accepted_without_test_true_when_code_changed_no_tests() -> None:
    transcript = "User: Add Pydantic validation to POST /tasks\nAgent: Updated app.py with TaskCreate."
    events = parse_checkpoint_events(
        session_id="s1",
        checkpoint_id="ckpt_1",
        raw_transcript=transcript,
        raw_diff=SAMPLE_MULTI_FILE_DIFF,
        start_seq=0,
    )
    facts = compute_checkpoint_facts(
        checkpoint_id="ckpt_1",
        session_id="s1",
        raw_diff=SAMPLE_MULTI_FILE_DIFF,
        raw_transcript=transcript,
        events=events,
    )
    assert facts.lines_changed == 9
    assert facts.files_touched == 2
    assert facts.tests_run == 0
    assert facts.tests_passed == 0
    assert facts.accepted_without_test is True


def test_compute_test_metrics_mixed_and_error_pytest_summary() -> None:
    transcript = (
        "$ pytest -v\n"
        "test_app.py::test_valid PASSED\n"
        "test_app.py::test_empty FAILED\n"
        "=== 3 passed, 1 failed, 1 error in 0.24s ===\n"
    )
    tests_run, tests_passed = compute_test_metrics(transcript, [])
    assert tests_run == 5
    assert tests_passed == 3


def test_compute_test_metrics_uses_latest_run() -> None:
    transcript = (
        "=== 3 passed, 1 failed in 0.19s ===\n"
        "Agent: Fixed whitespace validation.\n"
        "=== 5 passed in 0.12s ===\n"
    )
    assert compute_test_metrics(transcript, []) == (5, 5)


def test_parse_jsonl_and_sequential_event_ids() -> None:
    jsonl = "\n".join(
        [
            json.dumps({"type": "prompt", "text": "Write pytest tests for invalid payloads"}),
            json.dumps(
                {
                    "type": "test_run",
                    "summary": "pytest ran 4 tests, 3 passed",
                    "tests_run": 4,
                    "tests_passed": 3,
                }
            ),
        ]
    )
    events = parse_checkpoint_events(
        session_id="s1",
        checkpoint_id="ckpt_2",
        raw_transcript=jsonl,
        raw_diff=SAMPLE_MULTI_FILE_DIFF,
        start_seq=3,
    )
    assert [e.id for e in events] == ["evt_004", "evt_005", "evt_006", "evt_007"]
    assert events[0].type == EventType.PROMPT
    assert events[1].type == EventType.TEST_RUN
    assert events[2].type == EventType.FILE_CHANGE
    assert events[3].type == EventType.FILE_CHANGE

    facts = compute_checkpoint_facts(
        checkpoint_id="ckpt_2",
        session_id="s1",
        raw_diff=SAMPLE_MULTI_FILE_DIFF,
        raw_transcript=jsonl,
        events=events,
    )
    assert facts.tests_run == 4
    assert facts.tests_passed == 3
    assert facts.accepted_without_test is False


def test_aggregate_session_facts() -> None:
    f1 = compute_checkpoint_facts(
        checkpoint_id="c1",
        session_id="s1",
        raw_diff=SAMPLE_MULTI_FILE_DIFF,
        raw_transcript="User: Build model",
        events=[],
    )
    f2 = compute_checkpoint_facts(
        checkpoint_id="c2",
        session_id="s1",
        raw_diff="",
        raw_transcript="=== 5 passed in 0.11s ===",
        events=[],
    )
    agg = aggregate_session_facts([f1, f2])
    assert agg.total_checkpoints == 2
    assert agg.total_lines_changed == 9
    assert agg.total_files_touched == 2
    assert agg.any_accepted_without_test is True
    assert agg.latest_tests_run == 5
    assert agg.latest_tests_passed == 5
