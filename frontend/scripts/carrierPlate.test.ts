import { describe, it, expect, beforeAll } from "vitest";
import type { Manifold as ManifoldT } from "manifold-3d";
import { gridPoints, loadManifold } from "./trayGeometry";
import {
  BOARD_FRONT_Y,
  BOARD_PILOT_DEPTH,
  BOARD_PILOT_DIAMETER,
  PLATE_SLOT_WIDTH,
  PLATE_THICKNESS,
  RASPBERRY_PI_B,
  STANDOFF_DIAMETER,
  STANDOFF_HEIGHT,
  boardBottomZ,
  footholdUnder,
  generateCarrierPlate,
  generateStandInBoard,
  plateScrewRows,
} from "./carrierPlate";
import { FACEPLATE_THICKNESS, GRID_FIRST_ROW_Y, GRID_PITCH_X, GRID_PITCH_Y, GRID_TOP_Z, TRAY_DEPTHS } from "../src/lib/trayFit";

const pi = RASPBERRY_PI_B;
let plate: ManifoldT;
let board: ManifoldT;
let solidAt: (part: ManifoldT, x: number, y: number, z: number) => boolean;

beforeAll(async () => {
  const { Manifold } = await loadManifold();
  plate = await generateCarrierPlate(pi);
  board = await generateStandInBoard(pi);
  solidAt = (part, x, y, z) => part.intersect(Manifold.cube([0.1, 0.1, 0.1], true).translate([x, y, z])).volume() > 0;
});

describe("the grid the plates bolt to", () => {
  it("is where the tray generator puts its bosses, on every depth", () => {
    for (const depth of TRAY_DEPTHS) {
      for (const [x, y] of gridPoints(depth)) {
        const column = x / GRID_PITCH_X;
        const row = (y - GRID_FIRST_ROW_Y) / GRID_PITCH_Y;
        expect(column).toBeCloseTo(Math.round(column), 9);
        expect(row).toBeCloseTo(Math.round(row), 9);
      }
      expect(Math.min(...gridPoints(depth).map(([, y]) => y))).toBeCloseTo(GRID_FIRST_ROW_Y, 9);
    }
  });
});

describe("Raspberry Pi Model B layout", () => {
  it("matches the mechanical drawing: 85 × 56mm, Ø2.7 holes 58 × 49mm apart, 3.5mm in from the far end", () => {
    expect([pi.widthMm, pi.depthMm, pi.holeDiameterMm]).toEqual([56, 85, 2.7]);
    const xs = pi.holes.map(([x]) => x);
    const ys = pi.holes.map(([, y]) => y);
    expect(Math.max(...xs) - Math.min(...xs)).toBe(49);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(58);
    expect(Math.min(...xs)).toBe(3.5);
    expect(pi.depthMm - Math.max(...ys)).toBe(3.5);
  });
});

describe("carrier plate", () => {
  it("is one closed solid with the board's outline: two slots are its only through-holes", () => {
    expect(plate.genus()).toBe(2);
    const box = plate.boundingBox();
    expect(box.min[0]).toBeCloseTo(-28, 6);
    expect(box.max[0]).toBeCloseTo(28, 6);
    expect(box.max[1]).toBeCloseTo(85, 6);
    expect(box.max[2]).toBeCloseTo(PLATE_THICKNESS + STANDOFF_HEIGHT, 6);
  });

  it("puts a standoff under every board hole, each with a blind pilot for an M2.5 insert", () => {
    const top = PLATE_THICKNESS + STANDOFF_HEIGHT;
    const wall = (BOARD_PILOT_DIAMETER / 2 + STANDOFF_DIAMETER / 2) / 2;
    for (const [hx, hy] of pi.holes) {
      const x = hx - pi.widthMm / 2;
      expect(solidAt(plate, x + wall, hy, top - 0.2)).toBe(true);
      expect(solidAt(plate, x + wall, hy, top + 0.2)).toBe(false);
      expect(solidAt(plate, x, hy, top - 0.5)).toBe(false);
      expect(solidAt(plate, x, hy, top - BOARD_PILOT_DEPTH + 0.2)).toBe(false);
      expect(solidAt(plate, x, hy, top - BOARD_PILOT_DEPTH - 0.3)).toBe(true);
    }
  });

  it("lines its M3 slots up with grid rows, the board's port edge 0.5mm behind the faceplate", () => {
    expect(BOARD_FRONT_Y).toBe(FACEPLATE_THICKNESS + 0.5);
    const [front, back] = plateScrewRows(pi);
    for (const y of [front, back]) {
      const row = (y + BOARD_FRONT_Y - GRID_FIRST_ROW_Y) / GRID_PITCH_Y;
      expect(row).toBeCloseTo(Math.round(row), 9);
    }
    expect(front).toBeCloseTo(13.95, 2); // the tray's first row
    expect(back - front).toBeCloseTo(2 * GRID_PITCH_Y, 9); // and the third, 59.3mm on
  });

  it("cuts each slot clean through, one grid column long, and nowhere else", () => {
    for (const y of plateScrewRows(pi)) {
      for (const x of [-GRID_PITCH_X / 2, -6, 0, 6, GRID_PITCH_X / 2]) expect(solidAt(plate, x, y, 1.5)).toBe(false);
      expect(solidAt(plate, GRID_PITCH_X / 2 + PLATE_SLOT_WIDTH / 2 + 0.3, y, 1.5)).toBe(true);
      expect(solidAt(plate, 0, y + PLATE_SLOT_WIDTH / 2 + 0.3, 1.5)).toBe(true);
    }
    expect(solidAt(plate, 0, 43.6, 1.5)).toBe(true); // the middle row isn't slotted
  });

  it("lands a foothold in its slots wherever the board sits across the tray", () => {
    for (let x = -75; x <= 75; x += 0.25) {
      const foothold = footholdUnder(x);
      expect(Math.abs(foothold - x)).toBeLessThanOrEqual(GRID_PITCH_X / 2 + 1e-9);
      expect(gridPoints(125).some(([gx]) => Math.abs(gx - foothold) < 1e-9)).toBe(true);
    }
  });

  it("puts the board's underside 13.5mm up: boss tops, plate, standoffs", () => {
    expect(GRID_TOP_Z).toBe(5.5);
    expect(boardBottomZ()).toBeCloseTo(13.5, 9);
  });
});

describe("stand-in board", () => {
  it("has the board's outline and holes, and a ridge along the port edge", () => {
    expect(board.genus()).toBe(4);
    for (const [hx, hy] of pi.holes) expect(solidAt(board, hx - 28, hy, 0.8)).toBe(false);
    expect(solidAt(board, 0, 40, 0.8)).toBe(true);
    expect(solidAt(board, 0, 1.5, pi.pcbThicknessMm + 0.5)).toBe(true);
    expect(solidAt(board, 0, 40, pi.pcbThicknessMm + 0.5)).toBe(false);
  });
});
