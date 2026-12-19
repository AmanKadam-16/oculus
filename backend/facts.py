"""Deterministic hard-facts calculator (100% pure Python, zero LLM calls)."""

from __future__ import annotations

import re

from backend.schemas import AggregateFacts, EventRecord, EventType, FactsRecord

_DIFF_GIT_RE = re.compile(r"^diff --git a/(.+?) b/(.+)$")
_DIFF_PLUS_FILE_RE = re.compile(r"^\+\+\+\s+(?:b/)?(.+)$")
_DIFF_MINUS_FILE_RE = re.compile(r"^---\s+(?:a/)?(.+)$")

_PYTEST_COUNT_RE = re.compile(
    r"(\d+)\s+(passed|failed|errors?|xfailed|xpassed)\b",
    re.IGNORECASE,
)
_PYTEST_SUMMARY_LINE_RE = re.compile(
    r"(?:=+\s*)?.*\d+\s+(?:passed|failed|errors?)\b.*(?:in\s+\d+(?:\.\d+)?s|=+)",
    re.IGNORECASE,
)
_SINGLE_TEST_RESULT_RE = re.compile(r"\b(PASSED|FAILED|ERROR)\b")


def compute_diff_metrics(raw_diff: str) -> tuple[int, int]:
    """Return (lines_changed, files_touched) from a unified git diff."""
    if not raw_diff or not raw_diff.strip():
        return 0, 0

    lines_changed = 0
    touched_files: set[str] = set()

    for line in raw_diff.splitlines():
        git_match = _DIFF_GIT_RE.match(line)
        if git_match:
            path_a, path_b = git_match.group(1).strip(), git_match.group(2).strip()
            chosen = path_b if path_b != "/dev/null" else path_a
            if chosen and chosen != "/dev/null":
                touched_files.add(chosen)
            continue

        if line.startswith("+++"):
            plus_match = _DIFF_PLUS_FILE_RE.match(line)
            if plus_match:
                target = plus_match.group(1).strip()
                if target and target != "/dev/null":
                    touched_files.add(target)
            continue

        if line.startswith("---"):
            minus_match = _DIFF_MINUS_FILE_RE.match(line)
            if minus_match:
                target = minus_match.group(1).strip()
                if target and target != "/dev/null" and not touched_files:
                    touched_files.add(target)
            continue

        if line.startswith("+") or line.startswith("-"):
            lines_changed += 1

    return lines_changed, len(touched_files)


def _extract_pytest_counts(line: str) -> tuple[int, int] | None:
    counts = _PYTEST_COUNT_RE.findall(line)
    if not counts:
        return None
    passed = 0
    total = 0
    for num_str, label in counts:
        num = int(num_str)
        lbl = label.lower()
        if lbl in ("passed", "xpassed"):
            passed += num
            total += num
        elif lbl in ("failed", "error", "errors", "xfailed"):
            total += num
    if total == 0:
        return None
    return total, min(passed, total)


def compute_test_metrics(
    raw_transcript: str,
    events: list[EventRecord],
) -> tuple[int, int]:
    """Return (tests_run, tests_passed) using the latest test run in the checkpoint."""
    # 1. Check structured test_run events with explicit numeric counts (latest wins)
    structured_counts: tuple[int, int] | None = None
    for evt in events:
        if evt.type == EventType.TEST_RUN and isinstance(evt.payload, dict):
            if "tests_run" in evt.payload and "tests_passed" in evt.payload:
                run_val = max(0, int(evt.payload["tests_run"]))
                pass_val = max(0, min(run_val, int(evt.payload["tests_passed"])))
                structured_counts = (run_val, pass_val)
    if structured_counts is not None:
        return structured_counts

    # 2. Check pytest-style summary lines in raw_transcript (latest wins)
    last_summary_counts: tuple[int, int] | None = None
    if raw_transcript:
        for line in raw_transcript.splitlines():
            if _PYTEST_SUMMARY_LINE_RE.search(line) or (
                "=" in line and ("passed" in line.lower() or "failed" in line.lower())
            ):
                extracted = _extract_pytest_counts(line)
                if extracted is not None:
                    last_summary_counts = extracted
    if last_summary_counts is not None:
        return last_summary_counts

    # 3. Check test_run event summaries for pytest counts
    for evt in events:
        if evt.type == EventType.TEST_RUN:
            extracted = _extract_pytest_counts(evt.summary)
            if extracted is not None:
                last_summary_counts = extracted
    if last_summary_counts is not None:
        return last_summary_counts

    # 4. Fallback: count individual PASSED / FAILED / ERROR lines in transcript
    if raw_transcript:
        per_line_run = 0
        per_line_passed = 0
        for line in raw_transcript.splitlines():
            match = _SINGLE_TEST_RESULT_RE.search(line)
            if match:
                per_line_run += 1
                if match.group(1).upper() == "PASSED":
                    per_line_passed += 1
        if per_line_run > 0:
            return per_line_run, per_line_passed

    # 5. Fallback: count test_run events containing pass/fail markers
    if events:
        ev_run = 0
        ev_passed = 0
        for evt in events:
            if evt.type == EventType.TEST_RUN:
                ev_run += 1
                if "pass" in evt.summary.lower() and "fail" not in evt.summary.lower():
                    ev_passed += 1
        if ev_run > 0:
            return ev_run, ev_passed

    return 0, 0


def compute_checkpoint_facts(
    *,
    checkpoint_id: str,
    session_id: str,
    raw_diff: str,
    raw_transcript: str,
    events: list[EventRecord],
) -> FactsRecord:
    """Compute exact deterministic metrics for a single checkpoint."""
    lines_changed, files_touched = compute_diff_metrics(raw_diff)
    tests_run, tests_passed = compute_test_metrics(raw_transcript, events)
    tests_passed = max(0, min(tests_passed, tests_run))
    accepted_without_test = bool(lines_changed > 0 and tests_run == 0)

    return FactsRecord(
        checkpoint_id=checkpoint_id,
        session_id=session_id,
        tests_run=tests_run,
        tests_passed=tests_passed,
        lines_changed=lines_changed,
        files_touched=files_touched,
        accepted_without_test=accepted_without_test,
    )


def aggregate_session_facts(facts_list: list[FactsRecord]) -> AggregateFacts:
    """Roll up per-checkpoint facts for the Interviewer dashboard summary."""
    if not facts_list:
        return AggregateFacts(
            total_checkpoints=0,
            total_tests_run=0,
            total_tests_passed=0,
            total_lines_changed=0,
            total_files_touched=0,
            any_accepted_without_test=False,
            latest_tests_run=0,
            latest_tests_passed=0,
        )

    latest = facts_list[-1]
    return AggregateFacts(
        total_checkpoints=len(facts_list),
        total_tests_run=sum(f.tests_run for f in facts_list),
        total_tests_passed=sum(f.tests_passed for f in facts_list),
        total_lines_changed=sum(f.lines_changed for f in facts_list),
        total_files_touched=max(f.files_touched for f in facts_list),
        any_accepted_without_test=any(f.accepted_without_test for f in facts_list),
        latest_tests_run=latest.tests_run,
        latest_tests_passed=latest.tests_passed,
    )
