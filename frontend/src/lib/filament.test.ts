import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Device, Keystone, PlacedShelf, Shelf } from "./api";
import { BOARD_LAYOUTS, boardLayoutById, carrierPlateDownloadPath } from "./boardLayouts";
import { CABLE_CLIP_DOWNLOAD_PATH, CABLE_CLIP_ID, CABLE_CLIP_PAIR_ID } from "./cableClip";
import { drivePlateDownloadPath } from "./drives";
import { KEYSTONE_BLANK_DOWNLOAD_PATH, KEYSTONE_BLANK_ID } from "./keystoneBlank";
import {
  BLANK_ESTIMATE,
  CARRIER_PLATE_ESTIMATES,
  CLIP_ESTIMATE,
  costOf,
  DRIVE_PLATE_ESTIMATES,
  filamentParts,
  filamentSummary,
  formatPrintTime,
  loadFilamentPrice,
  parseDollars,
  plateKey,
  TRAY_ESTIMATES,
} from "./filament";
import { measurePlate } from "./measurePlate";
import { PANEL_SHELF_ID, TRAY_DEPTHS, trayDownloadPath, trayShelfId } from "./trayFit";

const jack = { id: "jack", name: "Jack", widthMm: 15, heightMm: 22.2, stackCount: 1 } as Keystone;
const clip = { ...jack, id: CABLE_CLIP_ID } as Keystone;
const clipPair = { id: CABLE_CLIP_PAIR_ID, name: "Pair", widthMm: 22.2, heightMm: 34.7, stackCount: 2 } as Keystone;
const keystones = new Map([jack, clip, clipPair].map((k) => [k.id, k]));
const pi = { id: "pi", name: "Raspberry Pi 5", board: { layoutId: "raspberry-pi-model-b" } } as Device;
const pc = { id: "pc", name: "Mini PC", widthMm: 179, heightMm: 37, board: null } as Device;
const devices = new Map([pi, pc].map((d) => [d.id, d]));

const place = (shelfId: string, startU: number, deviceIds: string[] = [], keystoneIds: string[] = []): PlacedShelf => ({
  shelfId,
  startU,
  placedDevices: deviceIds.map((deviceId, i) => ({ deviceId, xPositionMm: 10 + 70 * i })),
  placedKeystones: keystoneIds.map((keystoneId, i) => ({ keystoneId, xPositionMm: 3 + 17 * i })),
});

// A closed mesh's volume, added up from its triangles.
function stlVolumeCm3(downloadPath: string): number {
  const file = readFileSync(new URL(`../../public${downloadPath}`, import.meta.url));
  let volume = 0;
  for (let t = 0; t < file.readUInt32LE(80); t++) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = Array.from({ length: 9 }, (_, i) => file.readFloatLE(84 + t * 50 + 12 + i * 4));
    volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  return volume / 1000;
}

describe("sliced parts", () => {
  // If one of these fails, the part was redesigned: slice it again and
  // update its row in filament.ts.
  it.each([
    ...TRAY_DEPTHS.map((d) => [trayDownloadPath(d), TRAY_ESTIMATES[d]] as const),
    ...BOARD_LAYOUTS.map((l) => [carrierPlateDownloadPath(l), CARRIER_PLATE_ESTIMATES[l.id]] as const),
    [CABLE_CLIP_DOWNLOAD_PATH, CLIP_ESTIMATE] as const,
    [KEYSTONE_BLANK_DOWNLOAD_PATH, BLANK_ESTIMATE] as const,
    [drivePlateDownloadPath("2.5"), DRIVE_PLATE_ESTIMATES["2.5"]] as const,
    [drivePlateDownloadPath("3.5"), DRIVE_PLATE_ESTIMATES["3.5"]] as const,
  ])("%s is the part that was sliced", (path, estimate) => {
    expect(estimate).toBeDefined();
    expect(Math.abs(stlVolumeCm3(path) - estimate.cm3)).toBeLessThan(0.06);
  });
});

describe("plates made for a layout", () => {
  const panel = { id: PANEL_SHELF_ID, usableWidthMm: 208 } as Shelf;
  const tray = { id: trayShelfId(125), usableWidthMm: 208 } as Shelf;

  it("matches the 12-port panel as really sliced: 32.76g, 74 minutes", () => {
    const { grams, minutes } = measurePlate(panel, place(PANEL_SHELF_ID, 1, [], Array(12).fill("jack")), keystones, devices);
    expect(Math.abs(grams / 32.76 - 1)).toBeLessThan(0.03);
    expect(Math.abs(minutes / 74 - 1)).toBeLessThan(0.06);
  });

  it("takes less for a faceplate with a PC's opening in it than a blank one", () => {
    const blank = measurePlate(tray, place(tray.id, 1), keystones, devices);
    const withPc = measurePlate(tray, place(tray.id, 1, ["pc"]), keystones, devices);
    expect(blank.grams).toBeCloseTo(24.9, 0);
    expect(withPc.grams).toBeLessThan(blank.grams / 2);
  });

  it("allows for how slowly combs print: a panel of three slices at 24.7g and 73 minutes", () => {
    const comb = { ...jack, id: "cable-window-comb", widthMm: 38, heightMm: 34.7 };
    const placement = { ...place(PANEL_SHELF_ID, 1), placedKeystones: [0, 1, 2].map((i) => ({ keystoneId: comb.id, xPositionMm: 1.3 + 40 * i })) };
    const { grams, minutes } = measurePlate(panel, placement, new Map([[comb.id, comb]]), devices);
    expect(Math.abs(grams / 24.7 - 1)).toBeLessThan(0.02);
    expect(Math.abs(minutes / 73 - 1)).toBeLessThan(0.04);
  });

  it("knows two identical plates by the same key, whatever the order or U", () => {
    const a = place(PANEL_SHELF_ID, 1, [], ["jack", CABLE_CLIP_ID]);
    const b = { ...a, startU: 4, placedKeystones: [...a.placedKeystones!].reverse() };
    expect(plateKey(b)).toBe(plateKey(a));
    expect(plateKey(place(PANEL_SHELF_ID, 1, [], ["jack"]))).not.toBe(plateKey(a));
    expect(plateKey({ ...a, shelfId: tray.id })).not.toBe(plateKey(a));
  });
});

describe("the rack's parts", () => {
  const low = place(PANEL_SHELF_ID, 1, [], [CABLE_CLIP_ID, CABLE_CLIP_PAIR_ID]);
  const high = place(trayShelfId(125), 3, ["pi", "pi"]);
  const plates = new Map([[plateKey(low), { grams: 30.4, minutes: 61 }], [plateKey(high), { grams: 24.6, minutes: 53 }]]);
  const parts = filamentParts([low, high], devices, keystones, plates);

  it("lists every printed part, top shelf first", () => {
    expect(parts.map((p) => `U${p.startU} ${p.label}`)).toEqual([
      "U3 Faceplate",
      "U3 Tray, 125mm",
      "U3 Carrier plate, Raspberry Pi 5",
      "U3 Carrier plate, Raspberry Pi 5",
      "U1 Panel",
      "U1 Cable clips × 3",
    ]);
    expect(new Set(parts.map((p) => p.key)).size).toBe(parts.length);
  });

  it("adds up what's shown, and leaves out what's already printed", () => {
    const grams = 25 + 77 + 9 + 9 + 30 + 12;
    const trayKey = parts.find((p) => p.label.startsWith("Tray"))!.key;
    expect(filamentSummary(parts, new Set()).toPrint.grams).toBe(grams);
    const summary = filamentSummary(parts, new Set([trayKey]));
    expect(summary.toPrint.grams).toBe(grams - 77);
    expect(summary.total.grams).toBe(grams);
  });

  it("prints a shelf's clips together, so three take less than three times one", () => {
    expect(parts.at(-1)!.estimate!.minutes).toBe(45);
  });

  it("lists blanks as their own part", () => {
    const [, blanks] = filamentParts([place(PANEL_SHELF_ID, 1, [], [KEYSTONE_BLANK_ID, KEYSTONE_BLANK_ID])], devices, keystones, plates);
    expect([blanks.label, blanks.estimate]).toEqual(["Keystone blanks × 2", { grams: 5, minutes: 30 }]);
  });

  it("no longer counts a faceplate as printed once its layout changes", () => {
    const before = parts[0].key;
    const changed = filamentParts([place(trayShelfId(125), 3, ["pi"])], devices, keystones, plates);
    expect(changed[0].key).not.toBe(before);
    expect(changed[1].key).toBe(parts[1].key); // the tray is still the same tray
  });

  it("keeps a plate without an estimate on the list, counted as nothing", () => {
    const unknown = filamentParts([low], devices, keystones, new Map());
    expect(unknown[0].estimate).toBeNull();
    expect(filamentSummary(unknown, new Set()).toPrint.grams).toBe(12);
  });
});

describe("price and time", () => {
  it.each([["20", 20], [" $19.99 ", 19.99], ["0", null], ["", null], ["abc", null], ["-5", null], ["5000", null]])("reads %j as %s", (text, expected) => {
    expect(parseDollars(text)).toBe(expected);
  });
  it("works out a cost, and starts at $20 a kilogram", () => {
    expect(costOf(500, 20)).toBe(10);
    expect(loadFilamentPrice({ getItem: () => null })).toBe(20);
    expect(loadFilamentPrice({ getItem: () => "24.5" })).toBe(24.5);
  });
  it.each([[0, "0 min"], [45, "45 min"], [240, "4 hr"], [250, "4 hr 10 min"], [1505, "25 hr 5 min"]])("says %d minutes as %s", (minutes, text) => {
    expect(formatPrintTime(minutes)).toBe(text);
  });
});
