import { describe, it, expect } from "vitest";
import { CHART_COLOR_COUNT, formatWatts, powerSegments, powerSummary } from "./power";
import type { Device, PlacedShelf } from "./api";

const device = (id: string, wattage: number): Device => ({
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
  category: "misc",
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
  const many = (n: number) => {
    const devices = Array.from({ length: n }, (_, i) => device(`d${i}`, 100 - i));
    return powerSummary([shelf(1, ...devices.map((d) => d.id))], catalog(...devices));
  };

  it("splits the whole bar between the devices", () => {
    const segments = powerSegments(powerSummary([shelf(1, "pc", "pc", "switch")], catalog(device("pc", 35), device("switch", 10))));
    expect(segments.map((s) => [s.label, s.watts, s.colorIndex])).toEqual([["PC × 2", 70, 0], ["SWITCH", 10, 1]]);
    expect(segments.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1, 9);
  });

  it("gives each of eight devices its own color, and folds the smallest into Other past that", () => {
    expect(powerSegments(many(CHART_COLOR_COUNT)).every((s) => s.colorIndex !== null)).toBe(true);
    const segments = powerSegments(many(11));
    expect(segments).toHaveLength(CHART_COLOR_COUNT);
    expect(segments.at(-1)).toMatchObject({ key: "other", label: "Other (4 kinds of device)", watts: 93 + 92 + 91 + 90, colorIndex: null });
    expect(segments.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1, 9);
  });

  it("draws nothing for an empty rack or one that draws no power", () => {
    expect(powerSegments(powerSummary([], catalog()))).toEqual([]);
    expect(powerSegments(powerSummary([shelf(1, "a")], catalog(device("a", 0))))).toEqual([]);
  });
});

describe("formatWatts", () => {
  it("keeps whole numbers whole and hides floating-point leftovers", () => {
    expect(formatWatts(35)).toBe("35");
    expect(formatWatts(12.95 * 3)).toBe("38.85");
    expect(formatWatts(0.1 + 0.2)).toBe("0.3");
  });
});
