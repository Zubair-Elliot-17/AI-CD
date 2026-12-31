# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MODEL_ID = "fakespot-ai/roberta-base-ai-text-detection-v1"
MODEL_REVISION = "f9cdb14d1f8b105f597d80fa7b56f20c6ea0e9db"


class Settings(BaseSettings):
    """Runtime settings, overridable with AICD_* environment variables."""

    model_config = SettingsConfigDict(env_prefix="AICD_", env_file=".env", extra="ignore")

    model_id: str = MODEL_ID
    model_revision: str | None = MODEL_REVISION
    batch_size: int = 16

    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
    ]
    cors_origin_regex: str | None = None

    min_words: int = 10
    max_chars: int = 50_000
    max_file_bytes: int = 1_000_000

    rate_limit_per_minute: int = 30

    @model_validator(mode="after")
    def _pin_only_the_default_model(self):
        if "model_revision" not in self.model_fields_set and self.model_id != MODEL_ID:
            self.model_revision = None
        self.model_revision = self.model_revision or None
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
