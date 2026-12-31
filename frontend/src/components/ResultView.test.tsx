// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { result } from "../test/fixtures";
import { ResultView } from "./ResultView";

describe("ResultView", () => {
  it("warns when the text was tampered with", () => {
    render(<ResultView result={{ ...result, tampering: { invisible_chars: 12, homoglyphs: 1 } }} />);
    expect(screen.getByText("Possible evasion attempt")).toBeInTheDocument();
    expect(screen.getByText(/12 invisible characters and 1 look-alike letter\./)).toBeInTheDocument();
  });

  it("stays quiet for clean text and for history saved before the check existed", () => {
    const { rerender } = render(<ResultView result={{ ...result, tampering: { invisible_chars: 0, homoglyphs: 0 } }} />);
    expect(screen.queryByText("Possible evasion attempt")).not.toBeInTheDocument();
    rerender(<ResultView result={result} />);
    expect(screen.queryByText("Possible evasion attempt")).not.toBeInTheDocument();
  });
});

describe("mixed verdicts", () => {
  const sentence = (p: number) => ({ start: 0, end: 0, text: "", ai_probability: p });
  const mixed = { ...result, verdict: "mixed" as const, ai_probability: 0.81 };

  it("shows the AI score as unsure when the document score caused it", () => {
    render(<ResultView result={{ ...mixed, ai_sentence_share: 0, sentences: [sentence(0.6), sentence(0.7)] }} />);
    expect(screen.getByRole("heading", { name: "Unsure" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "81% AI score" })).toBeInTheDocument();
    expect(screen.queryByText(/of the text reads as AI|Check the marked/)).not.toBeInTheDocument();
  });

  it("shows the AI-leaning share when the sentences are split", () => {
    const sentences = Array.from({ length: 8 }, (_, i) => sentence(i < 4 ? 0.999 : 0.01));
    render(<ResultView result={{ ...mixed, ai_sentence_share: 0.5, sentences }} />);
    expect(screen.getByRole("heading", { name: "Mixed signals" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "50% of the text reads as AI" })).toBeInTheDocument();
  });
});
