// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { beforeEach, describe, expect, it, vi } from "vitest";
import { result } from "../test/fixtures";
import { history } from "./history";

describe("history store", () => {
  beforeEach(() => history._reset());

  it("adds newest first, de-duplicates and persists", () => {
    history.add(result);
    history.add({ ...result, id: "second" });
    history.add(result);
    expect(history.list().map((e) => e.id)).toEqual(["abc-123", "second"]);

    history._reset();
    expect(history.list()).toHaveLength(2);
  });

  it("removes and clears", () => {
    history.add(result);
    history.add({ ...result, id: "second" });
    history.remove("second");
    expect(history.list().map((e) => e.id)).toEqual(["abc-123"]);
    history.clear();
    expect(history.list()).toEqual([]);
  });

  it("survives corrupt storage", () => {
    localStorage.setItem("aicd-history-v2", "{not json");
    expect(history.list()).toEqual([]);
  });

  it("keeps deleted texts gone after a reload", () => {
    history.add(result);
    history.remove(result.id);
    history._reset();
    expect(history.list()).toEqual([]);
    expect(localStorage.getItem("aicd-history-v2")).toBeNull();

    history.add(result);
    history.clear();
    history._reset();
    expect(history.list()).toEqual([]);
  });

  it("does not overwrite what another tab saved", () => {
    const other = { ...result, id: "other-tab", created_at: "2026-01-01T00:00:00.000Z" };
    history.add(result);
    localStorage.setItem("aicd-history-v2", JSON.stringify([other]));
    history.add({ ...result, id: "mine" });
    expect(history.list().map((e) => e.id)).toEqual(["mine", "other-tab"]);

    localStorage.setItem("aicd-history-v2", JSON.stringify([other, { ...other, id: "newer" }]));
    history.remove("other-tab");
    expect(history.list().map((e) => e.id)).toEqual(["newer"]);
  });

  it("keeps the in-memory list when storage is blocked", () => {
    const blocked = () => {
      throw new Error("SecurityError");
    };
    const spies = (["getItem", "setItem", "removeItem"] as const).map((m) =>
      vi.spyOn(Storage.prototype, m).mockImplementation(blocked),
    );
    history.add(result);
    history.add({ ...result, id: "second" });
    expect(history.list()).toHaveLength(2);
    history.clear();
    expect(history.list()).toEqual([]);
    spies.forEach((s) => s.mockRestore());
  });

  it("keeps the in-memory list when every write hits the quota", () => {
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    history.add(result);
    history.add({ ...result, id: "second" });
    expect(history.list().map((e) => e.id)).toEqual(["second", "abc-123"]);
    full.mockRestore();
    history.add({ ...result, id: "third" });
    history._reset();
    expect(history.list().map((e) => e.id)).toEqual(["third", "second", "abc-123"]);
  });
});
