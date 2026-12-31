// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { describe, expect, it } from "vitest";
import { unwrap } from "./files";

const long = "The committee met on Tuesday to talk about the new";

describe("unwrap (PDF line wraps)", () => {
  it("joins a long line that stops mid-sentence", () => {
    expect(unwrap(`${long}\nlibrary opening hours for the winter term.`)).toBe(`${long} library opening hours for the winter term.`);
    expect(unwrap(`${long} \n budget, which was late.`)).toBe(`${long} budget, which was late.`);
    // Three wrapped lines in a row join into one.
    expect(unwrap(`${long}\n${long}\nend.`)).toBe(`${long} ${long} end.`);
  });

  it.each([".", "!", "?", ":", '."', "?)", "!\u201d", ".]", ".\u2019"])("keeps the break after %s", (end) => {
    const text = `${long}${end}\nNext line.`;
    expect(unwrap(text)).toBe(text);
  });

  it("keeps headings, short lines and blank lines", () => {
    const heading = `Introduction\n${long}.`;
    expect(unwrap(heading)).toBe(heading);
    const paragraphs = `${long}\n\n${long}`;
    expect(unwrap(paragraphs)).toBe(paragraphs);
  });

  it("measures against the longest line at the 60% boundary", () => {
    const longest = "x".repeat(10) + ".";
    expect(unwrap(`${longest}\n1234567\nend`)).toBe(`${longest}\n1234567 end`);
    expect(unwrap(`${longest}\n123456\nend`)).toBe(`${longest}\n123456\nend`);
  });

  it("handles empty text", () => {
    expect(unwrap("")).toBe("");
  });
});
