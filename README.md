<div align="center">

<img src="frontend/public/favicon.svg" width="64" alt="" />

# AI Content Detector

**Paste text or upload a document and see, sentence by sentence, how likely it is to be AI-generated. The model runs entirely in your browser.**

[**Live demo**](https://aicd-nine.vercel.app) · [2025 version](https://aicd-2025.vercel.app) · [Benchmarks](https://aicd-nine.vercel.app/benchmarks) · [Model on Hugging Face](https://huggingface.co/ZubairElliot17/aicd-roberta-onnx) · [How it works](#how-it-works)

[![CI](https://github.com/Zubair-Elliot-17/AI-CD/actions/workflows/ci.yml/badge.svg)](https://github.com/Zubair-Elliot-17/AI-CD/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)

<img src="docs/screenshots/home.png" width="720" alt="AI-CD detector" />

<img src="docs/screenshots/detect.png" width="356" alt="Sentence-level result for a mixed document" /> <img src="docs/screenshots/benchmarks.png" width="356" alt="Benchmarks page" />

</div>

## Project overview and introduction

A short screen recording of the live site: load a mixed sample, watch it analyse, and read the verdict sentence by sentence.

<video src="https://github.com/Zubair-Elliot-17/AI-CD/raw/main/docs/demo.mp4" width="720" muted loop controls playsinline></video>

## Why this project matters

Schools and employers already use AI detectors to decide whether someone cheated. When a detector is wrong, a real person gets accused of something they didn't do, and most tools publish no evidence of how often that happens. This project treats that as the main engineering problem, not an afterthought.

- **It is measured, not asserted.** The accuracy figures come from a reproducible benchmark of 2,474 texts that the model never saw in training, from 11 different LLMs plus human writers in the same domains. The scripts and raw numbers are in [`backend/eval/`](backend/eval).
- **The measurements changed the product.** The benchmark exposed three real problems: a trivial character-swap attack that made the detector no better than a coin flip, verdict logic that called 63% of genuine human writing "mixed", and a persuasive-essay domain where 39% of human texts get flagged. The first two were fixed, and the third is published as a known limitation.
- **False accusations are the metric that matters most.** Verdict cut-offs are chosen to keep human writing called "AI" under 5% on a separate calibration set, and when unsure the app says "mixed" instead of guessing. On held-out data the live site calls 4.5% of human texts AI (95% interval 3.4% to 5.9%).
- **It costs nothing to run and keeps text private.** The model runs inside the visitor's browser, so there is no server bill, no cold start, and the text being checked is never uploaded.
- **It is built like production software.** Typed Python and TypeScript, automated tests, a test that keeps the Python and TypeScript pipelines identical, CI on every pull request, a protected `main` branch, and automatic deploys.

**Skills shown:** applied NLP (transformer inference, evaluation with AUROC and bootstrap confidence intervals, threshold calibration), adversarial robustness, model optimisation (ONNX export, 8-bit quantization), browser engineering (Web Workers, WebAssembly, cross-origin isolation), full-stack TypeScript/React and Python/FastAPI, and CI/CD.

## About

AI-CD started as our final-year **CSC3003S capstone at the University of Cape Town (2025)**, built by team JackBoys:

- **Meekaaeel Booley**
- **Mubashir Dawood**
- **Zubair Elliot**

**The 2025 capstone was a team project by the three students above. The 2026 rebuild (new model, in-browser inference, benchmark, evasion defence, calibration, FastAPI backend, React/TypeScript frontend, CI/CD and deployment) was done entirely by Zubair Elliot.**

**See the before and after:** the [2025 version](https://aicd-2025.vercel.app) (the original UI, archived) and the [2026 rebuild](https://aicd-nine.vercel.app) (live). The archived site runs the original frontend without its server, and its sample texts show the results the 2025 model actually gave. The disguised-AI sample, for example, fooled the 2025 model but is caught by the rebuild.

The original version used a fine-tuned ELECTRA model behind a Flask API on AWS EC2, with a React frontend on AWS Amplify. In 2026 the project was rebuilt:

| | 2025 capstone | 2026 rebuild |
|---|---|---|
| Model | ELECTRA, fine-tuned in [`ModelTrainer/`](ModelTrainer/fine_tuning.ipynb) | RoBERTa-base trained on modern LLM output ([Fakespot](https://huggingface.co/fakespot-ai/roberta-base-ai-text-detection-v1)) |
| Inference | Flask API on a server, one model call per sentence | In the browser: 8-bit ONNX model in a Web Worker, batched ([transformers.js](https://huggingface.co/docs/transformers.js)) |
| API | Flask, SQLite sessions, shared API key | FastAPI, stateless, typed schemas, rate limiting (optional; same pipeline) |
| Frontend | React + JS, MUI, Storybook | React 19 + TypeScript, Tailwind v4, dark mode |
| History | Stored on the server | Stored only in the user's browser |
| Hosting | EC2 + Amplify | Static site on Vercel, model weights on the Hugging Face Hub. No server to run or pay for |
| Quality | Manual testing | Pytest + Vitest, ruff + ESLint, GitHub Actions CI |
| Evaluation | Random split of the training data | Held-out public benchmark, attack tests, calibrated thresholds |

## Results

Both versions were scored on the same **2,474 texts** that neither was trained on: 1,400 from 11 LLMs (GPT-4o, GPT-4, Claude 1.3 to 3 Opus, Llama 3, Gemma 2, Mixtral) and 1,074 human texts from the same domains. Full charts are on the [Benchmarks page](https://aicd-nine.vercel.app/benchmarks), and the raw numbers are in [`backend/eval/results.json`](backend/eval/results.json).

| | 2025 capstone (ELECTRA) | 2026 model, no defence | **2026 rebuild** |
|---|---|---|---|
| AUROC, clean text | 0.902 [0.886–0.916] | 0.923 [0.911–0.935] | **0.923** [0.911–0.935] |
| AI caught when 1% of human text is flagged¹ | 22% | 38% | **38%** |
| AUROC, zero-width-space attack | 0.903 [0.887–0.916] | 0.755 [0.733–0.777] | **0.923** [0.911–0.935] |
| AUROC, look-alike letter attack | 0.835 [0.815–0.854] | 0.596 [0.571–0.621] | **0.923** [0.911–0.935] |
| Human texts flagged as AI² | 14% [12–16] | 10% [8–12] | **10%** [8–12]³ |

Brackets are 95% confidence intervals: bootstrap for AUROC, Wilson for rates ([`eval/ci.py`](backend/eval/ci.py) prints the rate intervals). The AUROC rows are the full-precision model.

1. Read off each model's ROC curve, so there is no interval for it here.
2. Classifier level: a document score of 0.95 or more, so the three columns compare like with like. The 0.95 cut-off was not tuned for ELECTRA; AUROC is the fairer way to compare the two models.
3. The live site does better than this: **4.5%** [3.4–5.9] of human texts get an AI verdict, using the 8-bit model with its own cut-offs, where unsure texts are called "mixed". The 2025 app had no equivalent, so don't read 14% → 4.5% as a like-for-like drop.

**The browser model.** The live site runs an 8-bit quantized copy of the model so it downloads 125 MB instead of 500 MB. Quantizing nudges scores up a little, so it gets its own verdict cut-offs, tuned the same way on the calibration set (`python -m eval.calibrate --onnx DIR`, [`calibration_q8.json`](backend/eval/calibration_q8.json)). [`eval/onnx_check.py`](backend/eval/onnx_check.py) re-scores the test set with it ([`onnx.json`](backend/eval/onnx.json)):

| | PyTorch (full precision) | 8-bit, original cut-offs | **8-bit, own cut-offs (live site)** |
|---|---|---|---|
| AUROC, clean text | 0.923 [0.911–0.935] | 0.922 [0.909–0.934] | **0.922** [0.909–0.934] |
| Human texts judged human (n=1,074) | 74% [71–76] | 70% [67–73] | **74%** [71–76] |
| Human texts called AI (n=1,074) | 6.9% [5.5–8.6] | 8.8% [7.3–10.7] | **4.5%** [3.4–5.9] |
| AI texts called AI (n=1,400) | 68% [66–71] | 70% [67–72] | **69%** [66–71] |
| Mixed documents called mixed (n=150) | 75% [67–81] | 80% [73–86] | **85%** [78–90] |

Three things came out of building the benchmark:

1. **The new model was easy to fool.** Hiding zero-width spaces in AI text, or swapping half its letters for identical-looking Cyrillic ones, dropped it to near chance (AUROC 0.60). The API now strips invisible characters and maps look-alikes back to Latin before scoring, which restores the clean-text score of 0.923, and it tells the user when it finds them.
2. **The verdict logic was miscalibrated.** The sentence-level "mixed" check called 63% of human writing mixed. Thresholds are now tuned by [`eval/calibrate.py`](backend/eval/calibrate.py) on a separate calibration set from a different data split. On the test set, human texts judged human went from 28% to 74%, and human texts called AI fell from 8.8% to 6.9%. The cost is that more AI text now gets the cautious "mixed" verdict (68% of AI text is called AI, down from 80%).
3. **Persuasive essays are the hardest case.** 39% [32–47] of the human-written persuasive essays are flagged by the classifier. They were written by crowdworkers in 2023, when many crowdworkers were already using LLMs, so some of those labels may be wrong. They're reported anyway.

Human texts flagged by the rebuilt model, by domain (classifier level, document score ≥ 0.95, full precision; 95% intervals):

| Domain | Human texts | Flagged as AI |
|---|---|---|
| Persuasive essays | 174 | 39% [32–47] |
| Peer reviews | 33 (small sample) | 12% [5–27] |
| Wikipedia | 186 | 7.5% [4.5–12] |
| WikiHow | 137 | 5.8% [3.0–11] |
| Reddit | 179 | 2.8% [1.2–6.4] |
| arXiv abstracts | 179 | 2.2% [0.9–5.6] |
| Student essays (OUTFOX) | 186 | 0.5% [0.1–3.0] |

The peer-review figure rests on 4 texts out of 33, so read it as "somewhere between low and a quarter", not as 12%.

### A small check on newer models

The benchmark's generators date from 2023 and 2024. As a spot check, two small Qwen models run locally in [Ollama](https://ollama.com) each wrote 100 texts, which were scored the way the website scores them (8-bit model, its own cut-offs).

| Generator | Texts | Called AI | Called mixed | Called human |
|---|---|---|---|---|
| Qwen 3.5 4B | 100 | 95% [89–98] | 5 | 0 |
| Qwen 3.5 9B | 100 | 94% [88–97] | 6 | 0 |

**Do not set these against the 69% above, or read them as "newer models are caught".** The texts are not comparable with the benchmark's: the prompts are ours, the topics come from the opening words of the benchmark's human texts, thinking mode was off, and nobody edited or paraphrased the output. It is one model family, in small sizes, and says nothing about current hosted models such as the latest GPT, Claude or Gemini. It also measures detection only, with no new human texts. Replies that were cut off or outside 60–600 words were discarded and replaced (18 for the 4B model, 7 for the 9B). The script and per-text scores are in [`eval/newer_models.py`](backend/eval/newer_models.py) and [`newer_models.json`](backend/eval/newer_models.json).

## Features

- **Sentence-level highlights.** Sentences that read as AI are marked. Tap or hover one to see its score.
- **Mixed-content detection.** A human essay with a pasted-in AI paragraph is flagged as *mixed* instead of being averaged away (85% [78–90] of such documents on the benchmark, with the live model).
- **Evasion detection.** Zero-width characters and Cyrillic/Greek look-alike letters are removed before scoring, and the result says how many were found.
- **Runs on your device.** The detector is an 8-bit ONNX export of the model (125 MB, cached after the first visit) running on WebAssembly in a Web Worker, multi-threaded thanks to cross-origin isolation. Text never leaves the browser, and there is no cold start.
- **File uploads.** PDF (pdf.js), DOCX (mammoth) and plain text, parsed in the browser.
- **Private.** Nothing is uploaded. History lives in `localStorage`.

## How it works

The pipeline is written twice and kept in step: in TypeScript for the browser ([`frontend/src/lib/engine/`](frontend/src/lib/engine)) and in Python for the API and the benchmark ([`backend/app/`](backend/app)). [`parity.test.ts`](frontend/src/lib/engine/parity.test.ts) replays outputs recorded from the Python code (normalisation, sentence splitting, markdown cleaning and verdicts) and fails if the two drift apart.

```mermaid
flowchart LR
    A[Text or file] --> B[Extract text<br/>pdf.js / mammoth]
    B --> N[Normalise<br/>strip invisible chars,<br/>fix look-alike letters]
    N --> C[Split into sentences<br/>with char offsets]
    C --> D[Sentence windows<br/>sentence ± 1 neighbour]
    C --> E[~300-word passages]
    D & E --> F[RoBERTa classifier<br/>8-bit ONNX, Web Worker]
    F --> G[Document score<br/>word-weighted passages]
    F --> H[Per-sentence scores]
    G & H --> I[Verdict: ai / mixed / human]
```

1. **Normalise.** Invisible characters are removed, the text is NFKC-normalised, and Cyrillic/Greek look-alikes inside Latin words are mapped back. Genuine Russian or Greek text is left alone.
2. **Split.** A regex splitter that knows about abbreviations (`Dr.`, `e.g.`, `U.S.`) produces sentence spans with character offsets, so highlights map back onto the original text exactly, line breaks included.
3. **Score.** Each sentence is scored together with its neighbours, because single short sentences are too noisy to classify alone. The text is also split into ~300-word passages (the model's sweet spot under its 512-token limit) for the document-level score.
4. **Classify.** Everything goes through the model in batches sorted by length, so little compute is spent on padding. In the browser a typical 70–250-word text takes about 1–2 seconds on a laptop.
5. **Verdict.** The document score sets the verdict: AI at or above one cut-off, human at or below another, mixed in between. If there are at least 8 scored sentences and the share of words in AI-leaning sentences falls inside a middle band, the verdict becomes **mixed**. The model's scores bunch up near 0 and 1, which is why the calibrated cut-offs sit high. The website and the API run different model precisions, so each has its own:

   | | Website (8-bit) | API and Python benchmark (full precision) |
   |---|---|---|
   | AI if document score | ≥ 0.99 | ≥ 0.95 |
   | Human if document score | ≤ 0.70 | ≤ 0.50 |
   | A sentence leans AI at | ≥ 0.95 | ≥ 0.99 |
   | Mixed if AI-leaning share is between | 30% and 70% | 35% and 65% |

   They are `BROWSER_THRESHOLDS` in [`analysis.ts`](frontend/src/lib/engine/analysis.ts) and `Thresholds` in [`analysis.py`](backend/app/analysis.py); a test checks both against the calibration results.

> AI detectors are probabilistic and produce false positives, especially on short, formal or non-native English writing. Treat results as one signal, never as proof.

## Running the model in the browser

The live site has no backend. The detector runs on the visitor's own machine, which needed three things: a model small enough to download, a runtime that can execute it in a web page, and proof that the smaller model still gives the same answers.

### Why quantize

The detector is RoBERTa-base, a transformer with about 125 million parameters. Stored normally, each parameter is a 32-bit floating-point number (4 bytes), so the weights alone are about **500 MB**. That is too much to ask a visitor to download before they can paste a paragraph, and it is a lot of memory for a phone browser tab.

**Quantization** stores each weight as an 8-bit integer (1 byte) instead, plus a scale factor per tensor that maps the integers back to approximately the original values. That cuts the model to **125 MB**, a quarter of the size. Integer matrix multiplication is also faster than floating-point on CPUs and in WebAssembly, which is where browser inference runs.

This project uses *dynamic* quantization (ONNX Runtime's `quantize_dynamic`, unsigned 8-bit weights). The weights are quantized once, ahead of time. The activations, the numbers that flow between layers for a particular input, are quantized on the fly for each input. That needs no calibration data and suits transformer models, whose activation ranges vary a lot from one input to the next.

### How it was built

1. **Export to ONNX.** The PyTorch model was converted with Hugging Face Optimum to ONNX, a framework-neutral model format that can run outside Python.
2. **Quantize.** ONNX Runtime turned the 500 MB fp32 file into the 125 MB 8-bit file. Both are published at [`ZubairElliot17/aicd-roberta-onnx`](https://huggingface.co/ZubairElliot17/aicd-roberta-onnx), so they are served from Hugging Face's CDN for free and cached by the browser after the first visit.
3. **Run it in a Web Worker.** [transformers.js](https://huggingface.co/docs/transformers.js) loads the model with ONNX Runtime Web (WebAssembly) in a [Web Worker](frontend/src/lib/engine/worker.ts), so the page stays responsive while it computes. Inputs are batched and sorted by length, as on the server, so little work is wasted on padding.
4. **Unlock multi-threading.** WebAssembly threads need `SharedArrayBuffer`, which browsers only allow on *cross-origin isolated* pages. [`vercel.json`](frontend/vercel.json) sends the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers that enable it, so inference can use every core. A typical text takes about 1 to 2 seconds on a laptop.
5. **Port the pipeline.** Sentence splitting, the anti-evasion normalisation, markdown cleaning and the verdict logic were rewritten in TypeScript ([`frontend/src/lib/engine/`](frontend/src/lib/engine)). A [parity test](frontend/src/lib/engine/parity.test.ts) replays outputs recorded from the Python code, so the two versions cannot quietly drift apart.

### What quantization cost, and the fix

Rounding every weight to one of 256 values introduces small errors. Rankings barely changed: AUROC was 0.922 against 0.923 at full precision, which is within the confidence interval. But the scores came out slightly higher on average, and the verdict cut-offs had been tuned on the full-precision model. On a 500-text sample about 1% of texts crossed the 0.95 "AI" line, and on the full test set the share of human writing called AI rose from 6.9% to **8.8%**. For a tool that might be used to accuse someone, that regression mattered.

The fix was to treat the 8-bit model as a model in its own right and **re-tune its cut-offs** with the same procedure and the same separate calibration set: `python -m eval.calibrate --onnx DIR`, which writes [`calibration_q8.json`](backend/eval/calibration_q8.json). The search keeps only settings that call at most 5% of the calibration set's human texts AI, then picks the one with the highest average accuracy across human, AI and mixed texts. The chosen cut-offs (AI at a document score of 0.99 or higher, human at 0.7 or lower, AI sentences at 0.95 or higher) were then checked once on the untouched test set:

| On the 2,474-text test set | Full precision | 8-bit, old cut-offs | **8-bit, own cut-offs (live)** |
|---|---|---|---|
| Human writing called AI | 6.9% | 8.8% | **4.5%** |
| Human writing judged human | 74% | 70% | **74%** |
| AI writing called AI | 68% | 70% | **69%** |

So the browser model ends up with fewer false accusations than the original, and it catches the same share of AI text. The FastAPI backend still runs the full-precision model with its own cut-offs. [`eval/onnx_check.py`](backend/eval/onnx_check.py) reproduces this table.

## Project structure

```
backend/          FastAPI service
  app/
    main.py       routes, CORS, rate limiting, app factory
    analysis.py   sentence splitting, scoring, verdict logic
    detector.py   Hugging Face model wrapper (swappable via a Protocol)
    normalize.py  evasion defence: invisible characters and look-alike letters
    files.py      PDF / DOCX / TXT extraction
    isolate.py    runs PDF / DOCX parsing in a killable child process
    limits.py     request body size cap
    ratelimit.py  per-client sliding window
  eval/           benchmark: dataset builder, attacks, runner, threshold calibration
  tests/          pytest suite (uses a fake detector, so no model download)
  Dockerfile      model weights baked in for fast cold starts
frontend/         React 19 + TypeScript + Tailwind v4 (Vite)
  src/pages/      Detect, Benchmarks, History
  src/lib/engine/ in-browser detector: normalise, split, Web Worker model, verdicts
  src/lib/        API client, localStorage history store
ModelTrainer/     original 2025 ELECTRA fine-tuning notebook
docs/             original 2025 capstone report
scripts/          parity fixture generator, Hugging Face Space deploy script
```

## Running locally

You'll need Node 24 (the version CI uses), plus [uv](https://docs.astral.sh/uv/) for the backend.

```bash
# Web app on http://localhost:5173. The model runs in the browser, so this is all you need.
cd frontend
npm install
npm run dev

# Optional: the API on http://127.0.0.1:8000 (docs at /docs). The first run downloads the ~500 MB model.
# Start the web app with VITE_API_URL=http://127.0.0.1:8000 to use it instead of the browser model.
cd backend
uv sync
uv run uvicorn app.main:app --reload
```

Tests and linting:

```bash
cd backend && uv run pytest && uv run ruff check . && uv run ruff format --check .
cd frontend && npm test && npm run lint && npm run build
```

### Reproducing the benchmark

The datasets are downloaded from Hugging Face rather than committed (the persuasion set is CC BY-NC-SA). The 2025 ELECTRA checkpoint is in the original repo's Git LFS history.

```bash
cd backend
uv run --group eval python -m eval.build       # test + calibration sets, ~250 MB download
uv run --group eval python -m eval.calibrate   # grid-search verdict thresholds (calibration set only)
uv run --group eval python -m eval.run --electra path/to/electra-checkpoint

# The browser's 8-bit model: tune its own cut-offs, then score the test set with it.
# DIR holds model_quantized.onnx and the tokenizer files from the Hugging Face repo.
uv run --group eval python -m eval.calibrate --onnx DIR
uv run --group eval python -m eval.onnx_check DIR

# Confidence intervals for the rates above.
uv run python -m eval.ci

# Newer local models (needs Ollama with qwen3.5:4b and qwen3.5:9b).
uv run --group eval python -m eval.newer_models generate
uv run --group eval python -m eval.newer_models score DIR
```

`eval.run` writes `eval/results.json` and the copy the Benchmarks page imports. It takes about 25 minutes on an M-series Mac.

### Configuration

Backend settings come from `AICD_*` environment variables (see [`backend/.env.example`](backend/.env.example)):

| Variable | Default | |
|---|---|---|
| `AICD_MODEL_ID` | `fakespot-ai/roberta-base-ai-text-detection-v1` | Any HF sequence classifier with an `AI` label |
| `AICD_MODEL_REVISION` | pinned commit of the default model | Empty for the latest; unset for any other model ID |
| `AICD_CORS_ORIGINS` | localhost dev ports | JSON list |
| `AICD_CORS_ORIGIN_REGEX` | none | e.g. `https://.*\.vercel\.app` |
| `AICD_RATE_LIMIT_PER_MINUTE` | `30` | Per client IP, `0` disables |
| `AICD_MAX_CHARS` | `50000` | |

The frontend reads `VITE_API_URL` at build time. Leave it unset to run the model in the browser. If you set it on a deploy, also add that origin to `connect-src` in `frontend/vercel.json`, or the browser blocks the requests.

## API

| Method | Path | Body | |
|---|---|---|---|
| `GET` | `/api/health` | | Model status and limits |
| `POST` | `/api/detect` | `{"text": "..."}` | Analyse text |
| `POST` | `/api/detect/file` | multipart `file` | Analyse a PDF / DOCX / TXT / MD |

Limits: at least 10 words and at most `AICD_MAX_CHARS` characters (400); a `text` field over 200,000 characters (422); files over 1 MB or request bodies over 1.5 MB (413); DOCX files that unzip to more than 20 MB, or more than 5 MB of XML (400); PDFs over 200 pages or with more than 5 MB of page content (400). PDF and DOCX files are parsed in a child process that is killed after 15 seconds (400) and, on Linux, capped at about 1 GB of extra memory; two are read at a time, and further uploads get 503 after waiting 5 seconds. The rate limit keys on the last `X-Forwarded-For` entry, which assumes one proxy in front of the API.

```bash
curl -X POST http://127.0.0.1:8000/api/detect \
  -H 'Content-Type: application/json' \
  -d '{"text": "Paste at least ten words of text here to see how the detector scores it."}'
```

## Continuous integration

Every pull request, and every push to `main`, runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml) on GitHub Actions. It has two jobs that run in parallel:

| Job | Step | What it catches |
|---|---|---|
| `backend` | `uv sync --locked` | Installs exactly the versions in `uv.lock`, and fails if the lockfile is out of date, so CI and local runs use identical dependencies. |
| | `ruff check` | Lint errors such as unused imports, undefined names and likely bugs. |
| | `ruff format --check` | Code that isn't formatted, so style never comes up in review. |
| | `pytest` | The API routes and limits, file parsing, rate limiting, sentence splitting, verdict logic, the evasion defence, and that the shipped cut-offs match the calibration results. |
| | parity fixture | Regenerates the recorded Python outputs and fails if the committed copy is stale. |
| `frontend` | `npm ci` | A clean install from `package-lock.json`. |
| | `npm run lint` | ESLint, including React hooks rules. |
| | `npm test` | Vitest tests, including the Python/TypeScript parity test and the full detect flow with the model mocked. |
| | `npm run build` | TypeScript type errors (`tsc -b`) and anything that would break the production bundle. |

Vercel also builds a **preview deployment** for every pull request, so a change can be tried in a real browser before it is merged.

**Why the tests use a fake model.** The pytest suite swaps in a fake detector with fixed scores, and the frontend tests mock the inference engine. CI therefore never downloads the 500 MB model, finishes in under a minute, and fails only when the *code* is wrong, not when the network is slow. Model quality is a separate question, answered by the benchmark scripts in [`backend/eval/`](backend/eval). They take 15 to 25 minutes, so they run by hand whenever the model or the cut-offs change, and their results are committed next to them.

**Why the parity test matters.** The detection pipeline exists twice, in Python for the API and benchmark and in TypeScript for the browser. If they drifted, the benchmark numbers in this README would describe a different system from the one on the website. [`scripts/parity_fixture.py`](scripts/parity_fixture.py) records Python's output for tricky inputs (abbreviations, homoglyphs, invisible characters, markdown), and CI fails if the TypeScript version gives a different answer for any of them.

**Branch protection.** `main` only changes through pull requests, and a pull request can only merge once both jobs pass on a branch that is up to date with `main`. The rule applies to admins too, and force-pushes and deleting `main` are blocked. Combined with Vercel's GitHub integration, which deploys `main` to production on every merge, the live site only ever runs code that has passed CI.

## Deployment

- **Web app:** a static site on Vercel (root directory `frontend/`). Merges to `main` deploy to production automatically, and pull requests get preview URLs. [`vercel.json`](frontend/vercel.json) sets the cross-origin isolation headers that let ONNX Runtime use several threads.
- **Model:** [`ZubairElliot17/aicd-roberta-onnx`](https://huggingface.co/ZubairElliot17/aicd-roberta-onnx) on the Hugging Face Hub, exported with Optimum and quantized with ONNX Runtime. [`eval/onnx_check.py`](backend/eval/onnx_check.py) re-scores the benchmark with it.
- **API (optional):** the backend's Dockerfile runs anywhere that takes a container. `scripts/deploy_space.py` and `deploy-backend.yml` push it to a Hugging Face Docker Space, which now needs a PRO account.

## Acknowledgements

- Benchmark data: [Anthropic/persuasion](https://huggingface.co/datasets/Anthropic/persuasion) (CC BY-NC-SA 4.0) and the [COLING 2025 MGT shared task](https://huggingface.co/datasets/Jinyan1/COLING_2025_MGT_en). Attacks follow [RAID](https://github.com/liamdugan/raid) (Dugan et al., 2024).
- Detection model: [fakespot-ai/roberta-base-ai-text-detection-v1](https://huggingface.co/fakespot-ai/roberta-base-ai-text-detection-v1) (Apache-2.0), from Mozilla's Fakespot team ([ApolloDFT](https://github.com/FakespotAILabs/ApolloDFT)).
- Built for CSC3003S at the University of Cape Town.

## Licence

All rights reserved by the authors; see [LICENSE](LICENSE). Third-party models, datasets and libraries keep their own licences.
