import { describe, expect, it } from "vitest";
import { measurements } from "@jscad/modeling";
import type { Keystone, PlacedShelf } from "./api";
import { exportFaceplateSTL } from "./faceplateGeneration";
import { generatePanelGeometry, PANEL_BODY_REACH, PANEL_EAR_THICKNESS, PANEL_HOLE_DIAMETER, PANEL_HOLE_HEIGHTS, PANEL_HOLE_LENGTH, PANEL_HOLE_ROOF, PANEL_HOLE_X } from "./panelGeneration";
import { EAR_HOLE_CENTER_X, EAR_HOLE_Z, EAR_ROOF_CAP } from "../../scripts/trayGeometry";
import { TRAY_WIDTH } from "./trayFit";

const single = { id: "k", name: "Single", widthMm: 15, heightMm: 22.2, stackCount: 1 } as Keystone;
const pair = { id: "s", name: "Pair", widthMm: 22.2, heightMm: 34.7, stackCount: 2 } as Keystone;
const keystones = new Map([[single.id, single], [pair.id, pair]]);

function row(id: string, count: number, start: number, pitch: number): PlacedShelf {
  return {
    shelfId: "panel",
    startU: 1,
    placedDevices: [],
    placedKeystones: Array.from({ length: count }, (_, i) => ({ keystoneId: id, xPositionMm: start + pitch * i })),
  } as unknown as PlacedShelf;
}

// Every edge of a closed mesh is shared by exactly two triangles.
function openEdges(stl: ArrayBuffer): number {
  const view = new DataView(stl);
  const count = view.getUint32(80, true);
  const edges = new Map<string, number>();
  for (let t = 0; t < count; t++) {
    const corners = [0, 1, 2].map((v) => [0, 4, 8].map((o) => view.getFloat32(84 + t * 50 + 12 + v * 12 + o, true)).join());
    for (let i = 0; i < 3; i++) {
      const key = [corners[i], corners[(i + 1) % 3]].sort().join("|");
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  return [...edges.values()].filter((n) => n !== 2).length;
}

describe("the panel", () => {
  it.each([
    ["blank", row("k", 0, 0, 0)],
    ["12 keystones", row("k", 12, 3, 17)],
    ["8 stacked pairs", row("s", 8, 8, 24.2)],
    ["one pair", row("s", 1, 20, 0)],
    ["two pairs, off centre", row("s", 2, 130, 24.2)],
    ["three pairs, spread out", row("s", 3, 20, 50)],
    ["two keystones at one end", row("k", 2, 3, 17)],
  ])("is a closed mesh: %s", (_name, placement) => {
    expect(openEdges(exportFaceplateSTL(generatePanelGeometry(placement, keystones)))).toBe(0);
  });

  it("runs the full width of the rack, and is only as deep as its keystone cages", () => {
    const [min, max] = measurements.measureBoundingBox(generatePanelGeometry(row("k", 12, 3, 17), keystones));
    expect(max[0] - min[0]).toBeCloseTo(TRAY_WIDTH);
    expect(max[2] - min[2]).toBeCloseTo(10);
    const [, blank] = measurements.measureBoundingBox(generatePanelGeometry(row("k", 0, 0, 0), keystones));
    expect(blank[2]).toBeCloseTo(5);
  });

  it("puts its bolt holes where the tray's are, with the same pointed top", () => {
    expect(PANEL_HOLE_ROOF).toBe(EAR_ROOF_CAP);
    expect(PANEL_HOLE_HEIGHTS).toEqual(EAR_HOLE_Z);
    expect(PANEL_HOLE_X).toBeCloseTo(EAR_HOLE_CENTER_X);
    expect(PANEL_HOLE_DIAMETER).toBeLessThan(PANEL_HOLE_LENGTH);
  });

  it("keeps everything thicker than an ear between the rails", () => {
    const railInnerEdge = TRAY_WIDTH / 2 - 15.875;
    expect(PANEL_BODY_REACH + (5 - PANEL_EAR_THICKNESS)).toBeLessThan(railInnerEdge - 1);
  });
});
