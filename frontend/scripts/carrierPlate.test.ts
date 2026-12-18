import { describe, it, expect, beforeAll } from "vitest";
import type { Manifold as ManifoldT } from "manifold-3d";
import { gridPoints, loadManifold } from "./trayGeometry";
import {
  BOARD_FRONT_Y,
  BOARD_PILOT_DEPTH,
  BOARD_PILOT_DIAMETER,
  INSERT_CHANNEL_ROOF,
  INSERT_CHANNEL_WIDTH,
  PLATE_SLOT_LENGTH,
  PLATE_SLOT_WIDTH,
  PLATE_THICKNESS,
  RASPBERRY_PI_B,
  STANDOFF_DIAMETER,
  STANDOFF_HEIGHT,
  PLATE_FRAME,
  WINDOW_MARGIN,
  boardBottomZ,
  fitFootprint,
  footholdUnder,
  keepOuts,
  plateFootprint,
  plateHoneycomb,
  generateCarrierPlate,
  generateStandInBoard,
  plateScrewRows,
  plateSlotRows,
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
  it("is one closed solid with the board's outline: through it, two slots, the footprint's sole and toes, and the honeycomb", async () => {
    const cells = (await plateHoneycomb(pi)).decompose().length;
    expect(cells).toBeGreaterThan(40);
    expect(plate.genus()).toBe(2 + 5 + cells);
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

  it("cuts each slot clean through, from one foothold's outer edge to the next one's (34.7mm), and nowhere else", () => {
    expect(PLATE_SLOT_LENGTH).toBeCloseTo(GRID_PITCH_X + 9, 9);
    const end = PLATE_SLOT_LENGTH / 2;
    for (const y of plateScrewRows(pi)) {
      for (const x of [-end + 0.3, -GRID_PITCH_X / 2 - 4.5 + 0.3, -6, 0, 6, end - 0.3]) expect(solidAt(plate, x, y, 1.5)).toBe(false);
      expect(solidAt(plate, end + 0.3, y, 1.5)).toBe(true);
      expect(solidAt(plate, -end - 0.3, y, 1.5)).toBe(true);
      expect(solidAt(plate, 0, y + PLATE_SLOT_WIDTH / 2 + 0.3, 1.5)).toBe(true);
    }
  });

  it("cuts the largest footprint that fits, toes toward the ports, reading as a left foot from above", async () => {
    const { length, centerY } = await fitFootprint(pi);
    expect(length).toBe(50.5);
    const polys = plateFootprint(length, centerY);
    const centroid = (poly: [number, number][]) => [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length];
    const [sole, ...toes] = polys;
    const area = (poly: [number, number][]) => Math.abs(poly.reduce((a, p, i) => a + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1], 0) / 2);
    for (const toe of toes) expect(centroid(toe)[1]).toBeLessThan(centroid(sole)[1]); // toes forward
    const bigToe = toes.reduce((a, b) => (area(a) > area(b) ? a : b));
    expect(centroid(bigToe)[0]).toBeLessThan(0); // toes forward, seen from above: a left foot's big toe is on the left
    expect(solidAt(plate, ...(centroid(sole) as [number, number]), 1.5)).toBe(false);
  });

  it("keeps 2.5mm of plate round every standoff, slot and the footprint, and a 3mm frame, clear of every window", async () => {
    const { CrossSection } = await loadManifold();
    const { length, centerY } = await fitFootprint(pi);
    const foot = new CrossSection(plateFootprint(length, centerY));
    const honeycomb = await plateHoneycomb(pi);
    const windows = CrossSection.union([foot, honeycomb]);
    expect(windows.intersect(await keepOuts(pi)).area()).toBeLessThan(1e-6);
    // ...and a 2.5mm rib between the footprint and the honeycomb round it.
    expect(honeycomb.intersect(foot.offset(WINDOW_MARGIN - 0.01, "Round", 2, 48)).area()).toBeLessThan(1e-6);
    const inner = CrossSection.square([pi.widthMm - 2 * PLATE_FRAME, pi.depthMm - 2 * PLATE_FRAME]).translate([-pi.widthMm / 2 + PLATE_FRAME, PLATE_FRAME]);
    expect(windows.subtract(inner).area()).toBeLessThan(1e-6);
    expect(WINDOW_MARGIN).toBe(2.5);
  });

  it("weighs about 11g — under two thirds of the solid plate's 18g", () => {
    expect((plate.volume() / 1000) * 1.27).toBeLessThan(11.5);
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

describe("carrier plate's insert channels", () => {
  it("clears a proud M3 insert under each slot with a 45° roof, and rests on the boss's ring round it", () => {
    expect(INSERT_CHANNEL_WIDTH).toBe(6);
    expect(INSERT_CHANNEL_ROOF).toBeCloseTo(1.3, 9);
    const travel = (PLATE_SLOT_LENGTH - PLATE_SLOT_WIDTH) / 2;
    for (const y of plateScrewRows(pi)) {
      for (const x of [-travel, 0, travel]) {
        // the roof at the insert's outer edge (2.5mm out): open below 0.5mm, plate above
        expect(solidAt(plate, x, y + 2.5, 0.3)).toBe(false);
        expect(solidAt(plate, x, y + 2.5, 0.7)).toBe(true);
        // nearer the screw, higher: open at 0.8mm, 2mm out
        expect(solidAt(plate, x, y + 2, 0.8)).toBe(false);
        // past the channel, over the boss's ring (to 4.5mm): plate down to the boss
        expect(solidAt(plate, x, y + 3.3, 0.1)).toBe(true);
        expect(solidAt(plate, x, y - 3.3, 0.1)).toBe(true);
      }
    }
  });

  it("runs under every grid row the plate covers, out through both sides", () => {
    const rows = plateSlotRows(pi);
    expect(rows.length).toBe(3); // screwed at the first and last, a loose row of bosses between
    const edge = pi.widthMm / 2;
    for (const y of rows) {
      for (const x of [-edge + 0.5, -edge + 4, 0, edge - 4, edge - 0.5]) {
        expect(solidAt(plate, x, y + 2.5, 0.3)).toBe(false);
        expect(solidAt(plate, x, y - 2.5, 0.3)).toBe(false);
      }
      // and the plate's frame comes down beside it, onto the boss's ring
      for (const x of [-edge + 0.5, edge - 0.5]) {
        expect(solidAt(plate, x, y + 3.3, 0.1)).toBe(true);
        expect(solidAt(plate, x, y - 3.3, 0.1)).toBe(true);
      }
    }
  });

  it("has no ledge over air: going up, the channel only ever narrows", () => {
    const y = plateScrewRows(pi)[0];
    let lastOpen = Infinity;
    for (let z = 0.05; z < 1.15; z += 0.1) {
      let open = 0;
      for (let d = 1.75; d < 3.5; d += 0.05) if (!solidAt(plate, 0, y + d, z)) open = d;
      expect(open).toBeLessThanOrEqual(lastOpen + 1e-9);
      expect(open).toBeCloseTo(3 - z, 0); // 45°: the opening shrinks as fast as it rises
      lastOpen = open;
    }
  });
});

describe("stand-in board", () => {
  it("has the board's outline and holes", () => {
    // four holes, plus one through the port block: in at its open back,
    // out through its open underside past the board's edge
    expect(board.genus()).toBe(5);
    for (const [hx, hy] of pi.holes) {
      expect(solidAt(board, hx - 28, hy, 0.8)).toBe(false);
      // printed 0.3mm over the Pi's 2.7mm, so an M2.5 passes as through a real board
      expect(solidAt(board, hx - 28 + 1.38, hy, 0.8)).toBe(false);
      expect(solidAt(board, hx - 28 + 1.62, hy, 0.8)).toBe(true);
    }
    expect(pi.holeDiameterMm).toBe(2.7); // the board's own data stays true
    expect(solidAt(board, 0, 40, 0.8)).toBe(true);
    expect(solidAt(board, 0, 40, pi.pcbThicknessMm + 0.5)).toBe(false);
  });

  it("carries the Pi 5's port cluster as a shell: 52.2mm across, up to 18.74mm, 3.89mm past the port edge", () => {
    const p = pi.standInPorts;
    const box = board.boundingBox();
    expect(solidAt(board, p.fromMm + 0.5, -p.overhangMm + 0.5, 10)).toBe(true); // the block's left and right edges
    expect(solidAt(board, p.fromMm - 0.5, -p.overhangMm + 0.5, 10)).toBe(false);
    expect(solidAt(board, p.toMm - 0.5, -p.overhangMm + 0.5, 10)).toBe(true);
    expect(solidAt(board, p.toMm + 0.5, -p.overhangMm + 0.5, 10)).toBe(false);
    expect(box.min[1]).toBeCloseTo(-p.overhangMm, 6);
    expect(box.max[2]).toBeCloseTo(p.topMm, 6);
    // front face solid from the board's top to the block's top, in front of the board
    expect(solidAt(board, 0, -p.overhangMm + 0.5, pi.pcbThicknessMm + 0.2)).toBe(true);
    expect(solidAt(board, 0, -p.overhangMm + 0.5, p.topMm - 0.2)).toBe(true);
    expect(solidAt(board, p.fromMm + 0.5, 5, 10)).toBe(true); // side wall
    expect(solidAt(board, 0, 5, 10)).toBe(false); // hollow inside
    expect(solidAt(board, 0, -p.overhangMm + 0.5, pi.pcbThicknessMm - 0.2)).toBe(false); // nothing under the overhang
    expect(solidAt(board, 0, -p.overhangMm + 3, 5)).toBe(false); // open underneath, past the front wall
  });
});
