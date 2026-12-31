# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import pytest

from eval.ci import rate, wilson


def test_wilson_matches_published_values():
    # 0/10 and 10/10 are the textbook cases: the interval stays inside [0, 1].
    assert wilson(0, 10) == pytest.approx((0.0, 0.2775), abs=1e-4)
    assert wilson(10, 10) == pytest.approx((0.7225, 1.0), abs=1e-4)
    assert wilson(5, 10) == pytest.approx((0.2366, 0.7634), abs=1e-4)


def test_small_samples_are_marked():
    assert "small" in rate(1, 33)
    assert "small" not in rate(1, 100)
