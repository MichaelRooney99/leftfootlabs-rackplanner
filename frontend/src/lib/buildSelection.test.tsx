import { describe, it, expect } from "vitest";
import { BUILD_SELECTION_KEY, loadSelection, saveSelection, toggled } from "./buildSelection";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

describe("build selection", () => {
  it("round-trips through storage", () => {
    const storage = memoryStorage();
    saveSelection(new Set(["netgear-gs308e", "lenovo-thinkcentre-m920q"]), storage);
    expect(storage.data[BUILD_SELECTION_KEY]).toBe('["lenovo-thinkcentre-m920q","netgear-gs308e"]');
    expect(loadSelection(storage)).toEqual(new Set(["lenovo-thinkcentre-m920q", "netgear-gs308e"]));
  });

  it("starts empty when nothing has been saved", () => {
    expect(loadSelection(memoryStorage())).toEqual(new Set());
  });

  it("starts empty rather than breaking on corrupt or unexpected data", () => {
    expect(loadSelection(memoryStorage({ [BUILD_SELECTION_KEY]: "{not json" }))).toEqual(new Set());
    expect(loadSelection(memoryStorage({ [BUILD_SELECTION_KEY]: '{"a":1}' }))).toEqual(new Set());
    expect(loadSelection(memoryStorage({ [BUILD_SELECTION_KEY]: '["ok", 3, null]' }))).toEqual(new Set(["ok"]));
  });

  it("starts empty when storage itself throws (blocked or private mode)", () => {
    const throwing = {
      getItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(loadSelection(throwing)).toEqual(new Set());
    expect(() =>
      saveSelection(new Set(["x"]), {
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      })
    ).not.toThrow();
  });

  it("toggles without mutating the set it was given", () => {
    const start = new Set(["a"]);
    expect(toggled(start, "b")).toEqual(new Set(["a", "b"]));
    expect(toggled(start, "a")).toEqual(new Set());
    expect(start).toEqual(new Set(["a"]));
  });
});
