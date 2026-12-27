import { describe, it, expect } from "vitest";
import {
  BUILD_SELECTION_KEY,
  SHELF_SELECTION_KEY,
  countSelected,
  loadSavedSelection,
  loadSelection,
  offeredCablingIds,
  offeredShelfIds,
  restored,
  saveSelection,
  toggled,
} from "./buildSelection";
import type { Keystone, Shelf } from "./api";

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

  it("counts the picked devices among the ones given, ignoring picks that aren't among them", () => {
    const devices = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(countSelected(devices, new Set(["a", "c", "elsewhere"]))).toBe(2);
    expect(countSelected(devices, new Set())).toBe(0);
  });

  it("undoing a clear brings back what was cleared and keeps anything picked since", () => {
    const cleared = new Set(["a", "b"]);
    const since = new Set(["b", "c"]);
    expect(restored(since, cleared)).toEqual(new Set(["a", "b", "c"]));
    expect(restored(new Set(), cleared)).toEqual(cleared);
    expect(cleared).toEqual(new Set(["a", "b"])); // not mutated
  });
});

describe("shelf selection", () => {
  const shelf = (id: string, isStandard: boolean, isRetired = false): Shelf => ({
    id,
    name: id,
    manufacturer: null,
    widthMm: 254,
    uHeight: 1,
    maxDepthMm: 100,
    maxWeightKg: null,
    usableWidthMm: 208,
    isStandard,
    isRetired,
    source: "curated",
    status: "approved",
  });
  const shelves = [shelf("tray-125", true), shelf("tray-200", true), shelf("old-mount", false, true)];

  it("tells 'never picked' (null) apart from 'picked nothing' (empty)", () => {
    expect(loadSavedSelection(memoryStorage(), SHELF_SELECTION_KEY)).toBeNull();
    expect(loadSavedSelection(memoryStorage({ [SHELF_SELECTION_KEY]: "[]" }), SHELF_SELECTION_KEY)).toEqual(new Set());
    expect(loadSavedSelection(memoryStorage({ [SHELF_SELECTION_KEY]: "{oops" }), SHELF_SELECTION_KEY)).toBeNull();
  });

  it("keeps shelves and devices under separate keys", () => {
    const storage = memoryStorage();
    saveSelection(new Set(["tray-125"]), storage, SHELF_SELECTION_KEY);
    expect(loadSelection(storage)).toEqual(new Set()); // devices untouched
    expect(loadSelection(storage, SHELF_SELECTION_KEY)).toEqual(new Set(["tray-125"]));
  });

  it("offers the standard shelves until something is picked", () => {
    expect(offeredShelfIds(null, shelves)).toEqual(new Set(["tray-125", "tray-200"]));
  });

  it("offers exactly what was picked once something is — including nothing", () => {
    expect(offeredShelfIds(new Set(["tray-200"]), shelves)).toEqual(new Set(["tray-200"]));
    expect(offeredShelfIds(new Set(), shelves)).toEqual(new Set());
  });

  it("never offers a retired shelf, even one picked before it was retired", () => {
    expect(offeredShelfIds(new Set(["old-mount", "tray-125"]), shelves)).toEqual(new Set(["tray-125"]));
  });
});

describe("cabling selection", () => {
  const part = (id: string) => ({ id, name: id, widthMm: 15, heightMm: 22.2, stackCount: 1 }) as Keystone;
  const parts = ["keystone-standard", "keystone-stacked-pair", "keystone-cable-clip", "keystone-cable-clip-pair", "keystone-blank", "cable-window-empty", "cable-window-clip", "cable-window-comb"].map(part);

  it("starts with both keystone jacks ticked, and none of the printed parts", () => {
    expect(offeredCablingIds(null, parts)).toEqual(new Set(["keystone-standard", "keystone-stacked-pair"]));
  });

  it("offers exactly what was picked once something is — including nothing", () => {
    expect(offeredCablingIds(new Set(["keystone-cable-clip"]), parts)).toEqual(new Set(["keystone-cable-clip"]));
    expect(offeredCablingIds(new Set(), parts)).toEqual(new Set());
  });
});
