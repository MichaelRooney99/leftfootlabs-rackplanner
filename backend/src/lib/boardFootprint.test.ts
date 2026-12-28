import { describe, it, expect } from "vitest";
import { BOARD_FACEPLATE_GAP_MM, CABLE_ALLOWANCE_MM, REAR_ALLOWANCE_MM, depthOnTrayOf, faceWidthOf } from "./boardFootprint.js";
import type { Device } from "../types/index.js";

const box: Device = {
  id: "box",
  name: "Box",
  manufacturer: null,
  productLine: null,
  uHeight: 1,
  depthMm: 100,
  weightKg: null,
  wattage: 5,
  widthMm: 150,
  heightMm: 30,
  source: "curated",
  status: "approved",
  isKitItem: false,
  sourceUrl: null,
  category: "misc",
  board: null,
};
const pi: Device = {
  ...box,
  id: "pi",
  widthMm: 56,
  depthMm: 85,
  heightMm: null,
  category: "sbc",
  board: { layoutId: "raspberry-pi-model-b", cableSide: "left", partsAboveMm: 17.1, partsBelowMm: 2.9, ports: null },
};

describe("a board's footprint on a tray", () => {
  it("uses the same numbers as the planner (frontend/src/lib/boardFootprint.ts)", () => {
    expect([CABLE_ALLOWANCE_MM, REAR_ALLOWANCE_MM, BOARD_FACEPLATE_GAP_MM]).toEqual([25, 10, 0.5]);
  });

  it("adds the cable room to the board's width on the face, on either side, and nothing when it has no side cables", () => {
    expect(faceWidthOf(pi)).toBe(81);
    expect(faceWidthOf({ ...pi, board: { ...pi.board!, cableSide: "right" } })).toBe(81);
    expect(faceWidthOf({ ...pi, board: { ...pi.board!, cableSide: "none" } })).toBe(56);
  });

  it("reaches 95.5mm into the tray: the gap behind the faceplate, the board, and the rear room", () => {
    expect(depthOnTrayOf(pi)).toBe(95.5);
  });

  it("gives a drive the room its plate, screws and plug take (frontend/src/lib/drives.ts)", () => {
    for (const id of ["drive-2-5in", "drive-2-5in-x4"]) {
      expect(faceWidthOf({ ...box, id })).toBe(80);
      expect(depthOnTrayOf({ ...box, id })).toBeCloseTo(154.35);
    }
    expect(faceWidthOf({ ...box, id: "drive-3-5in" })).toBe(112);
    expect(depthOnTrayOf({ ...box, id: "drive-3-5in" })).toBeCloseTo(191);
  });

  it("leaves everything that isn't a board as it was", () => {
    expect(faceWidthOf(box)).toBe(150);
    expect(depthOnTrayOf(box)).toBe(100);
    expect(faceWidthOf({ ...box, widthMm: null })).toBeNull();
  });
});
