// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import html from "../index.html?raw";
import config from "../vercel.json";

const headers = Object.fromEntries(config.headers[0].headers.map((h) => [h.key, h.value]));

describe("vercel.json security headers", () => {
  it("allows the inline theme script by its current hash", () => {
    const inline = html.match(/<script>([\s\S]*?)<\/script>/)![1];
    const hash = createHash("sha256").update(inline).digest("base64");
    expect(headers["Content-Security-Policy"]).toContain(`'sha256-${hash}'`);
  });

  it("keeps cross-origin isolation and blocks framing and sniffing", () => {
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("no-referrer");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(headers["Cross-Origin-Embedder-Policy"]).toBe("require-corp");
  });
});
