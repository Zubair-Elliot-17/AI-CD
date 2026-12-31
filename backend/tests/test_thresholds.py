# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

"""The shipped cut-offs must be the ones eval/calibrate.py chose."""

import json
import re
from dataclasses import asdict
from pathlib import Path

import pytest

from app.analysis import THRESHOLDS

ROOT = Path(__file__).parents[2]
TS = ROOT / "frontend/src/lib/engine/analysis.ts"


def chosen(name):
    return json.loads((ROOT / "backend/eval" / name).read_text())["chosen"]["thresholds"]


def browser(name):
    body = re.search(rf"export const {name} = \{{(.*?)\}};", TS.read_text(), re.DOTALL).group(1)
    return {key: float(value) for key, value in re.findall(r"(\w+):\s*([\d.]+)", body)}


def test_python_thresholds_match_the_calibration():
    assert asdict(THRESHOLDS) == chosen("calibration.json")


@pytest.mark.parametrize(
    ("constant", "calibration"),
    [("THRESHOLDS", "calibration.json"), ("BROWSER_THRESHOLDS", "calibration_q8.json")],
)
def test_browser_thresholds_match_the_calibration(constant, calibration):
    assert browser(constant) == chosen(calibration)
