# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

"""95% confidence intervals for the rates in the README. Usage: python -m eval.ci"""

import json
from math import sqrt
from pathlib import Path

ROOT = Path(__file__).parent
SMALL_N = 100  # below this a rate is too noisy to read much into
Z = 1.959964


def wilson(k: int, n: int) -> tuple[float, float]:
    """Wilson score interval for k successes in n trials."""
    centre = (k + Z**2 / 2) / (n + Z**2)
    half = Z * sqrt(k * (n - k) / n + Z**2 / 4) / (n + Z**2)
    return max(0.0, centre - half), min(1.0, centre + half)


def rate(k: int, n: int) -> str:
    low, high = wilson(k, n)
    return f"{k / n:.1%} [{low:.1%}, {high:.1%}] (n={n}{', small' if n < SMALL_N else ''})"


def main() -> None:
    results = json.loads((ROOT / "results.json").read_text())
    onnx = json.loads((ROOT / "onnx.json").read_text())
    human, ai = results["dataset"]["human"], results["dataset"]["ai"]

    for name, system in results["systems"].items():
        clean = system["conditions"]["clean"]
        print(f"\n{name}: AUROC {clean['auroc']} {clean['auroc_ci']} (bootstrap)")
        print(f"  human flagged at 0.95  {rate(round(clean['fpr'] * human), human)}")
        for domain, d in system["human_fpr_by_domain"].items():
            print(f"    {domain:10} {rate(round(d['fpr'] * d['n']), d['n'])}")

    verdicts = {
        "PyTorch": onnx["pytorch"]["verdicts"],
        "8-bit, original cut-offs": onnx["onnx_q8"]["verdicts"],
        "8-bit, own cut-offs (live)": onnx["onnx_q8"]["verdicts_tuned"],
    }
    for label, counts in verdicts.items():
        print(f"\n{label}")
        for title, kind, verdict in (
            ("human judged human", "human", "human"),
            ("human called AI", "human", "ai"),
            ("AI called AI", "ai", "ai"),
            ("mixed called mixed", "mixed", "mixed"),
        ):
            total = sum(counts[kind].values())
            assert kind == "mixed" or total == {"human": human, "ai": ai}[kind]
            print(f"  {title:20} {rate(counts[kind][verdict], total)}")


if __name__ == "__main__":
    main()
