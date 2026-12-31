// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FromWorker } from "./protocol";

class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((e: { data: FromWorker }) => void) | null = null;
  onerror: (() => void) | null = null;
  terminate = vi.fn();
  postMessage = vi.fn();
  constructor() {
    FakeWorker.all.push(this);
  }
  send(data: FromWorker) {
    this.onmessage!({ data });
  }
}

const load = async () => (await import("./index")).engine;
const friendly = "The model couldn't load. Check your connection and try again.";

describe("engine", () => {
  beforeEach(() => {
    vi.resetModules();
    FakeWorker.all = [];
    vi.stubGlobal("Worker", FakeWorker);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("rejects pending work when the worker crashes, then retries with a new one", async () => {
    const engine = await load();
    const scores = engine.predict(["a"]);
    const first = FakeWorker.all[0];
    first.onerror!();
    await expect(scores).rejects.toThrow(friendly);
    expect(engine.status).toEqual({ state: "error", message: friendly });
    expect(first.terminate).toHaveBeenCalled();

    const retry = engine.predict(["a"]);
    expect(FakeWorker.all).toHaveLength(2);
    FakeWorker.all[1].send({ type: "scores", id: 1, scores: [0.5] });
    await expect(retry).resolves.toEqual([0.5]);
  });

  it("hides the library's message when the model fails to load", async () => {
    const engine = await load();
    const scores = engine.predict(["a"]);
    FakeWorker.all[0].send({ type: "error", message: "TypeError: Failed to fetch" });
    await expect(scores).rejects.toThrow(friendly);
    expect(engine.status).toEqual({ state: "error", message: friendly });
    expect(FakeWorker.all[0].terminate).toHaveBeenCalled();
  });

  it("leaves a failed run as an ordinary error, so the API layer words it", async () => {
    const { engine, EngineError } = await import("./index");
    const scores = engine.predict(["a"]);
    FakeWorker.all[0].send({ type: "ready" });
    FakeWorker.all[0].send({ type: "error", id: 0, message: "RangeError: out of memory" });
    await expect(scores).rejects.toSatisfy((e) => !(e instanceof EngineError));
    expect(engine.status).toEqual({ state: "ready" });
  });

  it("reports batch progress and clears it when the scores arrive", async () => {
    const engine = await load();
    const scores = engine.predict(["a"]);
    FakeWorker.all[0].send({ type: "batch", done: 8, total: 20 });
    expect(engine.status).toEqual({ state: "ready", scored: { done: 8, total: 20 } });
    FakeWorker.all[0].send({ type: "scores", id: 0, scores: [0.5] });
    await scores;
    expect(engine.status).toEqual({ state: "ready" });
  });
});
