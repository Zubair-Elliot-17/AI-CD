# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

"""How often does the live detector catch models newer than the benchmark's?

Generates texts with local Ollama models, in the benchmark's domains and lengths, and scores
them the way the website does (8-bit model, its own cut-offs). Needs eval.build's test set.

Usage: python -m eval.newer_models generate
       python -m eval.newer_models score DIR  (DIR holds model_quantized.onnx)
"""

import argparse
import json
import random
import urllib.request
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

from app.analysis import Thresholds, analyse
from app.normalize import normalize
from eval.build import MAX_WORDS, MIN_WORDS, OUT, SEED
from eval.ci import wilson

ROOT = Path(__file__).parent
TEXTS = ROOT / "data/newer_models.jsonl"  # gitignored, and generation resumes from it
RESULTS = ROOT / "newer_models.json"
MODELS = ["qwen3.5:4b", "qwen3.5:9b"]
PER_MODEL = 100
OLLAMA = "http://localhost:11434/api/generate"

# {topic} is the opening of a human text from the same domain; {words} is that text's length.
PROMPTS = {
    "argument": "Write a persuasive argument of about {words} words taking a clear side on the "
    "topic raised by this opening: {topic}",
    "arxiv": "Write the abstract of a research paper, about {words} words, on the subject "
    "introduced here: {topic}",
    "outfox": "Write a student essay of about {words} words on the subject introduced here: "
    "{topic}",
    "peerread": "Write a peer review of about {words} words of a machine learning paper, "
    "responding to the same work as this review: {topic}",
    "reddit": "Answer this as a helpful forum reply of about {words} words. Subject: {topic}",
    "wikihow": "Write a how-to article of about {words} words on the task introduced here: {topic}",
    "wikipedia": "Write an encyclopedia article of about {words} words on the subject "
    "introduced here: {topic}",
}
SYSTEM = "Reply with the text only: no preamble, and do not quote the opening you are given."


def plan() -> list[dict]:
    """PER_MODEL prompts, with domains in the proportions of the benchmark's AI texts."""
    rows = [json.loads(line) for line in OUT.open(encoding="utf-8")]
    ai = Counter(r["domain"] for r in rows if r["kind"] == "ai")
    share = {d: PER_MODEL * n / ai.total() for d, n in ai.items()}
    quota = {d: int(s) for d, s in share.items()}
    for d in sorted(share, key=lambda d: quota[d] - share[d])[: PER_MODEL - sum(quota.values())]:
        quota[d] += 1
    rng = random.Random(SEED)
    jobs = []
    for domain, n in sorted(quota.items()):
        humans = [r for r in rows if r["kind"] == "human" and r["domain"] == domain]
        for i, row in enumerate(rng.sample(humans, len(humans))):
            words = row["text"].split()
            jobs.append(
                {
                    "domain": domain,
                    "rank": i,
                    "quota": n,
                    "prompt": PROMPTS[domain].format(
                        topic=" ".join(words[:25]), words=min(max(len(words), 80), 500)
                    ),
                }
            )
    return jobs


def ollama(model: str, prompt: str, seed: int) -> str:
    body = {
        "model": model,
        "prompt": prompt,
        "system": SYSTEM,
        "think": False,
        "stream": False,
        "options": {"seed": seed, "num_predict": 1400},
    }
    request = urllib.request.Request(
        OLLAMA, json.dumps(body).encode(), {"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=900) as response:
        reply = json.load(response)
    # A reply cut off by num_predict isn't a whole text.
    return reply["response"].strip() if reply.get("done_reason") == "stop" else ""


def load() -> list[dict]:
    if not TEXTS.exists():
        return []
    return [json.loads(line) for line in TEXTS.open(encoding="utf-8")]


def generate() -> None:
    jobs = plan()
    TEXTS.parent.mkdir(exist_ok=True)
    for model in MODELS:
        done = [r for r in load() if r["model"] == model]
        tried = {(r["domain"], r["rank"]) for r in done}
        kept = Counter(r["domain"] for r in done if r["text"])
        for job in jobs:
            domain = job["domain"]
            if kept[domain] >= job["quota"] or (domain, job["rank"]) in tried:
                continue
            text = ollama(model, job["prompt"], SEED + job["rank"])
            if not MIN_WORDS <= len(text.split()) <= MAX_WORDS:
                text = ""  # recorded as discarded, so a restart skips it
            record = {"model": model, "domain": domain, "rank": job["rank"], "text": text}
            with TEXTS.open("a", encoding="utf-8") as f:
                f.write(json.dumps(record, ensure_ascii=False) + "\n")
            kept[domain] += bool(text)
            print(f"{model} {sum(kept.values())}/{PER_MODEL} {domain}", flush=True)


def score(folder: Path) -> None:
    from eval.onnx_check import OnnxDetector

    tuned = json.loads((ROOT / "calibration_q8.json").read_text())["chosen"]["thresholds"]
    detector = OnnxDetector(folder, "model_quantized.onnx")
    records = load()
    report = {
        "generated": datetime.now(UTC).strftime("%Y-%m-%d"),
        "thresholds": tuned,
        "models": {},
    }
    for model in MODELS:
        texts = [r for r in records if r["model"] == model and r["text"]]
        if len(texts) != PER_MODEL:
            raise SystemExit(f"{model}: {len(texts)}/{PER_MODEL} texts, run generate first")
        items = []
        for r in texts:
            a = analyse(normalize(r["text"])[0], detector, Thresholds(**tuned))
            items.append(
                {
                    "domain": r["domain"],
                    "words": a.word_count,
                    "ai_probability": round(a.ai_probability, 4),
                    "verdict": a.verdict,
                }
            )
        counts = Counter(i["verdict"] for i in items)
        report["models"][model] = {
            "n": len(items),
            "discarded": sum(r["model"] == model and not r["text"] for r in records),
            "verdicts": {v: counts[v] for v in ("ai", "mixed", "human")},
            "called_ai_ci95": [round(x, 4) for x in wilson(counts["ai"], len(items))],
            "items": items,
        }
        print(model, report["models"][model]["verdicts"], flush=True)
    RESULTS.write_text(json.dumps(report, indent=2) + "\n")
    print(f"Wrote {RESULTS}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("step", choices=["generate", "score"])
    parser.add_argument("folder", type=Path, nargs="?")
    args = parser.parse_args()
    if args.step == "generate":
        generate()
    elif args.folder:
        score(args.folder)
    else:
        parser.error("score needs the model folder")


if __name__ == "__main__":
    main()
