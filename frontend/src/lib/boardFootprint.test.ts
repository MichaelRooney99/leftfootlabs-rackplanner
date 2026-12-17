import { describe, it, expect } from "vitest";
import {
  BOARD_FACEPLATE_GAP_MM,
  CABLE_ALLOWANCE_MM,
  NEEDS_GRID_REASON,
  REAR_ALLOWANCE_MM,
  boardOffsetInFootprint,
  depthOnTrayOf,
  faceWidthOf,
  shelfHasMountingGrid,
} from "./boardFootprint";
import { BOARD_FACEPLATE_GAP } from "../../scripts/carrierPlate";
import { previewDrop } from "./dropPreview";
import { validateLayoutClient } from "./validate";
import type { Device, RackProfile, Shelf } from "./api";

const BOX: Device = {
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
// A Raspberry Pi 5 as seeded: a 56 × 85mm board, cables on its left.
const PI5: Device = {
  ...BOX,
  id: "raspberry-pi-5",
  name: "Raspberry Pi 5",
  widthMm: 56,
  depthMm: 85,
  heightMm: null,
  category: "sbc",
  status: "pending",
  board: { layoutId: "raspberry-pi-model-b", cableSide: "left", partsAboveMm: 17.1, partsBelowMm: 2.9 },
};
const withCables = (cableSide: "left" | "right" | "none"): Device => ({ ...PI5, board: { ...PI5.board!, cableSide } });

const TRAY_125: Shelf = {
  id: "leftfootlabs-tray-10in-1u-125mm",
  name: "leftfootLabs 10-inch Tray (1U, 125mm, honeycomb)",
  manufacturer: "leftfootLabs",
  widthMm: 254,
  uHeight: 1,
  maxDepthMm: 117,
  maxWeightKg: null,
  usableWidthMm: 208,
  isStandard: true,
  isRetired: false,
  source: "curated",
  status: "approved",
};
const PLAIN_SHELF: Shelf = { ...TRAY_125, id: "community-universal-tray-13cm", name: "Universal 10-inch Rack Tray", usableWidthMm: 200, isStandard: false };
const PROFILE: RackProfile = {
  widthMm: 254,
  toleranceMm: 2,
  uHeightMm: 44.45,
  minSpacingMm: 4,
  edgeMarginMm: 2.5,
  deviceKeystoneGapMm: 3,
  keystoneGapMm: 2,
  keystoneEdgeMarginMm: 1.3,
  faceplateHeightMm: 41.7,
  faceplateThicknessMm: 5,
};

function validate(shelf: Shelf, xs: number[]) {
  return validateLayoutClient(
    5,
    [{ shelfId: shelf.id, startU: 1, placedDevices: xs.map((x) => ({ deviceId: PI5.id, xPositionMm: x })) }],
    new Map([[shelf.id, shelf]]),
    new Map([[PI5.id, PI5]]),
    new Map(),
    PROFILE
  );
}

describe("a board's footprint", () => {
  it("uses the same numbers as the server (backend/src/lib/boardFootprint.ts) and the carrier plate", () => {
    expect([CABLE_ALLOWANCE_MM, REAR_ALLOWANCE_MM, BOARD_FACEPLATE_GAP_MM]).toEqual([25, 10, 0.5]);
    expect(BOARD_FACEPLATE_GAP_MM).toBe(BOARD_FACEPLATE_GAP);
  });

  it("takes its cable room on the face, on whichever side the cables are", () => {
    expect(faceWidthOf(PI5)).toBe(81);
    expect(faceWidthOf(withCables("right"))).toBe(81);
    expect(faceWidthOf(withCables("none"))).toBe(56);
    expect(boardOffsetInFootprint(PI5)).toBe(25); // the board starts after its cable room
    expect(boardOffsetInFootprint(withCables("right"))).toBe(0);
  });

  it("reaches 95.5mm into the tray, and leaves other devices as they were", () => {
    expect(depthOnTrayOf(PI5)).toBe(95.5);
    expect([faceWidthOf(BOX), depthOnTrayOf(BOX)]).toEqual([150, 100]);
  });

  it("only mounts on the leftfootLabs trays", () => {
    expect(shelfHasMountingGrid(TRAY_125.id)).toBe(true);
    expect(shelfHasMountingGrid(PLAIN_SHELF.id)).toBe(false);
  });
});

describe("boards in the planner's checks (the same as the server's)", () => {
  it("fits the shortest tray", () => {
    expect(validate(TRAY_125, [10]).errors).toEqual([]);
  });

  it("refuses a shelf without the grid", () => {
    const errors = validate(PLAIN_SHELF, [10]).errors;
    expect(errors.map((e) => e.kind)).toEqual(["needs_mounting_grid"]);
    expect(errors[0].message).toMatch(/carrier plate.*leftfootLabs tray's grid/);
  });

  it("keeps a neighbour out of the cable room: 4mm past the footprint passes, 3mm doesn't", () => {
    expect(validate(TRAY_125, [10, 95]).errors).toEqual([]);
    expect(validate(TRAY_125, [10, 94]).errors.map((e) => e.kind)).toEqual(["insufficient_spacing"]);
  });

  it("blocks dropping a board on a shelf without the grid", () => {
    const drop = previewDrop({
      rawMm: 50,
      gridMm: 2,
      faceWidthMm: 200,
      usableWidthMm: 200,
      gaps: PROFILE,
      kind: "device",
      widthMm: 81,
      existingItems: [],
      needsMountingGrid: true,
    });
    expect(drop).toEqual({ xPositionMm: 50, status: "blocked", reason: NEEDS_GRID_REASON });
  });

  it("blocks a drop over another board's cable room", () => {
    const drop = previewDrop({
      rawMm: 80,
      gridMm: 2,
      faceWidthMm: 208,
      usableWidthMm: 208,
      gaps: PROFILE,
      kind: "device",
      widthMm: 81,
      existingItems: [{ kind: "device", xPositionMm: 10, widthMm: 81 }],
    });
    expect(drop.status).toBe("blocked");
  });
});
