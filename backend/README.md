# Backend

Optional FastAPI service that scores text with the full-precision model. The website does not need it.

```bash
uv sync
uv run uvicorn app.main:app --reload   # http://127.0.0.1:8000, docs at /docs
uv run pytest && uv run ruff check . && uv run ruff format --check .
```

Settings are `AICD_*` environment variables (see `.env.example`). Benchmark scripts are in `eval/`.
Routes and limits are described in the [main README](../README.md#api).
