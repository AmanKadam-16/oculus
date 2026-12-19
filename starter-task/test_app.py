"""Starter pytest file for the candidate task repo."""

from __future__ import annotations

from app import TASKS, app
from fastapi.testclient import TestClient

client = TestClient(app)


def setup_function() -> None:
    TASKS.clear()


def test_health() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_create_task_happy_path() -> None:
    res = client.post("/tasks", json={"title": "Ship MVP", "priority": 3})
    assert res.status_code == 201
    assert res.json()["title"] == "Ship MVP"
