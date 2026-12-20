"""End-to-end API and LangGraph validation/retry tests."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import db, llm
from backend.config import Settings, get_settings
from backend.main import app
from backend.schemas import (
    DEFAULT_RUBRIC,
    GeneratedQuestion,
    Priority,
    QuestionBatchOutput,
    RubricScoreItem,
    ScorecardDraft,
)
from backend.seed import DEMO_SESSION_ID


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_interview.db"
    monkeypatch.setenv("DB_PATH", str(db_file))
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("DATABASE_URL_UNPOOLED", "")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    get_settings.cache_clear()

    # Restore default hooks after each test
    orig_q = llm.generate_neon_questions_fn
    orig_s = llm.generate_carbon_scorecard_fn
    orig_seg = llm.segment_transcript_fn
    llm.segment_transcript_fn = lambda _text: []

    with TestClient(app) as test_client:
        yield test_client

    llm.generate_neon_questions_fn = orig_q
    llm.generate_carbon_scorecard_fn = orig_s
    llm.segment_transcript_fn = orig_seg
    get_settings.cache_clear()


def _valid_scorecard(event_id: str) -> ScorecardDraft:
    return ScorecardDraft(
        scores=[
            RubricScoreItem(
                dimension=dim.key,
                score=3,
                rationale=f"Demonstrated solid {dim.name.lower()} grounded in {event_id}.",
                event_ids=[event_id],
            )
            for dim in DEFAULT_RUBRIC
        ],
        summary="Candidate completed the FastAPI validation task iteratively with tests.",
        strengths=["Fixed whitespace validation gap after failing test."],
        concerns=["Accepted initial schema edit before running pytest."],
    )


def test_seeded_demo_session_matches_python_facts(client: TestClient) -> None:
    res = client.get(f"/api/sessions/{DEMO_SESSION_ID}")
    assert res.status_code == 200
    body = res.json()
    assert body["session"]["id"] == DEMO_SESSION_ID
    assert len(body["checkpoints"]) == 3
    assert len(body["facts"]) == 3
    assert body["facts"][0]["accepted_without_test"] is True
    assert body["facts"][0]["tests_run"] == 0
    assert body["facts"][1]["tests_run"] == 4
    assert body["facts"][1]["tests_passed"] == 3
    assert body["facts"][2]["tests_run"] == 5
    assert body["facts"][2]["tests_passed"] == 5
    assert body["last_checkpoint_at"] is not None
    # Verify every seeded question cites valid existing event_ids
    event_ids = {e["id"] for e in body["events"]}
    for q in body["questions"]:
        assert q["event_ids"]
        assert all(eid in event_ids for eid in q["event_ids"])


def test_checkpoint_pipeline_retries_once_on_bad_event_id(client: TestClient) -> None:
    create_res = client.post(
        "/api/sessions",
        json={
            "task_title": "FastAPI Rate Limit",
            "task_description": "Add a rate limit check to POST /items.",
            "repo_url": "https://github.com/example/rate-limit.git",
        },
    )
    assert create_res.status_code == 201
    session_id = create_res.json()["id"]

    calls = {"count": 0}

    def fake_neon(**kwargs):
        calls["count"] += 1
        if calls["count"] == 1:
            # First attempt hallucinates an invalid event_id
            return QuestionBatchOutput(
                questions=[
                    GeneratedQuestion(
                        text="Why did you skip testing the rate limiter?",
                        reason="Checks oversight on fake event.",
                        event_ids=["evt_999"],
                        dimension="agent_oversight",
                        priority=Priority.HIGH,
                    )
                ]
            )
        assert kwargs["retry_hint"] is not None
        assert "evt_001" in kwargs["retry_hint"]
        return QuestionBatchOutput(
            questions=[
                GeneratedQuestion(
                    text="What burst edge case should your rate limiter reject first?",
                    reason="Probes requirement framing based on the prompt event.",
                    event_ids=["evt_001"],
                    dimension="problem_framing",
                    priority=Priority.HIGH,
                )
            ]
        )

    llm.generate_neon_questions_fn = fake_neon

    ckpt_res = client.post(
        f"/api/sessions/{session_id}/checkpoints",
        json={
            "raw_transcript": "User: Add a token bucket limiter to POST /items",
            "raw_diff": "diff --git a/app.py b/app.py\n--- a/app.py\n+++ b/app.py\n+LIMIT = 10\n",
        },
    )
    assert ckpt_res.status_code == 200
    data = ckpt_res.json()
    assert calls["count"] == 2
    assert data["retries"] == 1
    assert data["llm_error"] is None
    assert data["facts"]["lines_changed"] == 1
    assert data["facts"]["accepted_without_test"] is True
    assert len(data["questions"]) == 1
    assert data["questions"][0]["event_ids"] == ["evt_001"]


def test_checkpoint_pipeline_graceful_error_after_retry_exhausted(client: TestClient) -> None:
    session_id = client.post(
        "/api/sessions",
        json={
            "task_title": "Test Resilience",
            "task_description": "Verify retry exhaustion surfaces clean error.",
        },
    ).json()["id"]

    calls = {"count": 0}

    def always_bad(**_kwargs):
        calls["count"] += 1
        raise llm.LLMGenerationError("Simulated malformed JSON from Gemini")

    llm.generate_neon_questions_fn = always_bad

    res = client.post(
        f"/api/sessions/{session_id}/checkpoints",
        json={
            "raw_transcript": "User: Build endpoint\n$ pytest\n=== 2 passed in 0.05s ===",
            "raw_diff": "diff --git a/main.py b/main.py\n--- a/main.py\n+++ b/main.py\n+x = 1\n",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert calls["count"] == 2  # initial + 1 retry
    assert body["retries"] == 1
    assert body["llm_error"] is not None
    assert body["questions"] == []
    # Events and deterministic facts must still be persisted!
    assert body["facts"]["tests_run"] == 2
    assert body["facts"]["tests_passed"] == 2
    assert len(body["events"]) >= 2


def test_question_status_persists_and_blocks_repeat_suggestion(client: TestClient) -> None:
    session_id = client.post(
        "/api/sessions",
        json={
            "task_title": "Dedup Questions",
            "task_description": "Ensure asked/dismissed questions are never repeated.",
        },
    ).json()["id"]

    repeated_text = "How did you verify edge cases for negative input values?"
    call_idx = {"n": 0}

    def fake_neon(**kwargs):
        call_idx["n"] += 1
        if call_idx["n"] == 1:
            return QuestionBatchOutput(
                questions=[
                    GeneratedQuestion(
                        text=repeated_text,
                        reason="Valid first question.",
                        event_ids=["evt_001"],
                        dimension="testing_rigor",
                        priority=Priority.MEDIUM,
                    )
                ]
            )
        if call_idx["n"] == 2:
            # Verify previously asked question is sent to LLM context
            assert any(q.status.value == "asked" for q in kwargs["previous_questions"])
            # Attempt to repeat it — validator must reject and trigger retry
            return QuestionBatchOutput(
                questions=[
                    GeneratedQuestion(
                        text=repeated_text,
                        reason="Duplicate attempt.",
                        event_ids=["evt_001"],
                        dimension="testing_rigor",
                        priority=Priority.MEDIUM,
                    )
                ]
            )
        return QuestionBatchOutput(
            questions=[
                GeneratedQuestion(
                    text="Why did you place validation inside the route handler instead of a model?",
                    reason="Fresh non-duplicate question.",
                    event_ids=["evt_002"],
                    dimension="architectural_judgement",
                    priority=Priority.HIGH,
                )
            ]
        )

    llm.generate_neon_questions_fn = fake_neon

    r1 = client.post(
        f"/api/sessions/{session_id}/checkpoints",
        json={"raw_transcript": "User: Validate negative numbers", "raw_diff": ""},
    ).json()
    q_id = r1["questions"][0]["id"]

    patch_res = client.patch(
        f"/api/questions/{q_id}",
        json={"status": "asked", "note": "Good answer about boundary checks."},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "asked"
    assert patch_res.json()["note"] == "Good answer about boundary checks."

    r2 = client.post(
        f"/api/sessions/{session_id}/checkpoints",
        json={"raw_transcript": "Agent: Added handler check", "raw_diff": ""},
    ).json()
    assert r2["retries"] == 1
    assert r2["questions"][0]["text"] != repeated_text


def test_end_session_scorecard_retry_and_human_override_persistence(client: TestClient) -> None:
    session_id = client.post(
        "/api/sessions",
        json={
            "task_title": "Scorecard Flow",
            "task_description": "Complete task with scorecard generation and override.",
        },
    ).json()["id"]

    llm.generate_neon_questions_fn = lambda **_kw: QuestionBatchOutput(
        questions=[
            GeneratedQuestion(
                text="Why did you choose Pydantic Field constraints here?",
                reason="Probes schema design.",
                event_ids=["evt_001"],
                dimension="code_quality",
                priority=Priority.MEDIUM,
            )
        ]
    )
    client.post(
        f"/api/sessions/{session_id}/checkpoints",
        json={
            "raw_transcript": "User: Implement model\n$ pytest\n=== 3 passed in 0.08s ===",
            "raw_diff": "diff --git a/app.py b/app.py\n--- a/app.py\n+++ b/app.py\n+class X: pass\n",
        },
    )

    sc_calls = {"count": 0}

    def fake_carbon(**_kwargs):
        sc_calls["count"] += 1
        if sc_calls["count"] == 1:
            # Invalid event_id should trigger 1x retry
            return _valid_scorecard("evt_999")
        return _valid_scorecard("evt_001")

    llm.generate_carbon_scorecard_fn = fake_carbon

    end_res = client.post(f"/api/sessions/{session_id}/end")
    assert end_res.status_code == 200
    sc_body = end_res.json()
    assert sc_calls["count"] == 2
    assert sc_body["retries"] == 1
    assert sc_body["llm_error"] is None
    assert len(sc_body["draft"]["scores"]) == 5

    # Human override & final decision
    override = sc_body["draft"]
    override["scores"][0]["score"] = 4
    override["scores"][0]["rationale"] = "Interviewer upgraded after follow-up discussion."

    patch_res = client.patch(
        f"/api/sessions/{session_id}/scorecard",
        json={"final": override, "decision": "hire"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["decision"] == "hire"
    assert patch_res.json()["final"]["scores"][0]["score"] == 4

    # Verify persistence on fresh GET
    get_res = client.get(f"/api/sessions/{session_id}/scorecard")
    assert get_res.status_code == 200
    assert get_res.json()["decision"] == "hire"
    assert get_res.json()["final"]["scores"][0]["score"] == 4


def test_postgres_target_detection_and_credential_masking(client: TestClient) -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["db_backend"] == "sqlite"

    pooled = "postgresql://neondb_owner:supersecret123@ep-demo-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
    unpooled = "postgres://neondb_owner:supersecret123@ep-demo.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"

    assert db.is_postgres(pooled) is True
    assert db.is_postgres(unpooled) is True
    assert db.is_postgres("interview_platform.db") is False

    masked = db.mask_db_target(pooled)
    assert "supersecret123" not in masked
    assert "ep-demo-pooler.ap-southeast-1.aws.neon.tech/neondb" in masked

    cfg = Settings(
        _env_file=None,
        database_url=pooled,
        database_url_unpooled=unpooled,
        db_path="local.db",
    )
    assert cfg.effective_db_target == pooled
    assert cfg.effective_ddl_target == unpooled

