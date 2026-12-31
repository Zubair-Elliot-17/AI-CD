# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import pytest
from fastapi.testclient import TestClient

from app import ratelimit
from app.config import Settings
from app.main import create_app

TEXT = {"text": "My grandmother grew tomatoes in old paint tins on the balcony every summer."}


@pytest.fixture
def limited(detector):
    with TestClient(create_app(Settings(rate_limit_per_minute=1), detector)) as c:
        yield c


def post(client, *forwarded):
    headers = [("X-Forwarded-For", value) for value in forwarded]
    return client.post("/api/detect", json=TEXT, headers=headers).status_code


def test_spoofed_forwarded_entries_do_not_reset_the_limit(limited):
    assert post(limited, "1.1.1.1, 9.9.9.9") == 200
    assert post(limited, "2.2.2.2, 9.9.9.9") == 429


def test_last_forwarded_header_wins(limited):
    assert post(limited, "1.1.1.1", "9.9.9.9") == 200
    assert post(limited, "2.2.2.2", "9.9.9.9") == 429


@pytest.mark.parametrize("header", ["", "  ", "1.1.1.1, "])
def test_empty_last_hop_falls_back_to_the_socket_address(limited, header):
    assert post(limited, header) == 200
    assert post(limited) == 429


def test_stale_keys_are_evicted(monkeypatch):
    now = 1000.0
    monkeypatch.setattr(ratelimit.time, "monotonic", lambda: now)
    limiter = ratelimit.RateLimiter(5)
    for i in range(100):
        limiter.allow(f"client-{i}")
    now += 30
    limiter.allow("recent")
    now += 31
    limiter.allow("new")
    assert set(limiter._hits) == {"recent", "new"}
