// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { ACTIVE_THRESHOLDS, type DetectResult, type Verdict } from "./api";
import { verdictFor } from "./engine/analysis";

export const pct = (p: number) => `${Math.round(p * 100)}%`;

const VERDICT_COPY: Record<Verdict, { title: string; blurb: string }> = {
  ai: {
    title: "Likely AI-generated",
    blurb: "The writing has strong statistical signs of a language model.",
  },
  mixed: {
    title: "Mixed signals",
    blurb: "Some passages read as AI and others as human. Check the marked sentences.",
  },
  human: {
    title: "Likely human-written",
    blurb: "The writing looks like a person wrote it.",
  },
};

const UNSURE_COPY = {
  title: "Unsure",
  blurb: "The AI score falls between the human and AI cut-offs, so it can't be called either way.",
};

type Scored = Pick<DetectResult, "verdict" | "ai_probability" | "ai_sentence_share" | "sentences">;

/** A mixed verdict from split sentences. A score of 0 rules out the document score as the cause. */
export const isSplit = (r: Scored) => {
  const scored = r.sentences.filter((s) => s.ai_probability !== null).length;
  return r.verdict === "mixed" && verdictFor(0, r.ai_sentence_share, scored, ACTIVE_THRESHOLDS) === "mixed";
};

export const verdictCopy = (r: Scored) => (r.verdict === "mixed" && !isSplit(r) ? UNSURE_COPY : VERDICT_COPY[r.verdict]);

// Blue is human and orange is AI everywhere; a mixed verdict takes neither side.
export const VERDICT_STYLES: Record<Verdict, { text: string; badge: string }> = {
  ai: { text: "text-ai", badge: "bg-ai-wash-soft text-ai ring-ai/40" },
  mixed: { text: "text-fg", badge: "bg-unsure-wash text-fg ring-line-strong" },
  human: { text: "text-human", badge: "bg-human-wash/60 text-human ring-human/40" },
};

/**
 * Highlight bucket for one sentence's AI probability. Only "ai-strong" sentences count
 * towards the AI-leaning share, so its cut-off follows the active thresholds.
 */
export function sentenceTone(
  p: number | null,
  strong = ACTIVE_THRESHOLDS.sentence,
): "ai-strong" | "ai" | "unsure" | "human" | "none" {
  if (p === null) return "none";
  if (p >= strong) return "ai-strong";
  if (p >= 0.9) return "ai";
  if (p > 0.5) return "unsure";
  return "human";
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function countWords(text: string) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** The headline number: AI share of the text when its sentences are split, document score otherwise. */
export function headlineScore(r: Scored) {
  return isSplit(r) ? r.ai_sentence_share : r.ai_probability;
}
