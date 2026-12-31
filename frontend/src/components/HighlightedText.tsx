// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import clsx from "clsx";
import { useState } from "react";
import type { SentenceResult } from "../lib/api";
import { pct, sentenceTone } from "../lib/format";

// Line style differs per tone, so colour is never the only cue. Human text is left unmarked.
const TONE_CLASS = {
  "ai-strong": "bg-ai-wash underline decoration-ai decoration-solid decoration-2 underline-offset-4",
  ai: "bg-ai-wash-soft underline decoration-ai decoration-dashed decoration-2 underline-offset-4",
  unsure: "bg-transparent underline decoration-muted decoration-dotted decoration-2 underline-offset-4",
  human: "bg-transparent",
  none: "bg-transparent",
} as const;

const LEGEND = [
  { tone: "ai-strong", label: "Very likely AI" },
  { tone: "ai", label: "Leans AI" },
  { tone: "unsure", label: "Unsure" },
] as const;

interface Props {
  text: string;
  sentences: SentenceResult[];
}

/** Renders the original text with each sentence shaded by its AI score. */
export function HighlightedText({ text, sentences }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const current = active === null ? null : sentences[active];

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  sentences.forEach((s, i) => {
    if (s.start > cursor) parts.push(text.slice(cursor, s.start));
    const tone = sentenceTone(s.ai_probability);
    const label =
      s.ai_probability === null
        ? "Too short to score"
        : `${pct(s.ai_probability)} likely AI`;
    parts.push(
      <mark
        key={i}
        tabIndex={0}
        title={label}
        aria-label={`Sentence ${i + 1}: ${label}`}
        data-tone={tone}
        onMouseEnter={() => setActive(i)}
        onFocus={() => setActive(i)}
        className={clsx(
          "rounded-sm px-0.5 py-px text-fg outline-none transition-shadow box-decoration-clone",
          TONE_CLASS[tone],
          active === i && "ring-2 ring-uv",
        )}
      >
        {text.slice(s.start, s.end)}
      </mark>,
    );
    cursor = s.end;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3 text-xs text-muted sm:px-7">
        {LEGEND.map(({ tone, label }) => (
          <span key={tone}>
            <span className={clsx("px-1 text-sm text-fg", TONE_CLASS[tone])}>{label}</span>
          </span>
        ))}
        <span>Unmarked text reads as human or is too short to score.</span>
        <span
          className="ml-auto min-h-4 font-medium text-fg"
          aria-live="polite"
        >
          {current
            ? current.ai_probability === null
              ? `Sentence ${active! + 1}: too short to score`
              : `Sentence ${active! + 1}: ${pct(current.ai_probability)} likely AI`
            : "Tap or hover a sentence for its score"}
        </span>
      </div>
      <div
        className="max-h-[32rem] overflow-y-auto whitespace-pre-wrap px-5 py-5 text-lg leading-8 text-fg sm:px-7"
        onMouseLeave={() => setActive(null)}
      >
        {parts}
      </div>
    </div>
  );
}
