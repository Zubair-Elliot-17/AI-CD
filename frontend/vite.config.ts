/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

// Cross-origin isolation lets the in-browser model use several threads (matches vercel.json).
const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

// Emits sw.js with the names of this build's app shell, so it can be cached on the first visit.
const serviceWorker = (): Plugin => ({
  name: "service-worker",
  apply: "build",
  generateBundle(_, bundle) {
    const shell = Object.keys(bundle).filter((f) => /^assets\/(index-.*\.(js|css)|source-sans-3-latin-wght.*)$/.test(f));
    const source = readFileSync(new URL("./sw.js", import.meta.url), "utf8");
    this.emitFile({
      type: "asset",
      fileName: "sw.js",
      source: source.replace("= __SHELL__", `= ${JSON.stringify(["/", "/favicon.svg", ...shell.map((f) => `/${f}`)])}`),
    });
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
