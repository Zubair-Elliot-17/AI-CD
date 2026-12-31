# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

from pathlib import Path

import pytest

from app.config import Settings

PINNED = "f9cdb14d1f8b105f597d80fa7b56f20c6ea0e9db"


@pytest.fixture(autouse=True)
def no_env(monkeypatch, tmp_path):
    for name in ("AICD_MODEL_ID", "AICD_MODEL_REVISION"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.chdir(tmp_path)  # no local .env


def test_the_default_model_is_pinned():
    assert Settings().model_revision == PINNED


def test_another_model_is_not_given_the_default_pin(monkeypatch):
    monkeypatch.setenv("AICD_MODEL_ID", "someone/else")
    assert Settings().model_revision is None
    monkeypatch.setenv("AICD_MODEL_REVISION", "abc123")
    assert Settings().model_revision == "abc123"


def test_an_empty_revision_means_latest(monkeypatch):
    monkeypatch.setenv("AICD_MODEL_REVISION", "")
    assert Settings().model_revision is None


def test_the_image_bakes_in_the_same_revision():
    dockerfile = (Path(__file__).parents[1] / "Dockerfile").read_text()
    assert f"ARG AICD_MODEL_REVISION={PINNED}\n" in dockerfile
    assert "revision=os.environ['AICD_MODEL_REVISION'] or None" in dockerfile
