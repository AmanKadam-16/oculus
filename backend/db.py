"""SQLite database initialization and CRUD helpers."""

from __future__ import annotations

import json
import logging
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

from backend.schemas import (
    CheckpointRecord,
    Decision,
    EventRecord,
    EventType,
    FactsRecord,
    Priority,
    QuestionRecord,
    QuestionStatus,
    RubricDimension,
    ScorecardDraft,
    ScorecardResponse,
    SessionMetadata,
    SessionStatus,
    SessionSummary,
)

logger = logging.getLogger(__name__)


def utc_now_iso() -> str:
    """Return an ISO-8601 UTC timestamp string."""
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


@contextmanager
def get_connection(db_path: str) -> Iterator[sqlite3.Connection]:
    """Open a configured SQLite connection with foreign keys and WAL mode."""
    path = Path(db_path)
    if path.parent and str(path.parent) not in ("", "."):
        path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: str) -> None:
    """Initialize all 6 SQLite tables required by the interview platform."""
    with get_connection(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                task_title TEXT NOT NULL,
                task_description TEXT NOT NULL,
                repo_url TEXT NOT NULL,
                rubric_json TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS checkpoints (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                raw_transcript TEXT NOT NULL,
                raw_diff TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS events (
                id TEXT NOT NULL,
                session_id TEXT NOT NULL,
                checkpoint_id TEXT NOT NULL,
                seq INTEGER NOT NULL,
                type TEXT NOT NULL,
                summary TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                PRIMARY KEY (session_id, id),
                FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
                FOREIGN KEY (checkpoint_id) REFERENCES checkpoints(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS facts (
                checkpoint_id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                tests_run INTEGER NOT NULL,
                tests_passed INTEGER NOT NULL,
                lines_changed INTEGER NOT NULL,
                files_touched INTEGER NOT NULL,
                accepted_without_test INTEGER NOT NULL,
                FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
                FOREIGN KEY (checkpoint_id) REFERENCES checkpoints(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS questions (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                checkpoint_id TEXT NOT NULL,
                text TEXT NOT NULL,
                reason TEXT NOT NULL,
                event_ids_json TEXT NOT NULL,
                dimension TEXT NOT NULL,
                priority TEXT NOT NULL,
                status TEXT NOT NULL,
                note TEXT NOT NULL DEFAULT '',
                FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
                FOREIGN KEY (checkpoint_id) REFERENCES checkpoints(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS scorecards (
                session_id TEXT PRIMARY KEY,
                draft_json TEXT,
                final_json TEXT,
                decision TEXT,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_checkpoints_session ON checkpoints(session_id, created_at);
            CREATE INDEX IF NOT EXISTS idx_events_session_seq ON events(session_id, seq);
            CREATE INDEX IF NOT EXISTS idx_questions_session ON questions(session_id);
            """
        )
    logger.info("Initialized SQLite database at %s", db_path)


# ---------------------------------------------------------------------------
# Sessions
# ---------------------------------------------------------------------------


def create_session(
    db_path: str,
    *,
    session_id: str,
    task_title: str,
    task_description: str,
    repo_url: str,
    rubric: list[RubricDimension],
    status: SessionStatus = SessionStatus.ACTIVE,
    created_at: str | None = None,
) -> SessionMetadata:
    ts = created_at or utc_now_iso()
    rubric_json = json.dumps([dim.model_dump() for dim in rubric])
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO sessions (id, task_title, task_description, repo_url, rubric_json, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (session_id, task_title, task_description, repo_url, rubric_json, status.value, ts),
        )
    return SessionMetadata(
        id=session_id,
        task_title=task_title,
        task_description=task_description,
        repo_url=repo_url,
        rubric=rubric,
        status=status,
        created_at=ts,
    )


def get_session(db_path: str, session_id: str) -> SessionMetadata | None:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM sessions WHERE id = ?", (session_id,)).fetchone()
    if not row:
        return None
    rubric = [RubricDimension.model_validate(item) for item in json.loads(row["rubric_json"])]
    return SessionMetadata(
        id=row["id"],
        task_title=row["task_title"],
        task_description=row["task_description"],
        repo_url=row["repo_url"],
        rubric=rubric,
        status=SessionStatus(row["status"]),
        created_at=row["created_at"],
    )


def list_sessions(db_path: str) -> list[SessionSummary]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT
                s.id,
                s.task_title,
                s.repo_url,
                s.status,
                s.created_at,
                (SELECT COUNT(*) FROM checkpoints c WHERE c.session_id = s.id) AS checkpoint_count,
                (SELECT COUNT(*) FROM questions q WHERE q.session_id = s.id AND q.status = 'open') AS open_question_count,
                (SELECT MAX(c.created_at) FROM checkpoints c WHERE c.session_id = s.id) AS last_checkpoint_at,
                (SELECT COUNT(*) FROM scorecards sc WHERE sc.session_id = s.id AND (sc.draft_json IS NOT NULL OR sc.final_json IS NOT NULL)) AS has_scorecard
            FROM sessions s
            ORDER BY s.created_at DESC
            """
        ).fetchall()
    return [
        SessionSummary(
            id=row["id"],
            task_title=row["task_title"],
            repo_url=row["repo_url"],
            status=SessionStatus(row["status"]),
            created_at=row["created_at"],
            checkpoint_count=int(row["checkpoint_count"]),
            open_question_count=int(row["open_question_count"]),
            last_checkpoint_at=row["last_checkpoint_at"],
            has_scorecard=bool(row["has_scorecard"]),
        )
        for row in rows
    ]


def update_session_status(db_path: str, session_id: str, status: SessionStatus) -> None:
    with get_connection(db_path) as conn:
        conn.execute(
            "UPDATE sessions SET status = ? WHERE id = ?",
            (status.value, session_id),
        )


# ---------------------------------------------------------------------------
# Checkpoints, Events, Facts
# ---------------------------------------------------------------------------


def get_next_event_seq(db_path: str, session_id: str) -> int:
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT COALESCE(MAX(seq), 0) AS max_seq FROM events WHERE session_id = ?",
            (session_id,),
        ).fetchone()
    return int(row["max_seq"]) if row else 0


def insert_checkpoint(
    db_path: str,
    *,
    checkpoint_id: str,
    session_id: str,
    raw_transcript: str,
    raw_diff: str,
    created_at: str | None = None,
) -> CheckpointRecord:
    ts = created_at or utc_now_iso()
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO checkpoints (id, session_id, raw_transcript, raw_diff, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (checkpoint_id, session_id, raw_transcript, raw_diff, ts),
        )
    return CheckpointRecord(
        id=checkpoint_id,
        session_id=session_id,
        raw_transcript=raw_transcript,
        raw_diff=raw_diff,
        created_at=ts,
    )


def insert_events(db_path: str, events: list[EventRecord]) -> None:
    if not events:
        return
    with get_connection(db_path) as conn:
        conn.executemany(
            """
            INSERT INTO events (id, session_id, checkpoint_id, seq, type, summary, payload_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    evt.id,
                    evt.session_id,
                    evt.checkpoint_id,
                    evt.seq,
                    evt.type.value,
                    evt.summary,
                    json.dumps(evt.payload),
                )
                for evt in events
            ],
        )


def list_checkpoints(db_path: str, session_id: str) -> list[CheckpointRecord]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM checkpoints WHERE session_id = ? ORDER BY created_at ASC, id ASC",
            (session_id,),
        ).fetchall()
    return [
        CheckpointRecord(
            id=row["id"],
            session_id=row["session_id"],
            raw_transcript=row["raw_transcript"],
            raw_diff=row["raw_diff"],
            created_at=row["created_at"],
        )
        for row in rows
    ]


def list_events(db_path: str, session_id: str) -> list[EventRecord]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM events WHERE session_id = ? ORDER BY seq ASC",
            (session_id,),
        ).fetchall()
    return [
        EventRecord(
            id=row["id"],
            session_id=row["session_id"],
            checkpoint_id=row["checkpoint_id"],
            seq=int(row["seq"]),
            type=EventType(row["type"]),
            summary=row["summary"],
            payload=json.loads(row["payload_json"]),
        )
        for row in rows
    ]


def get_valid_event_ids(db_path: str, session_id: str) -> set[str]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT id FROM events WHERE session_id = ?",
            (session_id,),
        ).fetchall()
    return {row["id"] for row in rows}


def insert_facts(db_path: str, facts: FactsRecord) -> None:
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO facts (
                checkpoint_id, session_id, tests_run, tests_passed,
                lines_changed, files_touched, accepted_without_test
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                facts.checkpoint_id,
                facts.session_id,
                facts.tests_run,
                facts.tests_passed,
                facts.lines_changed,
                facts.files_touched,
                int(facts.accepted_without_test),
            ),
        )


def list_facts(db_path: str, session_id: str) -> list[FactsRecord]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT f.* FROM facts f
            JOIN checkpoints c ON c.id = f.checkpoint_id
            WHERE f.session_id = ?
            ORDER BY c.created_at ASC, f.checkpoint_id ASC
            """,
            (session_id,),
        ).fetchall()
    return [
        FactsRecord(
            checkpoint_id=row["checkpoint_id"],
            session_id=row["session_id"],
            tests_run=int(row["tests_run"]),
            tests_passed=int(row["tests_passed"]),
            lines_changed=int(row["lines_changed"]),
            files_touched=int(row["files_touched"]),
            accepted_without_test=bool(row["accepted_without_test"]),
        )
        for row in rows
    ]


# ---------------------------------------------------------------------------
# Questions
# ---------------------------------------------------------------------------


def insert_questions(db_path: str, questions: list[QuestionRecord]) -> None:
    if not questions:
        return
    with get_connection(db_path) as conn:
        conn.executemany(
            """
            INSERT INTO questions (
                id, session_id, checkpoint_id, text, reason,
                event_ids_json, dimension, priority, status, note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    q.id,
                    q.session_id,
                    q.checkpoint_id,
                    q.text,
                    q.reason,
                    json.dumps(q.event_ids),
                    q.dimension,
                    q.priority.value,
                    q.status.value,
                    q.note,
                )
                for q in questions
            ],
        )


def list_questions(db_path: str, session_id: str) -> list[QuestionRecord]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT q.* FROM questions q
            JOIN checkpoints c ON c.id = q.checkpoint_id
            WHERE q.session_id = ?
            ORDER BY c.created_at DESC, q.rowid ASC
            """,
            (session_id,),
        ).fetchall()
    return [
        QuestionRecord(
            id=row["id"],
            session_id=row["session_id"],
            checkpoint_id=row["checkpoint_id"],
            text=row["text"],
            reason=row["reason"],
            event_ids=json.loads(row["event_ids_json"]),
            dimension=row["dimension"],
            priority=Priority(row["priority"]),
            status=QuestionStatus(row["status"]),
            note=row["note"],
        )
        for row in rows
    ]


def get_question(db_path: str, question_id: str) -> QuestionRecord | None:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM questions WHERE id = ?", (question_id,)).fetchone()
    if not row:
        return None
    return QuestionRecord(
        id=row["id"],
        session_id=row["session_id"],
        checkpoint_id=row["checkpoint_id"],
        text=row["text"],
        reason=row["reason"],
        event_ids=json.loads(row["event_ids_json"]),
        dimension=row["dimension"],
        priority=Priority(row["priority"]),
        status=QuestionStatus(row["status"]),
        note=row["note"],
    )


def update_question(
    db_path: str,
    question_id: str,
    *,
    status: QuestionStatus | None = None,
    note: str | None = None,
) -> QuestionRecord | None:
    existing = get_question(db_path, question_id)
    if not existing:
        return None
    new_status = status if status is not None else existing.status
    new_note = note if note is not None else existing.note
    with get_connection(db_path) as conn:
        conn.execute(
            "UPDATE questions SET status = ?, note = ? WHERE id = ?",
            (new_status.value, new_note, question_id),
        )
    return existing.model_copy(update={"status": new_status, "note": new_note})


# ---------------------------------------------------------------------------
# Scorecards
# ---------------------------------------------------------------------------


def upsert_scorecard_draft(
    db_path: str,
    session_id: str,
    draft: ScorecardDraft,
) -> ScorecardResponse:
    ts = utc_now_iso()
    draft_json = draft.model_dump_json()
    existing = get_scorecard(db_path, session_id)
    final_json = existing.final.model_dump_json() if existing and existing.final else None
    decision_val = existing.decision.value if existing and existing.decision else None
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO scorecards (session_id, draft_json, final_json, decision, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(session_id) DO UPDATE SET
                draft_json = excluded.draft_json,
                updated_at = excluded.updated_at
            """,
            (session_id, draft_json, final_json, decision_val, ts),
        )
    return ScorecardResponse(
        session_id=session_id,
        draft=draft,
        final=existing.final if existing else None,
        decision=existing.decision if existing else None,
        updated_at=ts,
    )


def upsert_scorecard_final(
    db_path: str,
    session_id: str,
    *,
    final: ScorecardDraft,
    decision: Decision | None,
) -> ScorecardResponse:
    ts = utc_now_iso()
    final_json = final.model_dump_json()
    decision_val = decision.value if decision else None
    existing = get_scorecard(db_path, session_id)
    draft_json = existing.draft.model_dump_json() if existing and existing.draft else None
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO scorecards (session_id, draft_json, final_json, decision, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(session_id) DO UPDATE SET
                final_json = excluded.final_json,
                decision = excluded.decision,
                updated_at = excluded.updated_at
            """,
            (session_id, draft_json, final_json, decision_val, ts),
        )
    return ScorecardResponse(
        session_id=session_id,
        draft=existing.draft if existing else None,
        final=final,
        decision=decision,
        updated_at=ts,
    )


def get_scorecard(db_path: str, session_id: str) -> ScorecardResponse | None:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM scorecards WHERE session_id = ?", (session_id,)).fetchone()
    if not row:
        return None
    draft = ScorecardDraft.model_validate_json(row["draft_json"]) if row["draft_json"] else None
    final = ScorecardDraft.model_validate_json(row["final_json"]) if row["final_json"] else None
    decision = Decision(row["decision"]) if row["decision"] else None
    return ScorecardResponse(
        session_id=session_id,
        draft=draft,
        final=final,
        decision=decision,
        updated_at=row["updated_at"],
    )
