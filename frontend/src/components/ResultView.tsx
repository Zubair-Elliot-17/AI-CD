// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import clsx from "clsx";
import { FileText, Info, ShieldAlert, Type } from "lucide-react";
import type { DetectResult } from "../lib/api";
import {
  headlineScore,
  pct,
  VERDICT_COPY,
  VERDICT_STYLES,
} from "../lib/format";
import { HighlightedText } from "./HighlightedText";

// One bar split between the two colours the highlights use: blue for human, orange for AI.
function Score({ value: raw, label }: { value: number; label: string }) {
  const value = Math.min(Math.max(raw, 0), 1);
  return (
    <div role="img" aria-label={`${pct(value)} ${label}`}>
      <p className="text-muted">
        <span className="text-3xl font-bold tabular-nums text-fg">{pct(value)}</span> {label}
      </p>
      <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-sm">
        <span className="bg-class-human" style={{ width: `${(1 - value) * 100}%` }} />
        <span className="flex-1 bg-class-ai" />
      </div>
      <p className="mt-1 flex justify-between text-sm text-muted">
        <span>Human</span>
        <span>AI</span>
      </p>
    </div>
  );
}

function TamperingNotice({
  invisible,
  homoglyphs,
}: {
  invisible: number;
  homoglyphs: number;
}) {
  const parts = [
    invisible > 0 &&
      `${invisible.toLocaleString()} invisible character${invisible === 1 ? "" : "s"}`,
    homoglyphs > 0 &&
      `${homoglyphs.toLocaleString()} look-alike letter${homoglyphs === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return (
    <section
      role="alert"
      className="flex gap-3 rounded-lg border border-ai/40 bg-ai-wash-soft p-4 text-sm"
    >
      <ShieldAlert className="mt-0.5 size-5 shrink-0 text-ai" />
      <div>
        <p className="font-semibold">Possible evasion attempt</p>
        <p className="mt-0.5 text-muted">
          This text contains {parts.join(" and ")}. These are a common trick for
          fooling AI detectors, so they were removed before scoring.
        </p>
      </div>
    </section>
  );
}

export function ResultView({ result }: { result: DetectResult }) {
  const copy = VERDICT_COPY[result.verdict];
  const style = VERDICT_STYLES[result.verdict];
  const scored = result.sentences.filter(
    (s) => s.ai_probability !== null,
  ).length;
  const modelName = result.model.split("/").pop();
  const mixed = result.verdict === "mixed";

  const tampering = result.tampering;

  return (
    <div className="space-y-4">
      {tampering && tampering.invisible_chars + tampering.homoglyphs > 0 && (
        <TamperingNotice
          invisible={tampering.invisible_chars}
          homoglyphs={tampering.homoglyphs}
        />
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section
          className="card min-w-0 space-y-4 p-5 lg:order-last"
          aria-labelledby="verdict"
        >
          <div>
            <h2 id="verdict" className={clsx("text-2xl font-bold", style.text)}>
              {copy.title}
            </h2>
            <p className="mt-1 text-muted">{copy.blurb}</p>
          </div>
          {/* A mixed document's overall score is misleading, so show how much of it reads as AI. */}
          <Score
            value={headlineScore(result)}
            label={mixed ? "of the text reads as AI" : "AI score"}
          />
          <p className="flex items-center gap-1.5 border-t border-line pt-3 text-sm text-muted">
            {result.source === "file" ? (
              <FileText className="size-4 shrink-0" />
            ) : (
              <Type className="size-4 shrink-0" />
            )}
            <span className="truncate">{result.filename ?? "Pasted text"}</span>
          </p>
          <details className="text-sm text-muted">
            <summary className="focus-ring w-fit cursor-pointer rounded">Details</summary>
            <p className="mt-1">
              {result.word_count.toLocaleString()} words, {scored} sentences scored in{" "}
              {(result.elapsed_ms / 1000).toFixed(1)}s. Model: {modelName}
            </p>
          </details>
        </section>

        <HighlightedText text={result.text} sentences={result.sentences} />
      </div>

      <p className="flex gap-2 text-sm text-muted">
        <Info className="mt-px size-4 shrink-0" />
        AI detectors can produce false positives, especially on short, formal or
        non-native English writing. Use this as one signal, never as proof of
        misconduct.
      </p>
    </div>
  );
}
