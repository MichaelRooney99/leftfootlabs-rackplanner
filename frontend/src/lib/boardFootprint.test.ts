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
import { boardOpening, generateFaceplateGeometry } from "./faceplateGeneration";
import { plateHardware, printListFor, PLATE_SCREWS } from "./printList";
import { PLATE_THICKNESS, boardUndersideOnFaceplate } from "./boardFootprint";
import { LATTEPANDA_3_DELTA, ODROID_M1S, ORANGE_PI_5, ORANGE_PI_5_PLUS, ORANGE_PI_ZERO_3, RADXA_ROCK_5B, LATTEPANDA_IOTA, LATTEPANDA_ALPHA, LATTEPANDA_SIGMA, ODROID_N2_PLUS, ORANGE_PI_89, RASPBERRY_PI_B, STANDOFF_HEIGHTS, BOARD_LAYOUTS } from "./boardLayouts";
import { FACEPLATE_HEIGHT, GRID_TOP_Z, FLOOR_THICKNESS } from "./trayFit";
import { measurements } from "@jscad/modeling";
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
  board: {
    layoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 17.1,
    partsBelowMm: 2.9,
    ports: { fromMm: -25.75, toMm: 26.45, bottomMm: 1.6, topMm: 18.74 },
  },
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

describe("a board's faceplate opening", () => {
  it("starts 11mm up the plate on 5mm standoffs, 16mm on 10mm: the bosses' 3mm lift, the 3mm plate and the standoffs", () => {
    expect([...STANDOFF_HEIGHTS]).toEqual([5, 10]);
    expect(boardUndersideOnFaceplate(RASPBERRY_PI_B)).toBe(11);
    expect(boardUndersideOnFaceplate(ODROID_M1S)).toBe(16);
    // The same height measured from the tray's underside: boss tops 5.5, plate, standoffs = 13.5.
    expect(GRID_TOP_Z + PLATE_THICKNESS + RASPBERRY_PI_B.mount.heightMm - FLOOR_THICKNESS).toBe(boardUndersideOnFaceplate(RASPBERRY_PI_B));
  });

  it("lifts an ODROID-N2+ by its heatsink and strips: its opening starts 19.5mm up, its top held 3mm under the faceplate's edge", () => {
    const n2: Device = {
      ...PI5,
      widthMm: 100,
      depthMm: 91,
      board: { layoutId: "odroid-n2-plus", cableSide: "none", partsAboveMm: 16.15, partsBelowMm: 12, ports: { fromMm: -42.65, toMm: 42.65, bottomMm: 1.7, topMm: 17.85 } },
    };
    expect(boardUndersideOnFaceplate(ODROID_N2_PLUS)).toBe(19.5);
    const o = boardOpening(n2, 0, FACEPLATE_HEIGHT)!;
    expect(o.bottom).toBeCloseTo(19.5 + 1.7 - 0.5, 9);
    expect(o.top).toBeCloseTo(FACEPLATE_HEIGHT - 3, 9); // 38.7: 1.35mm over the USB stacks, not the usual 2
    expect(o.x0).toBeCloseTo(50 - 42.65 - 0.5, 9);
  });

  it("opens a LattePanda 3 Delta's faceplate from 13.81mm up (its RJ45 sinks 1.69mm below the board) to 27.69mm, and needs the 150mm tray", () => {
    const delta: Device = {
      ...PI5,
      widthMm: 78,
      depthMm: 125,
      board: { layoutId: "lattepanda-3-delta", cableSide: "none", partsAboveMm: 11.65, partsBelowMm: 5.7, ports: { fromMm: -30.42, toMm: 29.42, bottomMm: -1.69, topMm: 9.69 } },
    };
    expect(boardUndersideOnFaceplate(LATTEPANDA_3_DELTA)).toBe(16);
    const o = boardOpening(delta, 0, FACEPLATE_HEIGHT)!;
    expect(o.bottom).toBeCloseTo(16 - 1.69 - 0.5, 9);
    expect(o.top).toBeCloseTo(16 + 9.69 + 2, 9);
    expect(o.x0).toBeCloseTo(39 - 30.42 - 0.5, 9);
    expect(o.x1).toBeCloseTo(39 + 29.42 + 0.5, 9);
    // 0.5 + 125 + 10mm: past the 125mm tray's 117, inside the 150mm tray's 142
    expect(depthOnTrayOf(delta)).toBe(135.5);
  });

  it("opens an Orange Pi Zero 3's faceplate from 11.7mm up to 27.9mm, and fits the 125mm tray", () => {
    const zero3: Device = {
      ...PI5,
      widthMm: 55,
      depthMm: 50.2,
      board: { layoutId: "orange-pi-zero-3", cableSide: "none", partsAboveMm: 13.7, partsBelowMm: 2.57, ports: { fromMm: -21.37, toMm: 21.5, bottomMm: 1.2, topMm: 14.9 } },
    };
    expect(boardUndersideOnFaceplate(ORANGE_PI_ZERO_3)).toBe(11);
    const o = boardOpening(zero3, 0, FACEPLATE_HEIGHT)!;
    expect(o.bottom).toBeCloseTo(11 + 1.2 - 0.5, 9);
    expect(o.top).toBeCloseTo(11 + 14.9 + 2, 9);
    expect(o.x0).toBeCloseTo(27.5 - 21.37 - 0.5, 9);
    expect(o.x1).toBeCloseTo(27.5 + 21.5 + 0.5, 9);
    expect(depthOnTrayOf(zero3)).toBeCloseTo(60.7, 9);
    expect(plateHardware("orange-pi-zero-3").map((l) => l.count)).toEqual([PLATE_SCREWS, PLATE_SCREWS, 4, 4]);
  });

  it("opens an Orange Pi 5's faceplate from 12.9mm up (its RJ45 drops below the board) to 35.41mm, with cable room on the left", () => {
    const opi5: Device = {
      ...PI5,
      widthMm: 61.8,
      depthMm: 100,
      board: { layoutId: "orange-pi-5", cableSide: "left", partsAboveMm: 16.21, partsBelowMm: 4.9, ports: { fromMm: -22.32, toMm: 24.36, bottomMm: -2.6, topMm: 17.41 } },
    };
    expect(boardUndersideOnFaceplate(ORANGE_PI_5)).toBe(16);
    const o = boardOpening(opi5, 0, FACEPLATE_HEIGHT)!;
    expect(o.bottom).toBeCloseTo(16 - 2.6 - 0.5, 9);
    expect(o.top).toBeCloseTo(16 + 17.41 + 2, 9);
    const centre = boardOffsetInFootprint(opi5) + 30.9;
    expect(o.x0).toBeCloseTo(centre - 22.32 - 0.5, 9);
    expect(o.x1).toBeCloseTo(centre + 24.36 + 0.5, 9);
    expect(faceWidthOf(opi5)).toBeCloseTo(61.8 + 25, 9);
    expect(depthOnTrayOf(opi5)).toBeCloseTo(110.5, 9); // fits the 125mm tray
  });

  it("opens an Orange Pi 5 Plus's faceplate across nearly its whole 100mm edge, 13.75 to 36.05mm up", () => {
    const plus: Device = {
      ...PI5,
      widthMm: 100,
      depthMm: 75,
      board: { layoutId: "orange-pi-5-plus", cableSide: "none", partsAboveMm: 16.45, partsBelowMm: 6.39, ports: { fromMm: -48.15, toMm: 47.38, bottomMm: -1.75, topMm: 18.05 } },
    };
    expect(boardUndersideOnFaceplate(ORANGE_PI_5_PLUS)).toBe(16);
    const o = boardOpening(plus, 0, FACEPLATE_HEIGHT)!;
    expect(o.bottom).toBeCloseTo(16 - 1.75 - 0.5, 9);
    expect(o.top).toBeCloseTo(16 + 18.05 + 2, 9);
    expect(o.x0).toBeCloseTo(50 - 48.15 - 0.5, 9);
    expect(o.x1).toBeCloseTo(50 + 47.38 + 0.5, 9);
    expect(depthOnTrayOf(plus)).toBeCloseTo(85.5, 9);
  });

  it("opens a ROCK 5B's and a 5B+'s faceplates over their own ports on the shared plate", () => {
    const board = (partsBelowMm: number, ports: { fromMm: number; toMm: number; bottomMm: number; topMm: number }): Device => ({
      ...PI5,
      widthMm: 100.2,
      depthMm: 74.24,
      board: { layoutId: "radxa-rock-5b", cableSide: "none", partsAboveMm: 16.6, partsBelowMm, ports },
    });
    expect(boardUndersideOnFaceplate(RADXA_ROCK_5B)).toBe(16);
    const fiveB = boardOpening(board(5.72, { fromMm: -46.88, toMm: 47.92, bottomMm: 0, topMm: 18.2 }), 0, FACEPLATE_HEIGHT)!;
    expect(fiveB.bottom).toBeCloseTo(16 - 0.5, 9);
    expect(fiveB.top).toBeCloseTo(16 + 18.2 + 2, 9);
    expect(fiveB.x0).toBeCloseTo(50.1 - 46.88 - 0.5, 9);
    const fiveBPlus = boardOpening(board(3.93, { fromMm: -46.95, toMm: 48.06, bottomMm: -2.11, topMm: 18.05 }), 0, FACEPLATE_HEIGHT)!;
    expect(fiveBPlus.bottom).toBeCloseTo(16 - 2.11 - 0.5, 9); // its RJ45 drops below the board
    expect(fiveBPlus.x1).toBeCloseTo(50.1 + 48.06 + 0.5, 9);
  });

  it("opens the LattePanda IOTA's, V1's, 2 Alpha's and 2 Delta's faceplates over their own ports on their shared plates", () => {
    const on = (layoutId: string, widthMm: number, depthMm: number, ports: { fromMm: number; toMm: number; bottomMm: number; topMm: number }): Device => ({
      ...PI5,
      widthMm,
      depthMm,
      board: { layoutId, cableSide: "none", partsAboveMm: 15, partsBelowMm: 4, ports },
    });
    expect(boardUndersideOnFaceplate(LATTEPANDA_IOTA)).toBe(16);
    expect(boardUndersideOnFaceplate(LATTEPANDA_ALPHA)).toBe(16);
    const iota = boardOpening(on("lattepanda-iota", 70, 88, { fromMm: -26.73, toMm: 26.74, bottomMm: -0.16, topMm: 14.23 }), 0, FACEPLATE_HEIGHT)!;
    expect(iota.bottom).toBeCloseTo(16 - 0.16 - 0.5, 9);
    expect(iota.top).toBeCloseTo(16 + 14.23 + 2, 9);
    expect(iota.x0).toBeCloseTo(35 - 26.73 - 0.5, 9);
    const v1 = boardOpening(on("lattepanda-iota", 70, 88, { fromMm: -26, toMm: 26.75, bottomMm: 0.1, topMm: 13.93 }), 0, FACEPLATE_HEIGHT)!;
    expect(v1.top).toBeCloseTo(16 + 13.93 + 2, 9);
    const alpha = boardOpening(on("lattepanda-alpha", 78, 115, { fromMm: -29.5, toMm: 29.5, bottomMm: -1.75, topMm: 9.75 }), 0, FACEPLATE_HEIGHT)!;
    expect(alpha.bottom).toBeCloseTo(16 - 1.75 - 0.5, 9);
    expect(alpha.x1).toBeCloseTo(39 + 29.5 + 0.5, 9);
    // 0.5 + 115 + 10: past the 125mm tray's 117, inside the 150mm tray's 142
    expect(depthOnTrayOf(on("lattepanda-alpha", 78, 115, { fromMm: -29.5, toMm: 29.5, bottomMm: -1.75, topMm: 9.75 }))).toBe(125.5);
  });

  it("opens the LattePanda Sigma's and Sigma 2's faceplates over their own ports, the Sigma's cooler included", () => {
    const on = (ports: { fromMm: number; toMm: number; bottomMm: number; topMm: number }): Device => ({
      ...PI5,
      widthMm: 146,
      depthMm: 101.6,
      board: { layoutId: "lattepanda-sigma", cableSide: "none", partsAboveMm: 20, partsBelowMm: 6, ports },
    });
    expect(boardUndersideOnFaceplate(LATTEPANDA_SIGMA)).toBe(16);
    const sigma = boardOpening(on({ fromMm: -66.22, toMm: 73.99, bottomMm: -6.64, topMm: 18 }), 0, FACEPLATE_HEIGHT)!;
    expect(sigma.bottom).toBeCloseTo(16 - 6.64 - 0.5, 9);
    expect(sigma.top).toBeCloseTo(16 + 18 + 2, 9);
    expect(sigma.x1).toBeCloseTo(73 + 73.99 + 0.5, 9);
    expect(sigma.x1 - (73 + 74.07)).toBeCloseTo(0.42, 9); // clear of the cooler's corner
    const sigma2 = boardOpening(on({ fromMm: -65.85, toMm: 64.58, bottomMm: -1.75, topMm: 17.84 }), 0, FACEPLATE_HEIGHT)!;
    expect(sigma2.x0).toBeCloseTo(73 - 65.85 - 0.5, 9);
    expect(sigma2.top).toBeCloseTo(16 + 17.84 + 2, 9);
    // 0.5 + 101.6 + 10: inside the 125mm tray's 117
    expect(depthOnTrayOf(on({ fromMm: -65.85, toMm: 64.58, bottomMm: -1.75, topMm: 17.84 }))).toBeCloseTo(112.1, 9);
  });

  it("opens each Orange Pi 89mm board's faceplate over its own ports, with the Pi's cable room on the left", () => {
    const on = (widthMm: number, ports: { fromMm: number; toMm: number; bottomMm: number; topMm: number }): Device => ({
      ...PI5,
      widthMm,
      depthMm: 89,
      board: { layoutId: "orange-pi-89", cableSide: "left", partsAboveMm: null, partsBelowMm: null, ports },
    });
    expect(boardUndersideOnFaceplate(ORANGE_PI_89)).toBe(16); // 10mm standoffs: 6mm higher than a Pi's
    const fourPro = boardOpening(on(56, { fromMm: -27.22, toMm: 26.5, bottomMm: -2.15, topMm: 18.04 }), 0, FACEPLATE_HEIGHT)!;
    expect(fourPro.bottom).toBeCloseTo(16 - 2.15 - 0.5, 9);
    expect(fourPro.top).toBeCloseTo(16 + 18.04 + 2, 9);
    expect(fourPro.x1 - fourPro.x0).toBeCloseTo(26.5 + 27.22 + 1, 9);
    // the 5 Max is 57mm wide: its opening is centred on its own board
    const max = boardOpening(on(57, { fromMm: -26.85, toMm: 26.45, bottomMm: -2.6, topMm: 18.04 }), 0, FACEPLATE_HEIGHT)!;
    expect(max.x1 - max.x0).toBeCloseTo(26.45 + 26.85 + 1, 9);
    expect(max.x0 - fourPro.x0).toBeCloseTo(0.5 + (27.22 - 26.85), 9);
    // 0.5 + 89 + 10: inside the 125mm tray's 117
    expect(depthOnTrayOf(on(56, { fromMm: -27.22, toMm: 26.5, bottomMm: -2.15, topMm: 18.04 }))).toBeCloseTo(99.5, 9);
  });

  it("centres a board with no cable side in its footprint: La Frite's opening sits over its own ports", () => {
    const frite: Device = {
      ...PI5,
      widthMm: 56,
      depthMm: 65,
      board: { layoutId: "libre-la-frite", cableSide: "none", partsAboveMm: 8.6, partsBelowMm: 3, ports: { fromMm: -21.33, toMm: 20.88, bottomMm: -3, topMm: 8.07 } },
    };
    expect(faceWidthOf(frite)).toBe(56);
    const o = boardOpening(frite, 0, FACEPLATE_HEIGHT)!;
    expect(o.x0).toBeCloseTo(28 - 21.33 - 0.5, 9);
    expect(o.x1).toBeCloseTo(28 + 20.88 + 0.5, 9);
    expect(o.bottom).toBeCloseTo(11 - 3 - 0.5, 9);
    expect(o.top).toBeCloseTo(11 + 8.07 + 2, 9);
  });

  it("follows the layout's standoffs: an ODROID-M1S's opening starts 16mm up, its Ethernet jack 1.7mm below the board", () => {
    const m1s: Device = {
      ...PI5,
      widthMm: 90,
      depthMm: 65,
      board: { layoutId: "odroid-m1s", cableSide: "right", partsAboveMm: 9.36, partsBelowMm: 5.52, ports: { fromMm: -44.07, toMm: 44.85, bottomMm: -1.68, topMm: 9.86 } },
    };
    const o = boardOpening(m1s, 0, FACEPLATE_HEIGHT)!;
    expect(o.bottom).toBeCloseTo(16 - 1.68 - 0.5, 9);
    expect(o.top).toBeCloseTo(16 + 9.86 + 2, 9);
    expect(o.x0).toBeCloseTo(45 - 44.07 - 0.5, 9); // cables right: the board starts at the footprint's left
  });

  it("is the Pi 5's ports plus 0.5mm at the sides and bottom and 2mm above, past its cable room: 36.75–89.95 across, 12.1–31.74 up", () => {
    const o = boardOpening(PI5, 10, FACEPLATE_HEIGHT)!;
    // footprint at 10; the board starts after 25mm of cable room, its centre 28mm in
    expect(o.x0).toBeCloseTo(10 + 25 + 28 - 25.75 - 0.5, 9);
    expect(o.x1).toBeCloseTo(10 + 25 + 28 + 26.45 + 0.5, 9);
    expect(o.bottom).toBeCloseTo(12.1, 9); // 0.5mm below a 1.6mm board's top
    expect(o.top).toBeCloseTo(31.74, 9); // room to tilt a board in under the top
  });

  it("sits at the left of the footprint when the cables go right", () => {
    const right = withCables("right");
    expect(boardOpening(right, 10, FACEPLATE_HEIGHT)!.x0).toBeCloseTo(10 + 28 - 25.75 - 0.5, 9);
  });

  it("is left out when the ports aren't measured", () => {
    expect(boardOpening({ ...PI5, board: { ...PI5.board!, ports: null } }, 10, FACEPLATE_HEIGHT)).toBeNull();
  });

  it("is cut through the generated faceplate", () => {
    const placement = { shelfId: TRAY_125.id, startU: 1, placedDevices: [{ deviceId: PI5.id, xPositionMm: 10 }] };
    const blank = generateFaceplateGeometry(TRAY_125, { ...placement, placedDevices: [] }, new Map(), new Map([[PI5.id, PI5]]));
    const cut = generateFaceplateGeometry(TRAY_125, placement, new Map(), new Map([[PI5.id, PI5]]));
    const removed = measurements.measureVolume(blank) - measurements.measureVolume(cut);
    // 53.2 × 19.64mm through the 5mm plate
    expect(removed).toBeCloseTo((26.45 + 25.75 + 1) * (31.74 - 12.1) * 5, 0);
  });
});

describe("the print list", () => {
  const PLAIN: Device = { ...BOX, widthMm: 100 };
  const devices = new Map<string, Device>([
    [PI5.id, PI5],
    ["sweet-potato", { ...PI5, id: "sweet-potato", name: "Libre Computer Sweet Potato" }],
    [PLAIN.id, PLAIN],
  ]);
  const standoffHardware = (holes: number) => [
    ["M3 heat-set inserts (M3 × 5 × 4mm)", PLATE_SCREWS],
    ["M3 × 6mm button-head screws", PLATE_SCREWS],
    ["M2.5 heat-set inserts (M2.5 × 3.5 × 4mm)", holes],
    ["M2.5 × 6mm screws", holes],
  ];
  const hardwareOf = (line: { hardware?: { label: string; count: number }[] }) => (line.hardware ?? []).map((l) => [l.label, l.count]);

  it("lists the tray, then a carrier plate for each board with that plate's own inserts and screws", () => {
    const list = printListFor(
      {
        shelfId: TRAY_125.id,
        startU: 1,
        placedDevices: [
          { deviceId: PI5.id, xPositionMm: 2.5 },
          { deviceId: "sweet-potato", xPositionMm: 90 },
          { deviceId: PLAIN.id, xPositionMm: 180 },
        ],
      },
      devices,
      125
    );
    expect(list.print[0]).toEqual({ label: "leftfootLabs tray, 125mm", count: 1, href: "/downloads/leftfootlabs-tray-10in-1u-125mm.stl", note: "print once; faceplates swap" });
    // Two boards on the same layout still get a line each.
    expect(list.print.slice(1).map((l) => [l.label, l.count, l.href, l.note])).toEqual([
      ["Carrier plate, Raspberry Pi Model B layout", 1, "/downloads/leftfootlabs-carrier-plate-raspberry-pi-model-b.stl", "Raspberry Pi 5"],
      ["Carrier plate, Raspberry Pi Model B layout", 1, "/downloads/leftfootlabs-carrier-plate-raspberry-pi-model-b.stl", "Libre Computer Sweet Potato"],
    ]);
    expect(hardwareOf(list.print[1])).toEqual(standoffHardware(4));
    expect(hardwareOf(list.print[2])).toEqual(standoffHardware(4));
  });

  it("keeps each board's mounting under its own plate: an ODROID-N2+ beside a Pi", () => {
    const n2: Device = { ...PI5, id: "n2", name: "Hardkernel ODROID-N2+", widthMm: 100, depthMm: 91, board: { ...PI5.board!, layoutId: "odroid-n2-plus", cableSide: "none" } };
    const list = printListFor(
      { shelfId: TRAY_125.id, startU: 1, placedDevices: [{ deviceId: n2.id, xPositionMm: 0 }, { deviceId: PI5.id, xPositionMm: 110 }] },
      new Map([...devices, [n2.id, n2]]),
      125
    );
    expect(list.print[1]).toMatchObject({ label: "Carrier plate, ODROID-N2+ layout", count: 1, href: "/downloads/leftfootlabs-carrier-plate-odroid-n2-plus.stl", note: "Hardkernel ODROID-N2+" });
    expect(hardwareOf(list.print[1])).toEqual([
      ["M3 heat-set inserts (M3 × 5 × 4mm)", PLATE_SCREWS],
      ["M3 × 6mm button-head screws", PLATE_SCREWS],
      ["M3 × 12mm button-head screws", 4],
    ]);
    // The N2+'s screws cut their own thread: no inserts in its posts.
    expect(list.print[1].hardware![2].note).toMatch(/self-tapping .*Ø2\.5 pilot holes, no inserts/);
    expect(list.print[2]).toMatchObject({ label: "Carrier plate, Raspberry Pi Model B layout", note: "Raspberry Pi 5" });
    expect(hardwareOf(list.print[2])).toEqual(standoffHardware(4));
  });

  it("lists M3 × 8mm screws and no board inserts for a LattePanda 3 Delta: its standoffs have plain pilots", () => {
    expect(plateHardware("lattepanda-3-delta").map((l) => [l.label, l.count])).toEqual([
      ["M3 heat-set inserts (M3 × 5 × 4mm)", PLATE_SCREWS],
      ["M3 × 6mm button-head screws", PLATE_SCREWS],
      ["M3 × 8mm button-head screws", 4],
    ]);
    expect(plateHardware("lattepanda-3-delta")[2].note).toMatch(/self-tapping into the standoffs' Ø2\.5 pilot holes, no inserts/);
  });

  it("counts each layout's own holes: an ODROID-M1S", () => {
    const m1s: Device = { ...PI5, id: "m1s", name: "Hardkernel ODROID-M1S", widthMm: 90, depthMm: 65, board: { ...PI5.board!, layoutId: "odroid-m1s", cableSide: "right" } };
    expect(plateHardware("odroid-m1s").map((l) => l.count)).toEqual([PLATE_SCREWS, PLATE_SCREWS, 4, 4]);
    const list = printListFor({ shelfId: TRAY_125.id, startU: 1, placedDevices: [{ deviceId: m1s.id, xPositionMm: 0 }] }, new Map([[m1s.id, m1s]]), 125);
    expect(list.print[1]).toMatchObject({ label: "Carrier plate, ODROID-M1S layout", href: "/downloads/leftfootlabs-carrier-plate-odroid-m1s.stl" });
  });

  it("lists M2.5 × 5mm screws for a board thinner than 1.2mm, so they don't bottom out: the LattePanda IOTA / V1", () => {
    const screws = plateHardware(LATTEPANDA_IOTA.id).find((l) => l.label.startsWith("M2.5 ×"))!;
    expect([screws.label, screws.count]).toEqual(["M2.5 × 5mm screws", 4]);
    expect(screws.note).toMatch(/1mm board/);
    // 1.2mm and thicker keep 6mm: the 2 Alpha's 1.2mm board leaves 4.8mm, the pilot's depth
    expect(plateHardware(LATTEPANDA_ALPHA.id).some((l) => l.label === "M2.5 × 6mm screws")).toBe(true);
  });

  it("puts every insert in a standoff at least 5.6mm across: 5.0mm deformed in the M2.5 insert test", () => {
    for (const layout of BOARD_LAYOUTS) {
      if (layout.mount.kind === "standoffs" && !layout.mount.selfTapping) expect(layout.mount.diameterMm, layout.id).toBeGreaterThanOrEqual(5.6);
    }
  });

  it("has no plates or hardware for a shelf without boards", () => {
    const list = printListFor({ shelfId: TRAY_125.id, startU: 1, placedDevices: [{ deviceId: PLAIN.id, xPositionMm: 10 }] }, devices, 125);
    expect(list.print).toHaveLength(1);
    expect(list.print[0].hardware).toBeUndefined();
  });
});
