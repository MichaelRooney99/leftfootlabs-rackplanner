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
  LIBRE_LA_FRITE,
  ODROID_N2_PLUS,
  LATTEPANDA_3_DELTA,
  ORANGE_PI_ZERO_3,
  ORANGE_PI_5,
  ORANGE_PI_5_PLUS,
  RADXA_ROCK_5B,
  LATTEPANDA_IOTA,
  LATTEPANDA_ALPHA,
  LATTEPANDA_SIGMA,
  ORANGE_PI_89,
  railStripRects,
  ODROID_M1S,
  PLATE_FRAME,
  WINDOW_MARGIN,
  boardBottomZ,
  footholdUnder,
  keepOuts,
  plateHoneycomb,
  generateCarrierPlate,
  generateStandInBoard,
  plateScrewRows,
  plateSlotHalfTravel,
  plateSlots,
  plateSlotRows,
} from "./carrierPlate";
import { FACEPLATE_THICKNESS, GRID_FIRST_ROW_Y, GRID_PITCH_X, GRID_PITCH_Y, GRID_TOP_Z, TRAY_DEPTHS } from "../src/lib/trayFit";

const pi = RASPBERRY_PI_B;
let plate: ManifoldT;
let board: ManifoldT;
let m1sPlate: ManifoldT;
let m1sBoard: ManifoldT;
let fritePlate: ManifoldT;
let friteBoard: ManifoldT;
let n2Plate: ManifoldT;
let deltaPlate: ManifoldT;
let deltaBoard: ManifoldT;
let zero3Plate: ManifoldT;
let opi5Plate: ManifoldT;
let opi5PlusPlate: ManifoldT;
let opi5PlusBoard: ManifoldT;
let rock5bPlate: ManifoldT;
let iotaPlate: ManifoldT;
let alphaPlate: ManifoldT;
let alphaBoard: ManifoldT;
let sigmaPlate: ManifoldT;
let opi89Plate: ManifoldT;
let sigmaBoard: ManifoldT;
let solidAt: (part: ManifoldT, x: number, y: number, z: number) => boolean;

beforeAll(async () => {
  const { Manifold } = await loadManifold();
  plate = await generateCarrierPlate(pi);
  board = await generateStandInBoard(pi);
  m1sPlate = await generateCarrierPlate(ODROID_M1S);
  m1sBoard = await generateStandInBoard(ODROID_M1S);
  fritePlate = await generateCarrierPlate(LIBRE_LA_FRITE);
  friteBoard = await generateStandInBoard(LIBRE_LA_FRITE);
  n2Plate = await generateCarrierPlate(ODROID_N2_PLUS);
  deltaPlate = await generateCarrierPlate(LATTEPANDA_3_DELTA);
  deltaBoard = await generateStandInBoard(LATTEPANDA_3_DELTA);
  zero3Plate = await generateCarrierPlate(ORANGE_PI_ZERO_3);
  opi5Plate = await generateCarrierPlate(ORANGE_PI_5);
  opi5PlusPlate = await generateCarrierPlate(ORANGE_PI_5_PLUS);
  opi5PlusBoard = await generateStandInBoard(ORANGE_PI_5_PLUS);
  rock5bPlate = await generateCarrierPlate(RADXA_ROCK_5B);
  iotaPlate = await generateCarrierPlate(LATTEPANDA_IOTA);
  alphaPlate = await generateCarrierPlate(LATTEPANDA_ALPHA);
  alphaBoard = await generateStandInBoard(LATTEPANDA_ALPHA);
  sigmaPlate = await generateCarrierPlate(LATTEPANDA_SIGMA);
  opi89Plate = await generateCarrierPlate(ORANGE_PI_89);
  sigmaBoard = await generateStandInBoard(LATTEPANDA_SIGMA);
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
  it("is one closed solid with the board's outline: through it, three slots and the honeycomb", async () => {
    const cells = (await plateHoneycomb(pi)).decompose().length;
    expect(cells).toBeGreaterThan(40);
    expect(plate.genus()).toBe(3 + cells);
    const box = plate.boundingBox();
    expect(box.min[0]).toBeCloseTo(-28, 6);
    expect(box.max[0]).toBeCloseTo(28, 6);
    expect(box.max[1]).toBeCloseTo(85, 6);
    expect(box.max[2]).toBeCloseTo(PLATE_THICKNESS + pi.mount.heightMm, 6);
  });

  it("puts a standoff under every board hole, each with a blind pilot for an M2.5 insert", () => {
    const top = PLATE_THICKNESS + pi.mount.heightMm;
    const wall = (BOARD_PILOT_DIAMETER / 2 + (pi.mount as { diameterMm: number }).diameterMm / 2) / 2;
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

  it("cuts a slot clean through at every grid row it covers, to 3mm from the plate's sides, and nowhere else", () => {
    expect(PLATE_SLOT_LENGTH).toBeCloseTo(GRID_PITCH_X + 9, 9); // the shortest a slot may be
    const end = pi.widthMm / 2 - PLATE_FRAME; // 25: 50mm long on a Pi
    expect(2 * plateSlotHalfTravel(pi) + PLATE_SLOT_WIDTH).toBeCloseTo(2 * end, 9);
    expect(2 * end).toBeGreaterThan(PLATE_SLOT_LENGTH);
    for (const y of plateSlotRows(pi)) {
      for (const x of [-end + 0.3, -20, -6, 0, 6, 20, end - 0.3]) expect(solidAt(plate, x, y, 1.5)).toBe(false);
      expect(solidAt(plate, end + 0.3, y, 1.5)).toBe(true);
      expect(solidAt(plate, -end - 0.3, y, 1.5)).toBe(true);
      expect(solidAt(plate, 0, y + PLATE_SLOT_WIDTH / 2 + 0.3, 1.5)).toBe(true);
    }
  });

  it("keeps 2.5mm of plate round every standoff and slot, and a 3mm frame, clear of every window", async () => {
    const { CrossSection } = await loadManifold();
    const honeycomb = await plateHoneycomb(pi);
    expect(honeycomb.intersect(await keepOuts(pi)).area()).toBeLessThan(1e-6);
    const inner = CrossSection.square([pi.widthMm - 2 * PLATE_FRAME, pi.depthMm - 2 * PLATE_FRAME]).translate([-pi.widthMm / 2 + PLATE_FRAME, PLATE_FRAME]);
    expect(honeycomb.subtract(inner).area()).toBeLessThan(1e-6);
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
    expect(boardBottomZ(pi)).toBeCloseTo(13.5, 9);
    expect(boardBottomZ(ODROID_M1S)).toBeCloseTo(18.5, 9);
  });
});

describe("carrier plate's insert channels", () => {
  it("clears a proud M3 insert under each slot with a 45° roof, and rests on the boss's ring round it", () => {
    expect(INSERT_CHANNEL_WIDTH).toBe(6);
    expect(INSERT_CHANNEL_ROOF).toBeCloseTo(1.3, 9);
    const travel = plateSlotHalfTravel(pi);
    for (const y of plateSlotRows(pi)) {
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

  it("runs under every grid row the plate covers, closing round the slot's ends inside the frame", () => {
    const rows = plateSlotRows(pi);
    expect(rows.length).toBe(3); // screwed at the first and last, a slot between too
    const end = pi.widthMm / 2 - PLATE_FRAME; // the slot's ends
    for (const y of rows) {
      // past the slot's end the channel still clears an insert's edge...
      for (const x of [-end - 0.5, end + 0.5]) expect(solidAt(plate, x, y, 0.3)).toBe(false);
      // ...then closes before the plate's side, which comes down solid
      for (const x of [-pi.widthMm / 2 + 0.5, pi.widthMm / 2 - 0.5]) {
        expect(solidAt(plate, x, y, 0.1)).toBe(true);
        expect(solidAt(plate, x, y + 3.3, 0.1)).toBe(true);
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

describe("ODROID-M1S plate", () => {
  const m1s = ODROID_M1S;
  const centred = ([x, y]: [number, number]): [number, number] => [x - m1s.widthMm / 2, y];

  it("matches Hardkernel's drawing: 90 × 65mm, Ø3.3 holes in no rectangle, the Ethernet notch at the front left", () => {
    expect([m1s.widthMm, m1s.depthMm, m1s.holeDiameterMm, m1s.pcbThicknessMm]).toEqual([90, 65, 3.3, 1.22]);
    expect(m1s.holes).toEqual([
      [22.8, 9.9],
      [73.4, 13],
      [3.5, 61.5],
      [86.5, 61.5],
    ]);
    expect(m1s.notches).toEqual([[3.2, 0, 16.8, 7.9]]);
    // the stand-in has the notch, like the board; the plate, 10mm below, doesn't need it
    expect(solidAt(m1sBoard, -35, 4, 0.5)).toBe(false);
    expect(solidAt(m1sBoard, -35, 9, 0.5)).toBe(true);
    expect(solidAt(m1sBoard, -43.5, 4, 0.5)).toBe(true);
    expect(solidAt(m1sPlate, -35, 1.5, 0.5)).toBe(true);
  });

  it("stands the board on 10mm standoffs, 6mm across, each with a pilot for an M2.5 insert", () => {
    expect(m1s.mount).toEqual({ kind: "standoffs", heightMm: 10, diameterMm: 6 });
    const top = PLATE_THICKNESS + 10;
    expect(m1sPlate.boundingBox().max[2]).toBeCloseTo(top, 6);
    for (const hole of m1s.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(m1sPlate, x + 2.3, y, top - 0.2)).toBe(true);
      expect(solidAt(m1sPlate, x + 3.1, y, top - 0.2)).toBe(false); // 6mm, not 6.4
      expect(solidAt(m1sPlate, x, y, top - 0.5)).toBe(false);
    }
  });

  it("shortens the front slot to the stretch between the two standoffs beside it, still long enough to reach a foothold", () => {
    const [front, back] = plateSlots(m1s);
    expect(plateSlots(m1s)).toHaveLength(2);
    expect(front.y).toBeCloseTo(13.95, 2);
    // 2.5mm of plate kept round each standoff: centres 7.2mm off the slot's end circles
    const keepOff = 3 + 2.5 + PLATE_SLOT_WIDTH / 2;
    expect(front.from).toBeCloseTo(-22.2 + Math.sqrt(keepOff ** 2 - 4.05 ** 2), 6);
    expect(front.to).toBeCloseTo(28.4 - Math.sqrt(keepOff ** 2 - 0.95 ** 2), 6);
    expect(front.to - front.from + PLATE_SLOT_WIDTH).toBeGreaterThanOrEqual(PLATE_SLOT_LENGTH); // 40.9mm
    // the back row clears every standoff: nearly the plate's width
    expect([back.from, back.to]).toEqual([-plateSlotHalfTravel(m1s), plateSlotHalfTravel(m1s)]);
    expect(plateScrewRows(m1s)).toEqual([front.y, back.y]);
    // cut where it says, and not past
    expect(solidAt(m1sPlate, front.from + 0.5, front.y, 1.5)).toBe(false);
    expect(solidAt(m1sPlate, front.from - PLATE_SLOT_WIDTH / 2 - 0.3, front.y, 1.5)).toBe(true);
    expect(solidAt(m1sPlate, front.to - 0.5, front.y, 1.5)).toBe(false);
    expect(solidAt(m1sPlate, front.to + PLATE_SLOT_WIDTH / 2 + 0.3, front.y, 1.5)).toBe(true);
  });

  it("keeps its honeycomb clear of standoffs and slots, inside the frame", async () => {
    const honeycomb = await plateHoneycomb(m1s);
    expect(honeycomb.decompose().length).toBeGreaterThan(30);
    expect(honeycomb.intersect(await keepOuts(m1s)).area()).toBeLessThan(1e-6);
  });

  it("carries the whole port edge on its stand-in, Ethernet to USB 3.0, 9.86mm above the board's underside", () => {
    const p = m1s.standInPorts!;
    expect([p.fromMm, p.toMm, p.topMm]).toEqual([-44.07, 44.85, 9.86]);
    expect(m1sBoard.boundingBox().max[2]).toBeCloseTo(9.86, 6);
    expect(solidAt(m1sBoard, 0, -p.overhangMm + 0.5, 9.5)).toBe(true);
  });
});

describe("La Frite plate", () => {
  const frite = LIBRE_LA_FRITE;

  it("takes Libre's published spacing, 58 × 49mm, 3.5mm in from every edge, on 5mm standoffs 5.6mm across", () => {
    expect([frite.widthMm, frite.depthMm, frite.pcbThicknessMm]).toEqual([56, 65, 1.2]);
    expect(frite.mount).toEqual({ kind: "standoffs", heightMm: 5, diameterMm: 5.6 });
    const xs = [...new Set(frite.holes.map(([x]) => x))];
    const ys = [...new Set(frite.holes.map(([, y]) => y))];
    expect(xs[1] - xs[0]).toBeCloseTo(49, 9);
    expect(ys[1] - ys[0]).toBeCloseTo(58, 9);
    const top = PLATE_THICKNESS + 5;
    for (const [hx, hy] of frite.holes) {
      const x = hx - frite.widthMm / 2;
      expect(solidAt(fritePlate, x + 2.6, hy, top - 0.2)).toBe(true);
      expect(solidAt(fritePlate, x + 2.95, hy, top - 0.2)).toBe(false); // 5.6mm across
    }
  });

  it("gets two full slots, its standoffs being clear of both rows", () => {
    expect(plateSlots(frite).map((slot) => [slot.from, slot.to])).toEqual([
      [-plateSlotHalfTravel(frite), plateSlotHalfTravel(frite)],
      [-plateSlotHalfTravel(frite), plateSlotHalfTravel(frite)],
    ]);
  });

  it("cuts the Ethernet jack's stepped cutout into the stand-in only", () => {
    expect(solidAt(friteBoard, 24 - 28, 1.5, 0.5)).toBe(false); // the wide step at the edge
    expect(solidAt(friteBoard, 24 - 28, 8, 0.5)).toBe(false); // the narrower step behind it
    expect(solidAt(friteBoard, 16 - 28, 8, 0.5)).toBe(true); // beside the narrow step
    expect(solidAt(friteBoard, 24 - 28, 12, 0.5)).toBe(true); // behind the cutout
    expect(solidAt(fritePlate, 24 - 28, 1.5, 0.5)).toBe(true);
  });
});

describe("ODROID-N2+ plate (a board on its own heatsink)", () => {
  const n2 = ODROID_N2_PLUS;
  const mount = n2.mount as Extract<typeof n2.mount, { kind: "heatsink" }>;
  const centred = ([x, y]: [number, number]): [number, number] => [x - n2.widthMm / 2, y];

  it("is the heatsink's 100 × 91mm, with the board's holes 83.5 × 58mm apart, 29mm back", () => {
    expect([n2.widthMm, n2.depthMm]).toEqual([100, 91]);
    expect(mount.kind).toBe("heatsink");
    expect(n2.standInPorts).toBeNull();
    const xs = [...new Set(n2.holes.map(([x]) => x))];
    const ys = [...new Set(n2.holes.map(([, y]) => y))];
    expect(xs[1] - xs[0]).toBeCloseTo(83.5, 9);
    expect(ys).toEqual([29, 87]);
  });

  it("stands the rails on 1.5mm strips along both sides, so the fins (1mm above the rails' feet) clear a button head by 0.85mm", () => {
    expect(mount.railStrips).toEqual({ heightMm: 1.5, widthMm: 4, insetMm: 1 });
    expect(1 + mount.railStrips.heightMm - 1.65).toBeCloseTo(0.85, 9);
    const stripTop = PLATE_THICKNESS + mount.railStrips.heightMm;
    for (const [x0, x1] of railStripRects(n2)) {
      for (const y of [2, 45, 89]) {
        expect(solidAt(n2Plate, (x0 + x1) / 2, y, stripTop - 0.2)).toBe(true);
        expect(solidAt(n2Plate, (x0 + x1) / 2, y, stripTop + 0.2)).toBe(false);
      }
    }
    // the rail feet (2.3 to 4mm in from each side) land on them
    expect(railStripRects(n2)).toEqual([
      [-49, -45],
      [45, 49],
    ]);
    // between the strips, just the plate
    expect(solidAt(n2Plate, 0, 60, PLATE_THICKNESS + 0.2)).toBe(false);
  });

  it("puts a 7.5mm post under each board hole, up to the heatsink's base, with a plain Ø2.5 pilot the whole post deep", () => {
    expect(mount.heightMm).toBe(13.5); // 12mm of heatsink on 1.5mm strips
    const top = PLATE_THICKNESS + mount.postHeightMm;
    expect(n2Plate.boundingBox().max[2]).toBeCloseTo(top, 6);
    for (const hole of n2.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(n2Plate, x + 2.8, y, top - 0.2)).toBe(true);
      expect(solidAt(n2Plate, x + 1.0, y, top - 0.2)).toBe(false); // the pilot
      expect(solidAt(n2Plate, x + 1.0, y, PLATE_THICKNESS + 0.5)).toBe(false); // all the way down the post
      expect(solidAt(n2Plate, x, y, PLATE_THICKNESS - 0.5)).toBe(true); // but not through the plate
    }
  });

  it("gets slots in all three rows, stopping short of the strips", () => {
    const slots = plateSlots(n2);
    expect(slots.map((slot) => slot.y)).toHaveLength(3);
    for (const slot of slots) {
      expect(slot.to - slot.from + PLATE_SLOT_WIDTH).toBeGreaterThan(PLATE_SLOT_LENGTH);
      expect(slot.from - PLATE_SLOT_WIDTH / 2).toBeGreaterThan(-45);
      expect(slot.to + PLATE_SLOT_WIDTH / 2).toBeLessThan(45);
    }
  });

  it("keeps its honeycomb off the strips, posts and slots", async () => {
    expect((await plateHoneycomb(n2)).intersect(await keepOuts(n2)).area()).toBeLessThan(1e-6);
  });
});

describe("LattePanda 3 Delta plate (standoffs too close to the M.2 sockets for inserts)", () => {
  const delta = LATTEPANDA_3_DELTA;
  const mount = delta.mount as Extract<typeof delta.mount, { kind: "standoffs" }>;
  const centred = ([x, y]: [number, number]): [number, number] => [x - delta.widthMm / 2, y];

  it("matches LattePanda's model: 78 × 125mm, Ø3.2 holes 71 × 118mm apart, 3.5mm in from every edge", () => {
    expect([delta.widthMm, delta.depthMm, delta.pcbThicknessMm]).toEqual([78, 125, 1.2]);
    expect(delta.holeDiameterMm).toBe(3.2);
    const xs = [...new Set(delta.holes.map(([x]) => x))];
    const ys = [...new Set(delta.holes.map(([, y]) => y))];
    expect(xs).toEqual([3.5, 74.5]);
    expect(ys).toEqual([3.5, 121.5]);
    const box = deltaPlate.boundingBox();
    expect(box.max[0] - box.min[0]).toBeCloseTo(78, 6);
    expect(box.max[1] - box.min[1]).toBeCloseTo(125, 6);
  });

  it("stands the board on 10mm standoffs, 5mm across, each with a plain Ø2.5 pilot the whole standoff deep, for M3 screws", () => {
    expect(mount).toEqual({ kind: "standoffs", heightMm: 10, diameterMm: 5, selfTapping: { pilotDiameterMm: 2.5, screw: "M3 × 8mm button-head screws" } });
    const top = PLATE_THICKNESS + mount.heightMm;
    expect(deltaPlate.boundingBox().max[2]).toBeCloseTo(top, 6);
    for (const hole of delta.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(deltaPlate, x + 2.3, y, top - 0.2)).toBe(true); // the standoff's wall
      expect(solidAt(deltaPlate, x + 2.7, y, top - 0.2)).toBe(false); // 5mm across
      expect(solidAt(deltaPlate, x + 1.0, y, top - 0.2)).toBe(false); // the pilot
      expect(solidAt(deltaPlate, x + 1.0, y, PLATE_THICKNESS + 0.5)).toBe(false); // all the way down the standoff
      expect(solidAt(deltaPlate, x, y, PLATE_THICKNESS - 0.5)).toBe(true); // but not through the plate
    }
  });

  it("gets a full-width slot in each of its four rows, screwed down at the first and last", () => {
    const slots = plateSlots(delta);
    expect(slots).toHaveLength(4);
    for (const slot of slots) expect(slot.to - slot.from + PLATE_SLOT_WIDTH).toBeGreaterThan(PLATE_SLOT_LENGTH);
    expect(plateScrewRows(delta)).toHaveLength(2);
  });

  it("keeps its honeycomb off the standoffs and slots", async () => {
    expect((await plateHoneycomb(delta)).intersect(await keepOuts(delta)).area()).toBeLessThan(1e-6);
  });

  it("has a stand-in with the RJ45's notch and a port block 59.84mm across, 9.69mm up", () => {
    expect(delta.standInPorts).toMatchObject({ fromMm: -30.42, toMm: 29.42, topMm: 9.69, overhangMm: 4.3 });
    // the notch: no board behind the RJ45 between the front holes, 5mm back
    expect(solidAt(deltaBoard, 40.5 - 39, 5, 0.6)).toBe(false);
    expect(solidAt(deltaBoard, 20 - 39, 5, 0.6)).toBe(true);
  });
});

describe("Orange Pi Zero 3 plate", () => {
  const zero3 = ORANGE_PI_ZERO_3;
  const centred = ([x, y]: [number, number]): [number, number] => [x - zero3.widthMm / 2, y];

  it("matches Orange Pi's model and artwork: 55 × 50.2mm, Ø3 holes 49.9 × 45.1mm apart, 2.55mm in", () => {
    expect([zero3.widthMm, zero3.depthMm, zero3.pcbThicknessMm, zero3.cornerRadiusMm]).toEqual([55, 50.2, 1.2, 2]);
    const xs = [...new Set(zero3.holes.map(([x]) => x))];
    const ys = [...new Set(zero3.holes.map(([, y]) => y))];
    expect(xs[1] - xs[0]).toBeCloseTo(49.9, 9);
    expect(ys[1] - ys[0]).toBeCloseTo(45.1, 9);
    expect(xs[0]).toBe(2.55);
    expect(ys[0]).toBe(2.55);
  });

  it("stands the board on 5mm standoffs, 5.6mm across with an M2.5 insert's pilot, reaching just past the board's edge", () => {
    expect(zero3.mount).toEqual({ kind: "standoffs", heightMm: 5, diameterMm: 5.6 });
    const top = PLATE_THICKNESS + 5;
    const box = zero3Plate.boundingBox();
    expect(box.max[2]).toBeCloseTo(top, 6);
    expect(box.max[0] - box.min[0]).toBeCloseTo(55 + 2 * (2.8 - 2.55), 6); // 0.25mm past each side
    for (const hole of zero3.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(zero3Plate, x, y + 2.2, top - 0.2)).toBe(true); // the wall
      expect(solidAt(zero3Plate, x + 1.0, y, top - 0.2)).toBe(false); // the pilot
      expect(solidAt(zero3Plate, x + 1.0, y, top - BOARD_PILOT_DEPTH + 0.2)).toBe(false);
    }
  });

  it("gets a slot in both its rows, the back one short of the standoffs", () => {
    const slots = plateSlots(zero3);
    expect(slots).toHaveLength(2);
    for (const slot of slots) expect(slot.to - slot.from + PLATE_SLOT_WIDTH).toBeGreaterThan(PLATE_SLOT_LENGTH);
    expect(plateScrewRows(zero3)).toHaveLength(2);
  });

  it("keeps its honeycomb off the standoffs and slots", async () => {
    expect((await plateHoneycomb(zero3)).intersect(await keepOuts(zero3)).area()).toBeLessThan(1e-6);
  });
});

describe("Orange Pi 5 plate", () => {
  const opi5 = ORANGE_PI_5;
  const centred = ([x, y]: [number, number]): [number, number] => [x - opi5.widthMm / 2, y];

  it("matches Orange Pi's model: 61.8 × 100mm, Ø2.9 holes 55.89 × 93.86mm apart", () => {
    expect([opi5.widthMm, opi5.depthMm, opi5.pcbThicknessMm]).toEqual([61.8, 100, 1.2]);
    const xs = [...new Set(opi5.holes.map(([x]) => x))];
    const ys = [...new Set(opi5.holes.map(([, y]) => y))];
    expect(xs[1] - xs[0]).toBeCloseTo(55.89, 9);
    expect(ys[1] - ys[0]).toBeCloseTo(93.86, 9);
    const box = opi5Plate.boundingBox();
    expect(box.max[0] - box.min[0]).toBeCloseTo(61.8, 6); // standoffs inside the edge
    expect(box.max[1] - box.min[1]).toBeCloseTo(100, 6);
  });

  it("stands the board on 10mm standoffs, 5.6mm across with an M2.5 insert's pilot, for the M.2 drive underneath", () => {
    expect(opi5.mount).toEqual({ kind: "standoffs", heightMm: 10, diameterMm: 5.6 });
    const top = PLATE_THICKNESS + 10;
    expect(opi5Plate.boundingBox().max[2]).toBeCloseTo(top, 6);
    for (const hole of opi5.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(opi5Plate, x, y + 2.2, top - 0.2)).toBe(true);
      expect(solidAt(opi5Plate, x + 1.0, y, top - 0.2)).toBe(false);
      expect(solidAt(opi5Plate, x + 1.0, y, top - BOARD_PILOT_DEPTH - 0.3)).toBe(true); // an insert's depth, not the whole standoff
    }
  });

  it("gets a full-width slot in each of its three rows", () => {
    expect(plateSlots(opi5)).toHaveLength(3);
    expect(plateScrewRows(opi5)).toHaveLength(2);
  });

  it("keeps its honeycomb off the standoffs and slots", async () => {
    expect((await plateHoneycomb(opi5)).intersect(await keepOuts(opi5)).area()).toBeLessThan(1e-6);
  });
});

describe("Orange Pi 5 Plus plate (holes set inboard)", () => {
  const plus = ORANGE_PI_5_PLUS;
  const centred = ([x, y]: [number, number]): [number, number] => [x - plus.widthMm / 2, y];

  it("matches Orange Pi's model: 100 × 75mm, Ø3.2 holes 87.08 × 49.21mm apart, 19.63mm back from the port edge", () => {
    expect([plus.widthMm, plus.depthMm, plus.pcbThicknessMm]).toEqual([100, 75, 1.6]);
    const xs = [...new Set(plus.holes.map(([x]) => x))];
    const ys = [...new Set(plus.holes.map(([, y]) => y))];
    expect(xs[1] - xs[0]).toBeCloseTo(87.08, 9);
    expect(ys[1] - ys[0]).toBeCloseTo(49.21, 9);
    expect(ys[0]).toBe(19.63);
    const box = opi5PlusPlate.boundingBox();
    expect(box.max[0] - box.min[0]).toBeCloseTo(100, 6); // the standoffs stay inside the edge
    expect(box.max[1] - box.min[1]).toBeCloseTo(75, 6);
  });

  it("stands the board on 10mm standoffs, 5.6mm across with an M2.5 insert's pilot, over its SSD", () => {
    expect(plus.mount).toEqual({ kind: "standoffs", heightMm: 10, diameterMm: 5.6 });
    const top = PLATE_THICKNESS + 10;
    for (const hole of plus.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(opi5PlusPlate, x, y + 2.2, top - 0.2)).toBe(true);
      expect(solidAt(opi5PlusPlate, x + 1.0, y, top - 0.2)).toBe(false);
    }
  });

  it("gets slots in its first two rows (the third is too near the back edge), the front one short of a standoff", () => {
    const slots = plateSlots(plus);
    expect(slots).toHaveLength(2);
    for (const slot of slots) expect(slot.to - slot.from + PLATE_SLOT_WIDTH).toBeGreaterThan(PLATE_SLOT_LENGTH);
  });

  it("keeps its honeycomb off the standoffs and slots", async () => {
    expect((await plateHoneycomb(plus)).intersect(await keepOuts(plus)).area()).toBeLessThan(1e-6);
  });

  it("has a stand-in with the 0.8mm notch in its back edge", () => {
    expect(solidAt(opi5PlusBoard, 55 - 50, 74.6, 0.8)).toBe(false);
    expect(solidAt(opi5PlusBoard, 45 - 50, 74.6, 0.8)).toBe(true);
  });
});

describe("ROCK 5B / 5B+ plate", () => {
  const rock = RADXA_ROCK_5B;
  const centred = ([x, y]: [number, number]): [number, number] => [x - rock.widthMm / 2, y];

  it("matches Radxa's models: 100.2 × 74.24mm, holes 93.15 × 49.0mm apart, 21.67mm back from the port edge", () => {
    expect([rock.widthMm, rock.depthMm, rock.pcbThicknessMm, rock.cornerRadiusMm]).toEqual([100.2, 74.24, 1.6, 3]);
    const xs = [...new Set(rock.holes.map(([x]) => x))];
    const ys = [...new Set(rock.holes.map(([, y]) => y))];
    expect(xs[1] - xs[0]).toBeCloseTo(93.15, 9);
    expect(ys[1] - ys[0]).toBeCloseTo(49.02, 9);
    expect(ys[0]).toBe(21.67);
    expect(rock.depthMm - ys[1]).toBeCloseTo(3.55, 9);
  });

  it("stands the board on 10mm standoffs, 5.6mm across with an M2.5 insert's pilot", () => {
    expect(rock.mount).toEqual({ kind: "standoffs", heightMm: 10, diameterMm: 5.6 });
    const top = PLATE_THICKNESS + 10;
    expect(rock5bPlate.boundingBox().max[2]).toBeCloseTo(top, 6);
    for (const hole of rock.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(rock5bPlate, x, y + 2.2, top - 0.2)).toBe(true);
      expect(solidAt(rock5bPlate, x + 1.0, y, top - 0.2)).toBe(false);
    }
  });

  it("gets full-width slots in its first two rows", () => {
    const slots = plateSlots(rock);
    expect(slots).toHaveLength(2);
    for (const slot of slots) expect(slot.to - slot.from + PLATE_SLOT_WIDTH).toBeGreaterThan(PLATE_SLOT_LENGTH);
  });

  it("keeps its honeycomb off the standoffs and slots", async () => {
    expect((await plateHoneycomb(rock)).intersect(await keepOuts(rock)).area()).toBeLessThan(1e-6);
  });
});

describe("LattePanda IOTA / V1 plate", () => {
  const iota = LATTEPANDA_IOTA;
  const centred = ([x, y]: [number, number]): [number, number] => [x - iota.widthMm / 2, y];

  it("matches LattePanda's models and footprint: 70 × 88mm, Ø3.3 holes 63 × 81mm apart, 3.5mm in", () => {
    expect([iota.widthMm, iota.depthMm, iota.pcbThicknessMm, iota.cornerRadiusMm]).toEqual([70, 88, 1, 1.5]);
    expect(iota.holes).toEqual([[3.5, 3.5], [66.5, 3.5], [3.5, 84.5], [66.5, 84.5]]);
    const box = iotaPlate.boundingBox();
    expect(box.max[0] - box.min[0]).toBeCloseTo(70, 6); // 6.4mm standoffs stay inside the edge
    expect(box.max[1] - box.min[1]).toBeCloseTo(88, 6);
  });

  it("stands the boards on 10mm standoffs, 6.4mm across with an M2.5 insert's pilot", () => {
    expect(iota.mount).toEqual({ kind: "standoffs", heightMm: 10, diameterMm: 6.4 });
    const top = PLATE_THICKNESS + 10;
    for (const hole of iota.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(iotaPlate, x, y + 3.0, top - 0.2)).toBe(true);
      expect(solidAt(iotaPlate, x + 1.0, y, top - 0.2)).toBe(false);
    }
  });

  it("gets a slot in each of its three rows and keeps its honeycomb clear", async () => {
    expect(plateSlots(iota)).toHaveLength(3);
    expect((await plateHoneycomb(iota)).intersect(await keepOuts(iota)).area()).toBeLessThan(1e-6);
  });
});

describe("LattePanda 2 Alpha / 2 Delta plate", () => {
  const alpha = LATTEPANDA_ALPHA;
  const centred = ([x, y]: [number, number]): [number, number] => [x - alpha.widthMm / 2, y];

  it("matches LattePanda's footprint for both: 78 × 115mm, Ø3.2 holes 71 × 108mm apart, 3.5mm in", () => {
    expect([alpha.widthMm, alpha.depthMm, alpha.pcbThicknessMm, alpha.cornerRadiusMm]).toEqual([78, 115, 1.2, 3]);
    expect(alpha.holes).toEqual([[3.5, 3.5], [74.5, 3.5], [3.5, 111.5], [74.5, 111.5]]);
  });

  it("stands the boards on 10mm standoffs, 5.6mm across with an M2.5 insert's pilot", () => {
    expect(alpha.mount).toEqual({ kind: "standoffs", heightMm: 10, diameterMm: 5.6 });
    const top = PLATE_THICKNESS + 10;
    for (const hole of alpha.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(alphaPlate, x, y + 2.2, top - 0.2)).toBe(true);
      expect(solidAt(alphaPlate, x + 1.0, y, top - 0.2)).toBe(false);
    }
  });

  it("gets slots in its rows and keeps its honeycomb clear", async () => {
    expect(plateSlots(alpha).length).toBeGreaterThanOrEqual(3);
    expect((await plateHoneycomb(alpha)).intersect(await keepOuts(alpha)).area()).toBeLessThan(1e-6);
  });

  it("has a stand-in with the RJ45's notch", () => {
    expect(solidAt(alphaBoard, 40.8 - 39, 5, 0.6)).toBe(false);
    expect(solidAt(alphaBoard, 20 - 39, 5, 0.6)).toBe(true);
  });
});

describe("LattePanda Sigma / Sigma 2 plate", () => {
  const sigma = LATTEPANDA_SIGMA;
  const centred = ([x, y]: [number, number]): [number, number] => [x - sigma.widthMm / 2, y];

  it("matches LattePanda's models for both: 146.07 × 101.62mm, Ø3.5 holes where the boards have them", () => {
    expect([sigma.widthMm, sigma.depthMm, sigma.pcbThicknessMm, sigma.cornerRadiusMm]).toEqual([146.07, 101.62, 1.6, 2]);
    expect(sigma.holes).toEqual([[3.34, 3.37], [142.89, 3.19], [3.85, 98.32], [142.89, 98.43]]);
    const box = sigmaPlate.boundingBox();
    expect(box.max[0] - box.min[0]).toBeCloseTo(146.07, 6); // the standoffs stay inside the edge
    expect(box.max[1] - box.min[1]).toBeCloseTo(101.62, 6);
  });

  it("stands the boards on 10mm standoffs, 5.6mm across with an M2.5 insert's pilot", () => {
    expect(sigma.mount).toEqual({ kind: "standoffs", heightMm: 10, diameterMm: 5.6 });
    const top = PLATE_THICKNESS + 10;
    for (const hole of sigma.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(sigmaPlate, x, y + 2.2, top - 0.2)).toBe(true);
      expect(solidAt(sigmaPlate, x + 1.0, y, top - 0.2)).toBe(false);
    }
  });

  it("gets a slot in each of its three rows and keeps its honeycomb clear", async () => {
    expect(plateSlots(sigma).length).toBeGreaterThanOrEqual(3);
    expect((await plateHoneycomb(sigma)).intersect(await keepOuts(sigma)).area()).toBeLessThan(1e-6);
  });

  it("has a stand-in with the notch in the back edge", () => {
    expect(solidAt(sigmaBoard, 14 - 73.035, 100.8, 0.6)).toBe(false);
    expect(solidAt(sigmaBoard, 30 - 73.035, 100.8, 0.6)).toBe(true);
  });
});

describe("Orange Pi 89mm plate (4 Pro, 5 Pro, 5 Max, 5 Ultra)", () => {
  const opi = ORANGE_PI_89;
  const centred = ([x, y]: [number, number]): [number, number] => [x - opi.widthMm / 2, y];

  it("puts the holes where the Pi plate does, from Orange Pi's drawings, on a board 4mm longer", () => {
    expect(opi.holes).toEqual(RASPBERRY_PI_B.holes);
    expect([opi.widthMm, opi.depthMm, opi.pcbThicknessMm]).toEqual([56, 89, 1.6]);
  });

  it("stands the boards on 10mm standoffs, 5.6mm across with an M2.5 insert's pilot, for the M.2 drive underneath", () => {
    expect(opi.mount).toEqual({ kind: "standoffs", heightMm: 10, diameterMm: 5.6 });
    const top = PLATE_THICKNESS + 10;
    for (const hole of opi.holes) {
      const [x, y] = centred(hole);
      expect(solidAt(opi89Plate, x, y + 2.2, top - 0.2)).toBe(true);
      expect(solidAt(opi89Plate, x + 1.0, y, top - 0.2)).toBe(false);
    }
  });

  it("keeps its honeycomb clear of its standoffs and slots", async () => {
    expect(plateSlots(opi).length).toBeGreaterThanOrEqual(2);
    expect((await plateHoneycomb(opi)).intersect(await keepOuts(opi)).area()).toBeLessThan(1e-6);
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
    const p = pi.standInPorts!;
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
