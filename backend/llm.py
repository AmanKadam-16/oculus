"""Typed wrapper around google-genai Interactions API for Gemini 4 structured JSON outputs."""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from typing import TypeVar

from pydantic import BaseModel, ValidationError

from backend.config import Settings, get_settings
from backend.prompts import (
    CARBON_SCORECARD_SYSTEM_PROMPT,
    NEON_QUESTIONS_SYSTEM_PROMPT,
    NEON_SEGMENT_SYSTEM_PROMPT,
    build_carbon_scorecard_prompt,
    build_neon_questions_prompt,
    build_neon_segment_prompt,
)
from backend.schemas import (
    EventRecord,
    FactsRecord,
    QuestionBatchOutput,
    QuestionRecord,
    ScorecardDraft,
    SessionMetadata,
    TranscriptSegment,
    TranscriptSegmentationOutput,
)

logger = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)


class LLMError(Exception):
    """Base typed exception for Gemini generation errors."""


class LLMConfigError(LLMError):
    """Raised when GEMINI_API_KEY is missing or client configuration fails."""


class LLMGenerationError(LLMError):
    """Raised when Gemini API call or structured JSON parsing fails."""


def call_structured_json(
    *,
    model: str,
    system_prompt: str,
    user_prompt: str,
    schema_cls: type[T],
    settings: Settings | None = None,
) -> T:
    """Call Gemini 4 via google-genai Interactions API and validate JSON into schema_cls."""
    cfg = settings or get_settings()
    if not cfg.gemini_api_key:
        raise LLMConfigError(
            "GEMINI_API_KEY is not configured. Events and deterministic facts were saved."
        )

    from google import genai

    start = time.perf_counter()
    try:
        client = genai.Client(api_key=cfg.gemini_api_key)
        interaction = client.interactions.create(
            model=model,
            input=user_prompt,
            system_instruction=system_prompt,
            store=False,
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": schema_cls.model_json_schema(),
            },
        )
        raw_text = getattr(interaction, "output_text", None)
        if not raw_text:
            raise LLMGenerationError(f"Empty response from model {model}")
        parsed = schema_cls.model_validate_json(raw_text)
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        logger.info(
            "Gemini structured call succeeded model=%s schema=%s latency_ms=%.1f",
            model,
            schema_cls.__name__,
            latency_ms,
        )
        return parsed
    except ValidationError as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        logger.warning(
            "Gemini JSON schema validation failed model=%s schema=%s latency_ms=%.1f err=%s",
            model,
            schema_cls.__name__,
            latency_ms,
            exc,
        )
        raise LLMGenerationError(f"Schema validation error: {exc}") from exc
    except LLMError:
        raise
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        logger.warning(
            "Gemini API call failed model=%s schema=%s latency_ms=%.1f err=%s",
            model,
            schema_cls.__name__,
            latency_ms,
            exc,
        )
        raise LLMGenerationError(f"Gemini request failed ({model}): {exc}") from exc


def default_generate_neon_questions(
    *,
    session: SessionMetadata,
    new_events: list[EventRecord],
    facts: FactsRecord,
    previous_questions: list[QuestionRecord],
    retry_hint: str | None = None,
) -> QuestionBatchOutput:
    """Invoke Gemini 4 Neon to generate 1-3 evidence-linked follow-up questions."""
    cfg = get_settings()
    prompt = build_neon_questions_prompt(
        session=session,
        new_events=new_events,
        facts=facts,
        previous_questions=previous_questions,
        retry_hint=retry_hint,
    )
    return call_structured_json(
        model=cfg.neon_model,
        system_prompt=NEON_QUESTIONS_SYSTEM_PROMPT,
        user_prompt=prompt,
        schema_cls=QuestionBatchOutput,
        settings=cfg,
    )


def default_segment_transcript(raw_transcript: str) -> list[TranscriptSegment]:
    """Fallback segmentation using Gemini 4 Neon for unstructured transcripts."""
    cfg = get_settings()
    if not cfg.gemini_api_key:
        return []
    prompt = build_neon_segment_prompt(raw_transcript)
    output = call_structured_json(
        model=cfg.neon_model,
        system_prompt=NEON_SEGMENT_SYSTEM_PROMPT,
        user_prompt=prompt,
        schema_cls=TranscriptSegmentationOutput,
        settings=cfg,
    )
    return output.events


def default_generate_carbon_scorecard(
    *,
    session: SessionMetadata,
    events: list[EventRecord],
    facts_list: list[FactsRecord],
    questions: list[QuestionRecord],
    retry_hint: str | None = None,
) -> ScorecardDraft:
    """Invoke Gemini 4 Carbon to draft an evidence-linked post-session scorecard."""
    cfg = get_settings()
    prompt = build_carbon_scorecard_prompt(
        session=session,
        events=events,
        facts_list=facts_list,
        questions=questions,
        retry_hint=retry_hint,
    )
    return call_structured_json(
        model=cfg.carbon_model,
        system_prompt=CARBON_SCORECARD_SYSTEM_PROMPT,
        user_prompt=prompt,
        schema_cls=ScorecardDraft,
        settings=cfg,
    )


# Injectable hooks for deterministic unit/API testing
generate_neon_questions_fn: Callable[..., QuestionBatchOutput] = default_generate_neon_questions
segment_transcript_fn: Callable[[str], list[TranscriptSegment]] = default_segment_transcript
generate_carbon_scorecard_fn: Callable[..., ScorecardDraft] = default_generate_carbon_scorecard
