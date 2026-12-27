import { booleans, measurements, primitives } from "@jscad/modeling";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import { describe, expect, it } from "vitest";
import type { Device, Keystone, PlacedShelf, Shelf } from "./api";
import {
  CABLE_WINDOW_IDS,
  RING_OPENING,
  slotDepth,
  THICK_SLOT,
  THIN_SLOT,
  WINDOW_FOOTPRINT,
  WINDOW_HEIGHT,
  WINDOW_SIDE_MARGIN,
  WINDOW_WIDTH,
  windowAir,
  type Point,
} from "./cableWindow";
import { exportFaceplateSTL, generateFaceplateGeometry } from "./faceplateGeneration";
import { generatePanelGeometry } from "./panelGeneration";
import { FACE_WIDTH, FACEPLATE_HEIGHT, TRAY_HEIGHT } from "./trayFit";

const windows = CABLE_WINDOW_IDS.map((id) => ({ id, name: id, widthMm: WINDOW_FOOTPRINT, heightMm: WINDOW_HEIGHT, stackCount: 1 }) as Keystone);
const jack = { id: "jack", name: "Jack", widthMm: 15, heightMm: 22.2, stackCount: 1 } as Keystone;
const keystones = new Map([...windows, jack].map((k) => [k.id, k]));
const pc = { id: "pc", name: "PC", widthMm: 100, heightMm: 37, board: null } as Device;
const tray = { id: "t", name: "t", usableWidthMm: FACE_WIDTH } as Shelf;
const [EMPTY, CLIP, COMB] = CABLE_WINDOW_IDS;

const row = (items: [string, number][], devices: [string, number][] = []): PlacedShelf => ({
  shelfId: "s",
  startU: 1,
  placedDevices: devices.map(([deviceId, xPositionMm]) => ({ deviceId, xPositionMm })),
  placedKeystones: items.map(([keystoneId, xPositionMm]) => ({ keystoneId, xPositionMm })),
});
const faceplate = (p: PlacedShelf) => generateFaceplateGeometry(tray, p, keystones, new Map([[pc.id, pc]]));
const panel = (p: PlacedShelf) => generatePanelGeometry(p, keystones);

// Every edge of a closed mesh is shared by exactly two triangles.
function openEdges(geometry: Geom3): number {
  const stl = new DataView(exportFaceplateSTL(geometry));
  const edges = new Map<string, number>();
  for (let t = 0; t < stl.getUint32(80, true); t++) {
    const corners = [0, 1, 2].map((v) => [0, 4, 8].map((o) => stl.getFloat32(84 + t * 50 + 12 + v * 12 + o, true).toFixed(4)).join());
    for (let i = 0; i < 3; i++) {
      const key = [corners[i], corners[(i + 1) % 3]].sort().join("|");
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  return [...edges.values()].filter((n) => n % 2 !== 0).length;
}

const inside = (outline: Point[], [px, py]: Point) =>
  outline.reduce((is, [x, y], i) => {
    const [x2, y2] = outline[(i + 1) % outline.length];
    return y > py !== y2 > py && px < x + ((py - y) / (y2 - y)) * (x2 - x) ? !is : is;
  }, false);
// How wide the opening is at a height, around a given x.
function widthAt(outline: Point[], x: number, y: number): number {
  const reach = (dir: 1 | -1) => {
    let d = 0;
    while (inside(outline, [x + dir * d, y])) d += 0.01;
    return d;
  };
  return reach(1) + reach(-1);
}
const area = (outline: Point[]) => outline.reduce((sum, [x, y], i) => sum + x * outline[(i + 1) % outline.length][1] - outline[(i + 1) % outline.length][0] * y, 0) / 2;

describe("a cable window's shape", () => {
  it("stays inside its opening and runs counterclockwise", () => {
    for (const kind of ["empty", "clip", "comb"] as const) {
      const air = windowAir(kind);
      expect(area(air)).toBeGreaterThan(0);
      for (const [x, y] of air) {
        expect(x).toBeGreaterThanOrEqual(-1e-6);
        expect(x).toBeLessThanOrEqual(WINDOW_WIDTH + 1e-6);
        expect(y).toBeGreaterThanOrEqual(-1e-6);
        expect(y).toBeLessThanOrEqual(WINDOW_HEIGHT + 1e-6);
      }
    }
  });

  it("holds cables with the necks that passed in print", () => {
    const comb = windowAir("comb");
    const clip = windowAir("clip");
    const middle = WINDOW_WIDTH / 2;
    const narrowest = (outline: Point[], x: number, from: number, to: number) =>
      Math.min(...Array.from({ length: 60 }, (_, i) => widthAt(outline, x, from + ((to - from) * i) / 59)));
    expect(narrowest(comb, middle, 3, slotDepth(THICK_SLOT) - 0.4)).toBeCloseTo(4.75, 1);
    expect(narrowest(comb, middle, WINDOW_HEIGHT - slotDepth(THIN_SLOT) + 0.4, WINDOW_HEIGHT - 2)).toBeCloseTo(3, 1);
    expect(narrowest(clip, THICK_SLOT.seat / 2, 3, slotDepth(THICK_SLOT) - 0.4)).toBeCloseTo(4.75, 1);
    expect(narrowest(clip, middle, 14, 19)).toBeCloseTo(RING_OPENING, 1);
  });

  it("leaves the middle open for an Ethernet plug, 11.7 × 8mm", () => {
    for (const [kind, y] of [["comb", 14], ["clip", 23]] as const) {
      const air = windowAir(kind);
      for (const dx of [-5.85, 0, 5.85]) for (const dy of [0, 4, 8]) expect(inside(air, [WINDOW_WIDTH / 2 + dx, y + dy])).toBe(true);
    }
  });
});

describe("a plate with cable windows", () => {
  const layouts: [string, PlacedShelf][] = [
    ["each one alone", row([[EMPTY, 20]])],
    ["a clip window", row([[CLIP, 20.5]])],
    ["a comb window", row([[COMB, 20.5]])],
    ["five side by side", row([[EMPTY, 1.3], [CLIP, 41.3], [COMB, 81.3], [CLIP, 121.3], [COMB, 161.3]])],
    ["windows beside jacks", row([["jack", 1.3], [CLIP, 18.3], ["jack", 58.3], [COMB, 75.3], ["jack", 115.3]])],
  ];
  it.each(layouts)("is a closed mesh: %s", (_name, placement) => {
    expect(openEdges(faceplate(placement))).toBe(0);
    expect(openEdges(panel(placement))).toBe(0);
  });

  it("is a closed mesh with a PC beside the window", () => {
    expect(openEdges(faceplate(row([[CLIP, 1.3]], [["pc", 45]])))).toBe(0);
  });

  it("is cut the right way up, with the thick slots at the bottom", () => {
    for (const [plate, height] of [[faceplate(row([[COMB, 50]])), FACEPLATE_HEIGHT], [panel(row([[COMB, 50]])), TRAY_HEIGHT]] as const) {
      const solidAt = (x: number, y: number) => {
        const probe = primitives.cuboid({ size: [0.1, 0.1, 0.1], center: [50 + WINDOW_SIDE_MARGIN + x, height - (height - WINDOW_HEIGHT) / 2 - y, 2.5] });
        return measurements.measureVolume(booleans.intersect(plate, probe)) > 0.0005;
      };
      const besideMiddle = (WINDOW_WIDTH + THICK_SLOT.pitch) / 2; // between two thick slots
      expect(solidAt(besideMiddle, 2.9)).toBe(true);
      expect(solidAt(WINDOW_WIDTH / 2, 2.9)).toBe(false);
      expect(solidAt((WINDOW_WIDTH + THIN_SLOT.pitch) / 2, WINDOW_HEIGHT - 2)).toBe(true);
      expect(solidAt(besideMiddle, WINDOW_HEIGHT / 2)).toBe(false);
    }
  });

  it("stays flat: no cage behind a window", () => {
    const [, max] = measurements.measureBoundingBox(panel(row([[CLIP, 50]])));
    expect(max[2]).toBeCloseTo(5);
  });
});
