"""Starter FastAPI repo for the seeded interview task.

Candidate goal:
  Add Pydantic request validation to POST /tasks (reject empty/whitespace-only
  titles and enforce priority 1..5) and add pytest coverage for valid and
  invalid payloads.
"""

from __future__ import annotations

from fastapi import FastAPI

app = FastAPI(title="Task Service Starter")

TASKS: list[dict[str, object]] = []


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/tasks")
def list_tasks() -> list[dict[str, object]]:
    return TASKS


@app.post("/tasks", status_code=201)
def create_task(payload: dict[str, object]) -> dict[str, object]:
    """TODO: Replace untyped dict with a validated Pydantic model."""
    TASKS.append(payload)
    return payload
