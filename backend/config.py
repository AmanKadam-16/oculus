"""Typed application configuration and structured logging setup."""

from __future__ import annotations

import logging
import sys
from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables and optional .env file."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    gemini_api_key: str = Field(default="")
    neon_model: str = Field(default="gemini-4-neon")
    carbon_model: str = Field(default="gemini-4-carbon")
    database_url: str = Field(default="")
    database_url_unpooled: str = Field(default="")
    db_path: str = Field(default="interview_platform.db")
    log_level: str = Field(default="INFO")
    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:8080",
        ]
    )

    @property
    def effective_db_target(self) -> str:
        """Return Neon Postgres DATABASE_URL if configured, else local SQLite DB_PATH."""
        return (
            self.database_url.strip()
            or self.database_url_unpooled.strip()
            or self.db_path
        )

    @property
    def effective_ddl_target(self) -> str:
        """Prefer unpooled Postgres URL for schema initialization when both are provided."""
        return (
            self.database_url_unpooled.strip()
            or self.database_url.strip()
            or self.db_path
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()


def configure_logging(log_level: str | None = None) -> None:
    """Configure structured logging without raw print statements."""
    level_name = (log_level or get_settings().log_level).upper()
    level = getattr(logging, level_name, logging.INFO)
    root = logging.getLogger()
    if not root.handlers:
        handler = logging.StreamHandler(sys.stdout)
        formatter = logging.Formatter(
            fmt="%(asctime)s level=%(levelname)s logger=%(name)s msg=%(message)s",
            datefmt="%Y-%m-%dT%H:%M:%S",
        )
        handler.setFormatter(formatter)
        root.addHandler(handler)
    root.setLevel(level)
