"""Deterministic parser for interview transcripts (JSONL/text) and unified git diffs."""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Callable
from typing import Any

from backend.schemas import EventRecord, EventType, TranscriptSegment

logger = logging.getLogger(__name__)

_ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-9;]*[a-zA-Z]")
_DIFF_GIT_RE = re.compile(r"^diff --git a/(.+?) b/(.+)$")
_DIFF_PLUS_FILE_RE = re.compile(r"^\+\+\+\s+(?:b/)?(.+)$")
_DIFF_MINUS_FILE_RE = re.compile(r"^---\s+(?:a/)?(.+)$")

_PROMPT_RE = re.compile(r"^(?:user|candidate|prompt|human)\s*:\s*(.+)$", re.IGNORECASE)
_AGENT_RE = re.compile(
    r"^(?:agent|assistant|gemini|claude|codex|ai)\s*:\s*(.+)$", re.IGNORECASE
)
_COMMAND_RE = re.compile(r"^(?:\$\s+|running\s*:\s*|cmd\s*:\s*)(.+)$", re.IGNORECASE)
_TEST_SUMMARY_RE = re.compile(
    r"(?:"
    r"=*\s*\d+\s+(?:passed|failed|error|errors|skipped).*|"
    r"PASS(?:ED)?\b.*|"
    r"FAIL(?:ED)?\b.*|"
    r"Tests:\s+\d+.*|"
    r"\bok\s+\S+\s+\d+\.\d+s\b.*"
    r")",
    re.IGNORECASE,
)


def strip_ansi(text: str) -> str:
    """Remove ANSI escape codes from terminal transcripts."""
    return _ANSI_ESCAPE_RE.sub("", text)


def _truncate(text: str, limit: int = 380) -> str:
    clean = " ".join(text.strip().split())
    if len(clean) <= limit:
        return clean
    return clean[: limit - 3] + "..."


def parse_diff_files(raw_diff: str) -> list[dict[str, Any]]:
    """Parse a unified git diff into per-file change summaries with line counts."""
    if not raw_diff or not raw_diff.strip():
        return []

    files: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None

    def _flush() -> None:
        nonlocal current
        if current is not None:
            current["diff_excerpt"] = "\n".join(current.pop("_lines"))[:4000]
            files.append(current)
            current = None

    for line in raw_diff.splitlines():
        git_match = _DIFF_GIT_RE.match(line)
        if git_match:
            _flush()
            path = git_match.group(2) if git_match.group(2) != "/dev/null" else git_match.group(1)
            current = {
                "path": path,
                "added": 0,
                "removed": 0,
                "_lines": [line],
            }
            continue

        plus_match = _DIFF_PLUS_FILE_RE.match(line)
        if plus_match:
            target = plus_match.group(1).strip()
            if current is None and target != "/dev/null":
                current = {"path": target, "added": 0, "removed": 0, "_lines": [line]}
                continue
            if current is not None:
                if target != "/dev/null":
                    current["path"] = target
                current["_lines"].append(line)
                continue

        minus_match = _DIFF_MINUS_FILE_RE.match(line)
        if minus_match:
            target = minus_match.group(1).strip()
            if current is None and target != "/dev/null":
                current = {"path": target, "added": 0, "removed": 0, "_lines": [line]}
                continue
            if current is not None:
                current["_lines"].append(line)
                continue

        if current is not None:
            current["_lines"].append(line)
            if line.startswith("+") and not line.startswith("+++"):
                current["added"] += 1
            elif line.startswith("-") and not line.startswith("---"):
                current["removed"] += 1

    _flush()
    return files


def _try_parse_json_entry(raw_obj: dict[str, Any]) -> tuple[EventType, str, dict[str, Any]] | None:
    raw_type = str(raw_obj.get("type", "")).strip().lower()
    type_map = {
        "prompt": EventType.PROMPT,
        "user": EventType.PROMPT,
        "agent_action": EventType.AGENT_ACTION,
        "agent": EventType.AGENT_ACTION,
        "assistant": EventType.AGENT_ACTION,
        "file_change": EventType.FILE_CHANGE,
        "command": EventType.COMMAND,
        "test_run": EventType.TEST_RUN,
        "test": EventType.TEST_RUN,
    }
    evt_type = type_map.get(raw_type)
    if evt_type is None:
        return None
    summary_raw = (
        raw_obj.get("summary")
        or raw_obj.get("text")
        or raw_obj.get("content")
        or raw_obj.get("command")
        or raw_obj.get("message")
        or raw_type
    )
    payload = {k: v for k, v in raw_obj.items() if k not in {"type"}}
    return evt_type, _truncate(str(summary_raw)), payload


def _parse_transcript_lines(raw_transcript: str) -> list[tuple[EventType, str, dict[str, Any]]]:
    cleaned = strip_ansi(raw_transcript).strip()
    if not cleaned:
        return []

    # Case 1: whole payload is a JSON array of event objects
    if cleaned.startswith("["):
        try:
            data = json.loads(cleaned)
            if isinstance(data, list):
                parsed_array: list[tuple[EventType, str, dict[str, Any]]] = []
                for item in data:
                    if isinstance(item, dict):
                        entry = _try_parse_json_entry(item)
                        if entry is not None:
                            parsed_array.append(entry)
                if parsed_array:
                    return parsed_array
        except json.JSONDecodeError:
            pass

    parsed: list[tuple[EventType, str, dict[str, Any]]] = []
    for raw_line in cleaned.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        # Case 2: JSONL entry
        if line.startswith("{") and line.endswith("}"):
            try:
                obj = json.loads(line)
                if isinstance(obj, dict):
                    entry = _try_parse_json_entry(obj)
                    if entry is not None:
                        parsed.append(entry)
                        continue
            except json.JSONDecodeError:
                pass

        prompt_match = _PROMPT_RE.match(line)
        if prompt_match:
            parsed.append(
                (EventType.PROMPT, _truncate(prompt_match.group(1)), {"raw": line})
            )
            continue

        if line.startswith("> ") and len(line) > 2:
            parsed.append(
                (EventType.PROMPT, _truncate(line[2:]), {"raw": line})
            )
            continue

        agent_match = _AGENT_RE.match(line)
        if agent_match:
            parsed.append(
                (EventType.AGENT_ACTION, _truncate(agent_match.group(1)), {"raw": line})
            )
            continue

        if line.lower().startswith(("applying edit", "updated ", "edited ", "created file")):
            parsed.append(
                (EventType.AGENT_ACTION, _truncate(line), {"raw": line})
            )
            continue

        cmd_match = _COMMAND_RE.match(line)
        if cmd_match:
            cmd = cmd_match.group(1).strip()
            parsed.append((EventType.COMMAND, _truncate(f"$ {cmd}"), {"command": cmd}))
            continue

        if _TEST_SUMMARY_RE.match(line) and (
            "passed" in line.lower()
            or "failed" in line.lower()
            or "error" in line.lower()
            or line.lower().startswith("tests:")
            or re.match(r"^ok\s+\S+\s+\d+\.\d+s", line, re.IGNORECASE)
        ):
            parsed.append((EventType.TEST_RUN, _truncate(line), {"raw": line}))
            continue

        if re.match(r"^(?:pytest|npm test|go test|git )\b", line, re.IGNORECASE):
            parsed.append((EventType.COMMAND, _truncate(line), {"command": line}))
            continue

    return parsed


def parse_checkpoint_events(
    *,
    session_id: str,
    checkpoint_id: str,
    raw_transcript: str,
    raw_diff: str,
    start_seq: int = 0,
    fallback_segmenter: Callable[[str], list[TranscriptSegment]] | None = None,
) -> list[EventRecord]:
    """Deterministically parse transcript and diff into sequential evt_XXX records.

    If raw_transcript is non-empty and deterministic parsing yields 0 transcript events,
    calls fallback_segmenter (when provided) to segment unstructured text.
    """
    transcript_entries = _parse_transcript_lines(raw_transcript)

    if not transcript_entries and raw_transcript and raw_transcript.strip():
        if fallback_segmenter is not None:
            try:
                segments = fallback_segmenter(strip_ansi(raw_transcript))
                for seg in segments:
                    transcript_entries.append(
                        (
                            seg.type,
                            _truncate(seg.summary),
                            {"detail": seg.detail, "source": "llm_fallback"},
                        )
                    )
            except Exception as exc:
                logger.warning(
                    "Fallback segmenter failed session_id=%s checkpoint_id=%s err=%s",
                    session_id,
                    checkpoint_id,
                    exc,
                )
        if not transcript_entries:
            # Preserve unstructured transcript deterministically so citations still have an anchor.
            first_line = _truncate(strip_ansi(raw_transcript).strip())
            transcript_entries.append(
                (
                    EventType.AGENT_ACTION,
                    first_line or "Captured unstructured transcript",
                    {"raw": strip_ansi(raw_transcript)[:4000], "source": "raw_fallback"},
                )
            )

    diff_files = parse_diff_files(raw_diff)
    events: list[EventRecord] = []
    seq = start_seq

    for evt_type, summary, payload in transcript_entries:
        seq += 1
        events.append(
            EventRecord(
                id=f"evt_{seq:03d}",
                session_id=session_id,
                checkpoint_id=checkpoint_id,
                seq=seq,
                type=evt_type,
                summary=summary,
                payload=payload,
            )
        )

    for diff_info in diff_files:
        seq += 1
        added = diff_info["added"]
        removed = diff_info["removed"]
        path = diff_info["path"]
        events.append(
            EventRecord(
                id=f"evt_{seq:03d}",
                session_id=session_id,
                checkpoint_id=checkpoint_id,
                seq=seq,
                type=EventType.FILE_CHANGE,
                summary=_truncate(f"Modified {path} (+{added}/-{removed} lines)"),
                payload=diff_info,
            )
        )

    return events
