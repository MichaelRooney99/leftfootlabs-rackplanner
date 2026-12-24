import { describe, it, expect } from "vitest";
import { categoryTotals, formatWatts, powerSegments, powerSummary } from "./power";
import type { Device, DeviceCategory, PlacedShelf } from "./api";

const device = (id: string, wattage: number, category: DeviceCategory = "misc"): Device => ({
  id,
  name: id.toUpperCase(),
  manufacturer: null,
  productLine: null,
  uHeight: 1,
  depthMm: 100,
  weightKg: 1,
  wattage,
  widthMm: 100,
  heightMm: 30,
  source: "curated",
  status: "approved",
  isKitItem: false,
  sourceUrl: null,
  category,
  board: null,
});
const catalog = (...devices: Device[]) => new Map(devices.map((d) => [d.id, d]));
const shelf = (startU: number, ...ids: string[]): PlacedShelf => ({
  shelfId: "tray",
  startU,
  placedDevices: ids.map((deviceId, i) => ({ deviceId, xPositionMm: i * 50 })),
  placedKeystones: [{ keystoneId: "keystone-standard", xPositionMm: 180 }],
});

describe("powerSummary", () => {
  it("adds up every device on every shelf, counting repeats", () => {
    const summary = powerSummary([shelf(1, "pc", "switch"), shelf(2, "pc")], catalog(device("pc", 35), device("switch", 8)));
    expect(summary.totalWatts).toBe(78);
    expect(summary.deviceCount).toBe(3);
    expect(summary.lines.map((l) => [l.deviceId, l.quantity, l.wattsEach, l.watts])).toEqual([
      ["pc", 2, 35, 70],
      ["switch", 1, 8, 8],
    ]);
  });

  it("lists the biggest draw first, by the line's total and not the single device", () => {
    const summary = powerSummary([shelf(1, "pc", "pi", "pi", "pi")], catalog(device("pc", 35), device("pi", 27)));
    expect(summary.lines.map((l) => l.deviceId)).toEqual(["pi", "pc"]);
  });

  it("is zero for an empty rack, and skips a device that's no longer in the catalog", () => {
    expect(powerSummary([], catalog())).toEqual({ totalWatts: 0, deviceCount: 0, lines: [] });
    expect(powerSummary([shelf(1, "gone", "pc")], catalog(device("pc", 35))).totalWatts).toBe(35);
  });
});

describe("powerSegments", () => {
  const mixed = powerSummary(
    [shelf(1, "small-switch", "pc", "pc"), shelf(2, "big-switch", "router", "tiny-pc")],
    catalog(device("pc", 35, "pc"), device("tiny-pc", 6, "pc"), device("small-switch", 3, "switch"), device("big-switch", 40, "switch"), device("router", 12, "router"))
  );

  it("keeps each category together, biggest draw first within it", () => {
    expect(powerSegments(mixed).map((s) => [s.label, s.watts, s.category])).toEqual([
      ["PC × 2", 70, "pc"],
      ["TINY-PC", 6, "pc"],
      ["BIG-SWITCH", 40, "switch"],
      ["SMALL-SWITCH", 3, "switch"],
      ["ROUTER", 12, "router"],
    ]);
  });

  it("splits the whole bar, however many devices there are, and leaves the summary's order alone", () => {
    const before = mixed.lines.map((l) => l.deviceId);
    expect(powerSegments(mixed).reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1, 9);
    expect(mixed.lines.map((l) => l.deviceId)).toEqual(before);
    const devices = Array.from({ length: 11 }, (_, i) => device(`d${i}`, 100 - i));
    expect(powerSegments(powerSummary([shelf(1, ...devices.map((d) => d.id))], catalog(...devices)))).toHaveLength(11);
  });

  it("draws nothing for an empty rack or one that draws no power", () => {
    expect(powerSegments(powerSummary([], catalog()))).toEqual([]);
    expect(powerSegments(powerSummary([shelf(1, "a")], catalog(device("a", 0))))).toEqual([]);
  });

  it("adds up to the same totals by category, counting repeats and skipping devices that draw nothing", () => {
    const totals = categoryTotals(mixed);
    expect(totals.map((t) => [t.category, t.quantity, t.watts])).toEqual([["pc", 3, 76], ["switch", 2, 43], ["router", 1, 12]]);
    expect(totals.reduce((sum, t) => sum + t.share, 0)).toBeCloseTo(1, 9);
    expect(categoryTotals(powerSummary([shelf(1, "a")], catalog(device("a", 0))))).toEqual([]);
  });
});

describe("formatWatts", () => {
  it("keeps whole numbers whole and hides floating-point leftovers", () => {
    expect(formatWatts(35)).toBe("35");
    expect(formatWatts(12.95 * 3)).toBe("38.85");
    expect(formatWatts(0.1 + 0.2)).toBe("0.3");
  });
});
