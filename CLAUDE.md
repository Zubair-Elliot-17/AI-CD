# AI-CD

AI text detector. `frontend/` is the live site (model runs in the browser); `backend/` is an optional API plus the benchmark.

## Commands

```bash
# backend/
uv sync
uv run pytest && uv run ruff check . && uv run ruff format --check .
uv run uvicorn app.main:app --reload
PYTHONPATH=. uv run python ../scripts/parity_fixture.py   # rewrites frontend/src/lib/engine/parity.json

# frontend/ (Node 24)
npm ci
npm run lint && npm test && npm run build
npm run dev
```

## Rules

- The pipeline exists twice: `backend/app/` and `frontend/src/lib/engine/`. Change both together, then regenerate the parity fixture. CI fails on a stale fixture.
- PDF line unwrapping (`unwrap_lines` in `app/files.py`) is mirrored by the frontend but not covered by the fixture: change both and their tests.
- Thresholds come from `eval/calibrate.py` (`calibration.json` for Python, `calibration_q8.json` for the browser). Don't hand-edit them.
- `main` is protected: change it through a pull request.

## Eval data

`backend/eval/data/` is gitignored: datasets (`uv run --group eval python -m eval.build`, ~250 MB; the persuasion set is CC BY-NC-SA, so never commit its texts), the 8-bit model and the 2025 checkpoint. Published numbers live in `backend/eval/*.json`; `uv run python -m eval.ci` prints their confidence intervals.
