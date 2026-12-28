import { measurements, primitives, booleans } from "@jscad/modeling";
import { describe, expect, it } from "vitest";
import type { Device, Keystone, PlacedShelf, Shelf } from "./api";
import { depthOnTrayOf, faceWidthOf } from "./boardFootprint";
import { isKeystoneJack } from "./cabling";
import { componentDescription, driveSpec, isComponent } from "./components";
import { DRIVE_IDS, driveMountOf, placedDrivePlates } from "./drives";
import { previewDrop } from "./dropPreview";
import { FAN_FOOTPRINT, FAN_GUARD_THICKNESS, FAN_ID } from "./fan";
import { exportFaceplateSTL, generateFaceplateGeometry } from "./faceplateGeneration";
import { filamentParts } from "./filament";
import { generatePanelGeometry } from "./panelGeneration";
import { driveHardware, printListFor, STANDOFF } from "./printList";
import { FACE_WIDTH, FACEPLATE_HEIGHT, PANEL_SHELF_ID, TRAY_HEIGHT, trayShelfId } from "./trayFit";
import { validateLayoutClient } from "./validate";

const drives = DRIVE_IDS.map((id) => ({ id, name: id, category: "component", board: null, widthMm: 69.85, heightMm: 7, depthMm: 100.35, weightKg: 0.05, wattage: 2.5 }) as Device);
const devices = new Map(drives.map((d) => [d.id, d]));
const keystones = new Map(
  [
    { id: FAN_ID, name: "40mm Fan", widthMm: FAN_FOOTPRINT, heightMm: 41, stackCount: 1 },
    { id: "jack", name: "Jack", widthMm: 15, heightMm: 22.2, stackCount: 1 },
    { id: "pair", name: "Pair", widthMm: 22.2, heightMm: 34.7, stackCount: 2 },
    { id: "cable-window-comb", name: "Comb", widthMm: 38, heightMm: 34.7, stackCount: 1 },
  ].map((k) => [k.id, k as Keystone])
);
const on = (shelfId: string, deviceIds: [string, number][] = [], keystoneIds: [string, number][] = []): PlacedShelf => ({
  shelfId,
  startU: 1,
  placedDevices: deviceIds.map(([deviceId, xPositionMm]) => ({ deviceId, xPositionMm })),
  placedKeystones: keystoneIds.map(([keystoneId, xPositionMm]) => ({ keystoneId, xPositionMm })),
});
const shelf = (id: string, maxDepthMm: number) => ({ id, name: id, widthMm: 254, uHeight: 1, maxDepthMm, maxWeightKg: null, usableWidthMm: 208 }) as Shelf;
const shelves = new Map([shelf(trayShelfId(150), 142), shelf(trayShelfId(175), 167), shelf(trayShelfId(200), 192), shelf(PANEL_SHELF_ID, 0)].map((s) => [s.id, s]));
const gaps = { widthMm: 254, toleranceMm: 1, uHeightMm: 44.45, minSpacingMm: 4, edgeMarginMm: 2.5, deviceKeystoneGapMm: 3, keystoneGapMm: 2, keystoneEdgeMarginMm: 1.3, faceplateHeightMm: 41.7, faceplateThicknessMm: 5 };
const problems = (placement: PlacedShelf) => validateLayoutClient(5, [placement], shelves, devices, keystones, gaps).errors.map((e) => e.kind);

function openEdges(stl: ArrayBuffer): number {
  const view = new DataView(stl);
  const edges = new Map<string, number>();
  for (let t = 0; t < view.getUint32(80, true); t++) {
    const corners = [0, 1, 2].map((v) => [0, 4, 8].map((o) => view.getFloat32(84 + t * 50 + 12 + v * 12 + o, true)).join());
    for (let i = 0; i < 3; i++) {
      const key = [corners[i], corners[(i + 1) % 3]].sort().join("|");
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  return [...edges.values()].filter((n) => n !== 2).length;
}

describe("components", () => {
  it("say what they're for, and aren't keystone jacks", () => {
    for (const id of [...DRIVE_IDS, FAN_ID]) {
      expect(isComponent(id)).toBe(true);
      expect(componentDescription(id)).toBeTruthy();
    }
    expect(DRIVE_IDS.every((id) => driveSpec(id))).toBe(true);
    expect(isKeystoneJack(FAN_ID)).toBe(false);
    expect(isComponent("lenovo-thinkcentre-m920q")).toBe(false);
  });
});

describe("a drive on a shelf", () => {
  // The same numbers as backend/src/lib/boardFootprint.test.ts.
  it.each(DRIVE_IDS)("%s takes the room its plate and plug need", (id) => {
    const small = driveMountOf(id)!.size === "2.5";
    expect(faceWidthOf(devices.get(id)!)).toBe(small ? 80 : 112);
    expect(depthOnTrayOf(devices.get(id)!)).toBeCloseTo(small ? 154.35 : 191);
  });

  it("goes in trays deep enough for it, two stacks or one of each side by side", () => {
    expect(problems(on(trayShelfId(150), [["drive-2-5in", 2.5]]))).toEqual(["depth_exceeds_shelf"]);
    expect(problems(on(trayShelfId(175), [["drive-2-5in-x4", 2.5], ["drive-2-5in-x4", 86.5]]))).toEqual([]);
    expect(problems(on(trayShelfId(175), [["drive-3-5in", 2.5]]))).toEqual(["depth_exceeds_shelf"]);
    expect(problems(on(trayShelfId(200), [["drive-3-5in", 2.5], ["drive-2-5in-x4", 118.5]]))).toEqual([]);
    expect(problems(on(trayShelfId(200), [["drive-3-5in", 2.5], ["drive-3-5in", 118.5]]))).not.toEqual([]);
  });

  it("leaves the faceplate solid in front of it", () => {
    const tray = shelves.get(trayShelfId(200))!;
    const volume = (placement: PlacedShelf) => measurements.measureVolume(generateFaceplateGeometry(tray, placement, keystones, devices));
    expect(volume(on(tray.id, [["drive-2-5in-x4", 2.5], ["drive-3-5in", 86.5]]))).toBeCloseTo(volume(on(tray.id)), 3);
  });

  it("lands on two footholds, centred on its footprint", () => {
    const [plates] = placedDrivePlates(on(trayShelfId(175), [["drive-2-5in-x3", 64]]), devices);
    expect(plates).toMatchObject({ size: "2.5", count: 3, trayX: 0 });
    expect(plates.footholds.map(([x]) => Math.round(x * 10) / 10)).toEqual([-25.7, 25.7]);
  });

  it("lists a plate for each drive, with the screws and standoffs for the whole stack", () => {
    const { print } = printListFor(on(trayShelfId(175), [["drive-2-5in-x4", 2.5]]), devices, 175);
    expect(print[1]).toMatchObject({ count: 4, href: "/downloads/leftfootlabs-drive-plate-2-5in.stl", color: "component" });
    expect(print[1].hardware!.map((h) => h.count)).toEqual([2, 18, 6]);
    expect(driveHardware({ size: "2.5", count: 1 }).some((h) => h.label === STANDOFF)).toBe(false);
    expect(driveHardware({ size: "3.5", count: 1 }).map((h) => h.count)).toEqual([2, 2, 4]);
  });

  it("counts every plate's filament", () => {
    const parts = filamentParts([on(trayShelfId(200), [["drive-2-5in-x4", 2.5], ["drive-3-5in", 86.5]])], devices, keystones, new Map());
    expect(parts.slice(2).map((p) => [p.label, p.estimate])).toEqual([
      ["2.5-inch drive plates × 4", { grams: 48, minutes: 180 }],
      ["3.5-inch drive plate", { grams: 30, minutes: 125 }],
    ]);
  });
});

describe("a fan", () => {
  it("fits a panel four across, and can't go on a tray", () => {
    expect(problems(on(PANEL_SHELF_ID, [], [0, 1, 2, 3].map((i) => [FAN_ID, 1.3 + 43 * i])))).toEqual([]);
    expect(problems(on(trayShelfId(200), [], [[FAN_ID, 10]]))).toEqual(["needs_panel"]);
    const drop = { rawMm: 10, gridMm: 5, faceWidthMm: 208, usableWidthMm: 208, gaps, kind: "keystone" as const, widthMm: FAN_FOOTPRINT, existingItems: [] };
    expect(previewDrop({ ...drop, needsPanel: true })).toMatchObject({ status: "blocked" });
    expect(previewDrop(drop).status).toBe("ok");
  });

  it.each([
    ["one", [[FAN_ID, 20]]],
    ["one, off the grid", [[FAN_ID, 33.37]]],
    ["four", [0, 1, 2, 3].map((i) => [FAN_ID, 1.3 + 43 * i])],
    ["beside jacks, a pair and a comb", [["jack", 1.3], [FAN_ID, 18.3], ["pair", 61.3], [FAN_ID, 85.5], ["cable-window-comb", 128.5], ["jack", 168.5]]],
  ] as [string, [string, number][]][])("leaves the panel a closed mesh: %s", (_name, placed) => {
    expect(openEdges(exportFaceplateSTL(generatePanelGeometry(on(PANEL_SHELF_ID, [], placed), keystones)))).toBe(0);
  });

  // The guard that was printed and lined up with a real fan.
  it("cuts the opening that passed in print", () => {
    const panel = generatePanelGeometry(on(PANEL_SHELF_ID, [], [[FAN_ID, 50]]), keystones);
    const [cx, cy] = [50 + FAN_FOOTPRINT / 2, TRAY_HEIGHT / 2];
    const solid = (dx: number, dy: number, z: number) =>
      measurements.measureVolume(booleans.intersect(panel, primitives.cuboid({ size: [0.1, 0.1, 0.1], center: [cx + dx, cy + dy, z] }))) > 0.0005;
    for (const [dx, dy] of [[16, 16], [-16, 16], [16, -16], [-16, -16]]) {
      expect(solid(dx, dy, 1)).toBe(false);
      expect(solid(dx, dy, 4)).toBe(false);
    }
    for (const [dx, dy] of [[0, 0], [10, 10], [-10, 10], [9, 0], [0, -9]]) {
      expect(solid(dx, dy, FAN_GUARD_THICKNESS - 0.5)).toBe(true); // the bars and the ring
      expect(solid(dx, dy, FAN_GUARD_THICKNESS + 0.5)).toBe(false); // and clear behind them
    }
    for (const [dx, dy] of [[14, 0], [5, 0], [0, 14], [0, -5]]) expect(solid(dx, dy, 1)).toBe(false);
    expect(solid(19.5, 0, 1)).toBe(true);
    expect(FACE_WIDTH).toBeGreaterThan(4 * FAN_FOOTPRINT);
    expect(FACEPLATE_HEIGHT).toBeGreaterThan(38);
  });
});
