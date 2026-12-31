// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { beforeEach, describe, expect, it, vi } from "vitest";
import { MODEL_REVISION, type ToWorker } from "./protocol";

const hf = vi.hoisted(() => ({
  tokenizer: vi.fn(),
  model: vi.fn(),
}));

vi.mock("@huggingface/transformers", () => ({
  env: { useWasmCache: true, backends: { onnx: { wasm: { wasmPaths: { mjs: "cdn.asyncify.mjs" } } } } },
  AutoTokenizer: { from_pretrained: hf.tokenizer },
  AutoModelForSequenceClassification: { from_pretrained: hf.model },
}));

const posted = vi.fn();
const send = (data: ToWorker) => (self.onmessage as unknown as (e: { data: ToWorker }) => Promise<void>)({ data });

describe("model worker", () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    self.postMessage = posted;
    hf.tokenizer.mockResolvedValue((texts: string[]) => texts.length);
    hf.model.mockResolvedValue(
      Object.assign(async (rows: number) => ({ logits: { dims: [rows, 2], data: new Float32Array(rows * 2) } }), { config: {} }),
    );
    await import("./worker");
  });

  it("loads the ONNX runtime from this site, not a CDN", async () => {
    const { env } = await import("@huggingface/transformers");
    const paths = env.backends.onnx.wasm!.wasmPaths as { mjs: string; wasm: string };
    expect(paths.mjs).toMatch(/ort-wasm-simd-threaded\.asyncify\.mjs/);
    expect(paths.wasm).toMatch(/ort-wasm-simd-threaded\.asyncify\.wasm/);
    expect(paths.mjs + paths.wasm).not.toContain("cdn");
    expect(env.useWasmCache).toBe(false);
  });

  it("requests every model file from the pinned commit", async () => {
    const { env } = await import("@huggingface/transformers");
    expect(env.remotePathTemplate).toBe(`{model}/resolve/${MODEL_REVISION}/`);
    await send({ type: "load" });
    // A revision option would key the cache by URL, which transformers' own existence check misses offline.
    expect(hf.tokenizer.mock.calls[0][1]?.revision).toBeUndefined();
    expect(hf.model.mock.calls[0][1]?.revision).toBeUndefined();
    expect(posted).toHaveBeenLastCalledWith({ type: "ready" });
  });

  it("reuses files cached before the pin instead of downloading them again", async () => {
    const base = "https://huggingface.co/ZubairElliot17/aicd-roberta-onnx/resolve";
    const store = new Map([
      [`${base}/main/onnx/model_quantized.onnx`, "weights"],
      ["https://huggingface.co/other/model/resolve/main/config.json", "other"],
    ]);
    vi.stubGlobal("caches", {
      open: async () => ({
        keys: async () => [...store.keys()].map((url) => ({ url })),
        match: async ({ url }: { url: string }) => store.get(url),
        put: async (url: string, body: string) => void store.set(url, body),
        delete: async ({ url }: { url: string }) => store.delete(url),
      }),
    });
    await send({ type: "load" });
    expect([...store]).toEqual([
      ["https://huggingface.co/other/model/resolve/main/config.json", "other"],
      [`${base}/${MODEL_REVISION}/onnx/model_quantized.onnx`, "weights"],
    ]);
    vi.unstubAllGlobals();
  });

  it("can load again after a failed download", async () => {
    hf.tokenizer.mockRejectedValueOnce(new Error("offline"));
    await send({ type: "predict", id: 0, texts: ["a"] });
    expect(posted).toHaveBeenLastCalledWith({ type: "error", id: 0, message: "offline" });
    await send({ type: "load" });
    expect(posted).toHaveBeenLastCalledWith({ type: "ready" });
  });

  it("reports progress after each batch of a long text only", async () => {
    await send({ type: "predict", id: 1, texts: Array(20).fill("a") });
    const batches = posted.mock.calls.map(([m]) => m).filter((m) => m.type === "batch");
    expect(batches).toEqual([8, 16, 20].map((done) => ({ type: "batch", done, total: 20 })));

    posted.mockClear();
    await send({ type: "predict", id: 2, texts: ["a"] });
    expect(posted.mock.calls.map(([m]) => m.type)).toEqual(["scores"]);
  });
});
