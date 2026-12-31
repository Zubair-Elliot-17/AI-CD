// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { beforeEach, describe, expect, it, vi } from "vitest";
import template from "../sw.js?raw";

type Handler = (event: Record<string, unknown>) => void;

const origin = "https://site.test";
const stores = new Map<string, Map<string, Response>>();
const keyOf = (k: string | { url: string }) => new URL(typeof k === "string" ? k : k.url, origin).pathname;
const cacheStorage = {
  keys: async () => [...stores.keys()],
  delete: async (name: string) => stores.delete(name),
  open: async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      addAll: async (urls: string[]) => urls.forEach((u) => store.set(u, new Response("shell " + u))),
      put: async (k: string | { url: string }, res: Response) => void store.set(keyOf(k), res),
    };
  },
  match: async (k: string | { url: string }, { cacheName }: { cacheName: string }) => stores.get(cacheName)?.get(keyOf(k))?.clone(),
};
const network = vi.fn();
const html = (body: string) => new Response(body, { headers: { "content-type": "text/html" } });

function install(shell: string[]) {
  const handlers: Record<string, Handler> = {};
  const self = {
    location: { origin },
    clients: { claim: async () => {} },
    skipWaiting: () => {},
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
  };
  new Function("self", "caches", "fetch", template.replace("__SHELL__", JSON.stringify(shell)))(self, cacheStorage, network);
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
  });

  it("prefers the network for pages and falls back to the cache offline", async () => {
    const sw = install(["/", "/assets/index-a.js"]);
    await sw.lifecycle();
    network.mockResolvedValueOnce(html("fresh"));
    expect(await sw.get("/history", "navigate")).toBe("fresh");
    network.mockRejectedValue(new TypeError("offline"));
    expect(await sw.get("/benchmarks", "navigate")).toBe("fresh");
    expect(await sw.get("/assets/index-a.js")).toBe("shell /assets/index-a.js");
  });

  it("caches hashed assets on first use, but never an HTML fallback", async () => {
    const sw = install(["/"]);
    await sw.lifecycle();
    network.mockImplementation(async () => new Response("code"));
    await sw.get("/assets/worker-a.js");
    expect(await sw.get("/assets/worker-a.js")).toBe("code");
    expect(network).toHaveBeenCalledTimes(1);

    network.mockImplementation(async () => html("index"));
    await sw.get("/assets/gone.js");
    await sw.get("/assets/gone.js");
    expect(network).toHaveBeenCalledTimes(3);
  });

  it("drops the previous build's cache but not the model's", async () => {
    await install(["/", "/assets/index-a.js"]).lifecycle();
    stores.set("transformers-cache", new Map());
    const [old] = [...stores.keys()];
    await install(["/", "/assets/index-b.js"]).lifecycle();
    expect([...stores.keys()]).toHaveLength(2);
    expect(stores.has("transformers-cache")).toBe(true);
    expect(stores.has(old)).toBe(false);
  });

  it("leaves requests it doesn't own to the browser", async () => {
    const sw = install(["/"]);
    expect(await sw.get("/api/health")).toBeUndefined();
    expect(network).not.toHaveBeenCalled();
  });
});
