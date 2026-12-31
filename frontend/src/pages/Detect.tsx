// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import clsx from "clsx";
import { FileUp, X } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Link } from "react-router";
import { ResultView } from "../components/ResultView";
import { ModelStatus } from "../components/ModelStatus";
import { api, ApiError, type DetectResult } from "../lib/api";
import { countWords } from "../lib/format";
import { history } from "../lib/history";
import { SAMPLES } from "../lib/samples";
import { useModelStatus, warmModel } from "../lib/useModelStatus";

const ACCEPT = ".pdf,.docx,.txt,.md";

export default function Detect() {
  const { status, limits } = useModelStatus();

  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DetectResult | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const words = countWords(text);
  const tooLong = text.length > limits.max_chars;
  const canSubmit =
    !busy && (file !== null || (words >= limits.min_words && !tooLong));
  const downloading =
    status.state === "downloading" && status.total > 0
      ? `Downloading the model: ${Math.round(status.loaded / 1e6)} of ${Math.round(status.total / 1e6)} MB (once)`
      : null;
  const scored = status.state === "ready" ? status.scored : undefined;

  function attach(f: File | undefined) {
    if (!f || busy) return;
    setError(null);
    if (f.size > limits.max_file_bytes) {
      setError(
        `That file is too large. The limit is ${(limits.max_file_bytes / 1e6).toLocaleString()} MB.`,
      );
      return;
    }
    warmModel();
    setFile(f);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    attach(e.dataTransfer.files[0]);
  }

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await (file ? api.detectFile(file) : api.detectText(text));
      setResult(res);
      history.add(res);
      requestAnimationFrame(() => {
        resultRef.current?.scrollIntoView({ block: "start" });
        resultRef.current?.focus({ preventScroll: true });
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">
            Check writing for AI
          </h1>
          <p className="mt-1.5 text-muted">
            Paste text or drop in a document. Sentences that read as AI get marked.
          </p>
        </div>
        <ModelStatus status={status} />
      </div>

      <div
        className={clsx(
          "card relative overflow-hidden transition-colors",
          dragging && "border-fg bg-fg/[0.04]",
        )}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        {file ? (
          <div id="checker" tabIndex={-1} className="focus-ring flex min-h-64 scroll-mt-20 flex-col items-center justify-center gap-3 p-6 text-center">
            <FileUp className="size-10 text-muted" aria-hidden="true" />
            <div>
              <p className="font-medium">{file.name}</p>
              <p className="text-sm text-muted">
                {(file.size / 1000).toFixed(1)} KB
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFile(null)}
              disabled={busy}
              className="focus-ring inline-flex items-center gap-1 rounded-md active:scale-[0.97] transition-[transform,color,background-color] duration-150 ease-out px-3 py-1.5 text-sm text-muted hover:bg-fg/[0.07] hover:text-fg disabled:opacity-40"
            >
              <X className="size-4" aria-hidden="true" /> Remove file
            </button>
          </div>
        ) : (
          <textarea
            id="checker"
            value={text}
            onChange={(e) => setText(e.target.value)}
            readOnly={busy}
            onFocus={warmModel}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
            }}
            placeholder="Paste an essay, article or email here…"
            aria-label="Text to analyse"
            className={clsx(
              "block min-h-64 w-full scroll-mt-20 resize-y bg-transparent p-5 text-lg leading-8 outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-uv placeholder:text-muted sm:px-7",
              busy && "opacity-60",
            )}
          />
        )}

        {dragging && !busy && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-lg font-medium text-fg">
            Drop to upload
          </div>
        )}

        <div className="relative flex flex-wrap items-center gap-3 border-t border-line bg-surface px-4 py-3">
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => {
              attach(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={busy}
            className="focus-ring inline-flex items-center gap-1.5 rounded-md active:scale-[0.97] transition-[transform,color,background-color] duration-150 ease-out px-3 py-2 text-sm font-medium text-muted hover:bg-fg/[0.07] hover:text-fg disabled:opacity-40"
          >
            <FileUp className="size-4" aria-hidden="true" /> Upload file
          </button>
          {busy ? (
            <span className="flex min-w-0 flex-1 items-center gap-3 text-sm text-muted">
              <progress
                aria-label="Analysing"
                className="h-1.5 max-w-48 flex-1"
                value={scored?.done}
                max={scored?.total}
              />
              {downloading ?? <span role="status">{status.state === "downloading" ? "Loading the model…" : "Reading each sentence…"}</span>}
            </span>
          ) : (
            <>
              {!file && (
                <span
                  className={clsx(
                    "text-sm tabular-nums",
                    tooLong ? "text-danger" : "text-muted",
                  )}
                >
                  {tooLong
                    ? `Over the ${limits.max_chars.toLocaleString()} character limit (${text.length.toLocaleString()})`
                    : words > 0 && words < limits.min_words
                      ? `Needs at least ${limits.min_words} words`
                      : `${words.toLocaleString()} words, ${text.length.toLocaleString()}/${limits.max_chars.toLocaleString()} characters`}
                </span>
              )}
              {downloading && <span className="text-sm text-muted">{downloading}</span>}
            </>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={!canSubmit}
            className="focus-ring btn ml-auto text-sm"
          >
            {busy ? "Analysing…" : "Analyse"}
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Try:</span>
        {SAMPLES.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => {
              const typed = text.trim() && !SAMPLES.some((x) => x.text === text);
              if (typed && !confirm("Replace your text with the sample?")) return;
              warmModel();
              setFile(null);
              setText(s.text);
              setError(null);
            }}
            disabled={busy}
            className="focus-ring rounded-md border border-line-strong px-3 py-1 text-muted transition-[transform,color,border-color] duration-150 ease-out active:scale-[0.97] hover:border-fg hover:text-fg disabled:opacity-40"
          >
            {s.label}
          </button>
        ))}
      </div>

      <p className="mt-3 text-sm text-muted">
        Checked text is saved in this browser's{" "}
        <Link to="/history" className="focus-ring rounded underline">
          History
        </Link>
        .
      </p>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      )}

      <div ref={resultRef} tabIndex={-1} className="scroll-mt-20 pt-6 outline-none">
        {result && <ResultView result={result} />}
      </div>
    </div>
  );
}
