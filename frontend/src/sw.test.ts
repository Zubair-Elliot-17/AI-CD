// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { beforeEach, describe, expect, it, vi } from "vitest";
import template from "../sw.js?raw";

type Handler = (event: Record<string, unknown>) => void;

const origin = "https://site.test";
const stores = new Map<string, Map<string, Response>>();
const keyOf = (k: string | { url: string }) => new URL(typeof k === "string" ? k : k.url, origin).pathname;
const cacheStorage = {
  open: async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      keys: async () => [...store.keys()].map((path) => ({ url: origin + path })),
      match: async (k: string | { url: string }) => store.get(keyOf(k))?.clone(),
      put: async (k: string | { url: string }, res: Response) => void store.set(keyOf(k), res),
      delete: async (k: string | { url: string }) => store.delete(keyOf(k)),
    };
  },
  match: async (k: string | { url: string }, { cacheName }: { cacheName: string }) => stores.get(cacheName)?.get(keyOf(k))?.clone(),
};
const network = vi.fn();
const html = (body: string) => new Response(body, { headers: { "content-type": "text/html" } });

/** The server: index.html for "/", otherwise the path as the body. */
const serve = async (path: string | { url: string }) => (keyOf(path) === "/" ? html("page") : new Response(keyOf(path)));
const cached = () => [...stores.get("aicd-shell")!.keys()].sort();

function install(shell: string[], assets = shell.filter((p) => p.startsWith("/assets/"))) {
  const handlers: Record<string, Handler> = {};
  const self = {
    location: { origin },
    clients: { claim: async () => {} },
    skipWaiting: () => {},
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
  };
  new Function("self", "caches", "fetch", template.replace("__SHELL__", JSON.stringify(shell)).replace("__ASSETS__", JSON.stringify(assets)))(self, cacheStorage, network);
  const waits: Promise<unknown>[] = [];
  const waitUntil = (p: Promise<unknown>) => void waits.push(p);
  return {
    async lifecycle() {
      for (const type of ["install", "activate"]) {
        handlers[type]({ waitUntil });
        await Promise.all(waits);
      }
    },
    async get(path: string, mode = "cors") {
      let response: Promise<Response> | undefined;
      handlers.fetch({ request: { url: origin + path, method: "GET", mode }, waitUntil, respondWith: (r: Promise<Response>) => (response = r) });
      const res = await response;
      await Promise.all(waits);
      return res && res.text();
    },
  };
}

describe("service worker", () => {
  beforeEach(() => {
    stores.clear();
    network.mockReset();
    network.mockImplementation(serve);
  });

  it("prefers the network for pages and falls back to the cache offline", async () => {
    const sw = install(["/", "/assets/index-aaaaaaaa.js"]);
    await sw.lifecycle();
    network.mockResolvedValueOnce(html("fresh"));
    expect(await sw.get("/history", "navigate")).toBe("fresh");
    network.mockRejectedValue(new TypeError("offline"));
    expect(await sw.get("/benchmarks", "navigate")).toBe("fresh");
    expect(await sw.get("/assets/index-aaaaaaaa.js")).toBe("/assets/index-aaaaaaaa.js");
  });

  it("caches hashed assets on first use, but never an HTML fallback", async () => {
    const sw = install(["/"]);
    await sw.lifecycle();
    network.mockClear();
    await sw.get("/assets/worker-aaaaaaaa.js");
    expect(await sw.get("/assets/worker-aaaaaaaa.js")).toBe("/assets/worker-aaaaaaaa.js");
    expect(network).toHaveBeenCalledTimes(1);

    network.mockImplementation(async () => html("index"));
    await sw.get("/assets/gone.js");
    await sw.get("/assets/gone.js");
    expect(network).toHaveBeenCalledTimes(3);
  });

  it("keeps the used assets offline across a deploy, and drops the replaced ones", async () => {
    const before = ["/assets/worker-aaaaaaaa.js", "/assets/ort-wasm-bbbbbbbb.wasm", "/assets/pdf-cccccccc.js"];
    const first = install(["/", "/assets/index-aaaaaaaa.js"], ["/assets/index-aaaaaaaa.js", ...before]);
    await first.lifecycle();
    await first.get(before[0]);
    await first.get(before[1]);
    stores.set("transformers-cache", new Map([["/model", new Response("weights")]]));

    // The worker changed, the runtime didn't, and the PDF parser was never used.
    const after = ["/assets/index-dddddddd.js", "/assets/worker-e-e_eeee.js", "/assets/ort-wasm-bbbbbbbb.wasm", "/assets/pdf-ffffffff.js"];
    network.mockClear();
    await install(["/", "/assets/index-dddddddd.js"], after).lifecycle();
    expect(cached()).toEqual(["/", ...after.slice(0, 3)].sort());
    expect(network).not.toHaveBeenCalledWith("/assets/ort-wasm-bbbbbbbb.wasm");
    expect(stores.get("transformers-cache")!.size).toBe(1);
  });

  it("fails the install rather than cache an HTML rewrite as a script", async () => {
    await install(["/", "/assets/index-aaaaaaaa.js"]).lifecycle();
    const good = cached();
    network.mockImplementation(async () => html("index"));
    await expect(install(["/", "/assets/index-bbbbbbbb.js"]).lifecycle()).rejects.toThrow("index-bbbbbbbb");
    expect(cached()).toEqual(good);
  });

  it("leaves requests it doesn't own to the browser", async () => {
    const sw = install(["/"]);
    expect(await sw.get("/api/health")).toBeUndefined();
    expect(network).not.toHaveBeenCalled();
  });
});
