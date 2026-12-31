/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

// Cross-origin isolation lets the in-browser model use several threads (matches vercel.json).
const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

// Emits sw.js with the names of this build's files: the shell is cached on the first visit, the rest once used.
const serviceWorker = (): Plugin => ({
  name: "service-worker",
  apply: "build",
  generateBundle(_, bundle) {
    const assets = Object.keys(bundle).filter((f) => f.startsWith("assets/")).map((f) => `/${f}`);
    const shell = assets.filter((f) => /^\/assets\/(index-.*\.(js|css)|source-sans-3-latin-wght.*)$/.test(f));
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
    // The favicon's name never changes, so its hash is what makes a new one update the worker.
    const favicon = createHash("sha256").update(read("./public/favicon.svg")).digest("hex").slice(0, 8);
    const source = read("./sw.js")
      .replace("= __SHELL__", `= ${JSON.stringify(["/", "/favicon.svg", ...shell])}`)
      .replace("= __ASSETS__", `= ${JSON.stringify(assets)}`);
    this.emitFile({ type: "asset", fileName: "sw.js", source: `${source}// favicon ${favicon}\n` });
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  server: { port: 5173, headers },
  preview: { headers },
  worker: { format: "es" },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
});
