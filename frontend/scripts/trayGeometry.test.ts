import { describe, it, expect, beforeAll } from "vitest";
import type { Manifold as ManifoldT } from "manifold-3d";
import {
  EAR_HOLE_CENTER_X,
  EAR_HOLE_Z,
  WALL_BACK_HEIGHT,
  FOOT_DEBOSS,
  FOOT_HEEL_Y,
  FOOT_LENGTH,
  FRONT_BEAM_TOP_Z,
  FRONT_BEAM_Y0,
  GRID_BOSS_DIAMETER,
  GRID_PILOT_DEPTH,
  GRID_PILOT_DIAMETER,
  GRID_PILOT_LEAD_IN_DEPTH,
  GRID_PILOT_LEAD_IN_DIAMETER,
  floorHoles,
  generateTray,
  gridPoints,
  honeycombCenters,
  loadManifold,
  toBinarySTL,
  ventPositions,
  wallHeightAt,
} from "./trayGeometry";
import { exportFaceplateSTL, generateFaceplateGeometry, KEYSTONE_CAGE_DEPTH } from "../src/lib/faceplateGeneration";
import type { Keystone, PlacedShelf, Shelf } from "../src/lib/api";
import {
  FACE_WIDTH,
  FACEPLATE_HEIGHT,
  FACEPLATE_KEY_HEIGHT,
  FACEPLATE_THICKNESS,
  FIT_CLEARANCE,
  DEVICE_LIFT,
  FLOOR_THICKNESS,
  GRID_BOSS_RISE,
  GRID_TOP_Z,
  SLOT_BOTTOM_Z,
  SLOT_FRONT_Y,
  SLOT_OUTER_X,
  SLOT_WIDTH,
  TAB_REACH,
  TAB_THICKNESS,
  FACEPLATE_TAB_BACK_FILL,
  TAB_BACK_OVERHANG,
  TRAY_DEPTHS,
  TRAY_HEIGHT,
  type TrayDepth,
} from "../src/lib/trayFit";

// The tray is checked by probing the real solid, not by trusting the
// constants: intersect it with a tiny cube at a point and see whether
// anything is there. Empty where a hole should be, solid where material
// should be. Every check runs on all four depths.
const trays = new Map<TrayDepth, ManifoldT>();

beforeAll(async () => {
  for (const depth of TRAY_DEPTHS) trays.set(depth, await generateTray(depth));
});

describe.each(TRAY_DEPTHS)("tray geometry, %imm deep", (depth) => {
  let tray: ManifoldT;
  let solidAt: (x: number, y: number, z: number) => boolean;
  // Fraction of a 0.1mm probe square that falls inside a planned floor hole.
  let holeFraction: (x: number, y: number) => number;
  let holePieces: number;
  const centers = honeycombCenters(depth);

  beforeAll(async () => {
    tray = trays.get(depth)!;
    const wasm = await loadManifold();
    solidAt = (x, y, z) => tray.intersect(wasm.Manifold.cube([0.1, 0.1, 0.1], true).translate([x, y, z])).volume() > 0;
    const holes = await floorHoles(depth);
    holePieces = holes.decompose().length;
    holeFraction = (x, y) => holes.intersect(wasm.CrossSection.square([0.1, 0.1], true).translate([x, y])).area() / 0.01;
  });

  it(`is the planned size: 254 wide, ${depth} deep, a hair under 1U tall`, () => {
    const { min, max } = tray.boundingBox();
    expect(max[0] - min[0]).toBeCloseTo(254, 6);
    expect(max[1] - min[1]).toBeCloseTo(depth, 6);
    expect(max[2] - min[2]).toBeCloseTo(44.2, 6);
  });

  it("is watertight: every edge in the exported STL is shared by exactly two triangles", () => {
    const stl = toBinarySTL(tray, depth);
    const view = new DataView(stl.buffer);
    const count = view.getUint32(80, true);
    const key = (o: number) => [0, 4, 8].map((d) => view.getFloat32(o + d, true)).join(",");
    const edges = new Map<string, number>();
    for (let t = 0; t < count; t++) {
      const base = 84 + t * 50 + 12;
      const v = [key(base), key(base + 12), key(base + 24)];
      for (const [a, b] of [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]]) {
        const e = a < b ? `${a}|${b}` : `${b}|${a}`;
        edges.set(e, (edges.get(e) ?? 0) + 1);
      }
    }
    expect([...edges.values()].every((n) => n === 2)).toBe(true);
  });

  it("has exactly one through-hole per floor hole, ear slot and wall vent (its genus)", () => {
    // Genus counts through-holes in the finished solid. If a floor hole,
    // ear slot or vent failed to cut — or two merged — this would be off.
    expect(ventPositions(depth).length).toBeGreaterThan(0);
    expect(tray.genus()).toBe(holePieces + 6 + 2 * ventPositions(depth).length);
  });

  it("has an open slot each side where the faceplate tab sits, with a flange in front and a lip behind", () => {
    const midSlotY = SLOT_FRONT_Y + SLOT_WIDTH / 2;
    const slotX = (FACE_WIDTH / 2 + SLOT_OUTER_X) / 2; // halfway along the slot
    for (const side of [-1, 1]) {
      expect(solidAt(side * slotX, midSlotY, 20)).toBe(false); // slot: empty
      expect(solidAt(side * slotX, midSlotY, SLOT_BOTTOM_Z - 0.3)).toBe(true); // slot bottom: floor below it
      expect(solidAt(side * slotX, SLOT_FRONT_Y - 0.5, 20)).toBe(true); // flange in front
      expect(solidAt(side * slotX, SLOT_FRONT_Y + SLOT_WIDTH + 0.5, 20)).toBe(true); // retaining lip behind
      expect(solidAt(side * (SLOT_OUTER_X + 0.5), midSlotY, 20)).toBe(true); // slot ends inside the wall
      expect(solidAt(side * (FACE_WIDTH / 2 - 1), midSlotY, 20)).toBe(false); // open toward the face, so the plate passes through
    }
  });

  it("cuts the top 5mm of the flange in front of each slot away for the faceplate's key, and keeps the flange below it", () => {
    const flangeX = (FACE_WIDTH / 2 + SLOT_OUTER_X) / 2;
    for (const side of [-1, 1]) {
      expect(solidAt(side * flangeX, SLOT_FRONT_Y / 2, TRAY_HEIGHT - 0.3)).toBe(false); // key cut, at the top
      expect(solidAt(side * flangeX, SLOT_FRONT_Y / 2, TRAY_HEIGHT - FACEPLATE_KEY_HEIGHT + 0.3)).toBe(false); // ...5mm down
      expect(solidAt(side * flangeX, SLOT_FRONT_Y / 2, TRAY_HEIGHT - FACEPLATE_KEY_HEIGHT - 0.3)).toBe(true); // flange below it
      expect(solidAt(side * (SLOT_OUTER_X + 0.5), SLOT_FRONT_Y / 2, TRAY_HEIGHT - 0.3)).toBe(true); // stops at the slot's end
    }
  });

  it("matches the planned floor exactly: open at every hole centre, solid around the grid bosses", () => {
    // Every cell centre is either a hole in the 2D plan — and then the
    // real floor is open there — or under a grid boss's solid margin (or
    // a dropped sliver), and then the floor is solid there.
    // A centre that lands right on a clipped piece's edge is part hole,
    // part solid at probe scale — those are skipped as ambiguous, not
    // counted either way.
    let checked = 0;
    for (const [x, y] of centers) {
      const f = holeFraction(x, y);
      // Probed low in the floor: a boss's pilot hole stops 0.7mm above the underside.
      if (f > 0.999) expect(solidAt(x, y, 0.35)).toBe(false);
      else if (f < 0.001) expect(solidAt(x, y, 0.35)).toBe(true);
      else continue;
      checked++;
    }
    expect(checked / centers.length).toBeGreaterThan(0.95);
    // Most cells survive; the bosses only take the cells they stand on.
    const open = centers.filter(([x, y]) => holeFraction(x, y) > 0.999).length;
    expect(open / centers.length).toBeGreaterThan(0.75);
  });

  it("puts a grid boss on every 3rd cell across and every 4th row deep: 7 columns, rows to suit the depth", () => {
    const points = gridPoints(depth);
    const xs = [...new Set(points.map(([x]) => x.toFixed(3)))].map(Number).sort((a, b) => a - b);
    const ys = [...new Set(points.map(([, y]) => y.toFixed(3)))].map(Number).sort((a, b) => a - b);
    expect(xs.length).toBe(7);
    expect(xs[3]).toBeCloseTo(0, 9); // centred
    expect(xs[4] - xs[3]).toBeCloseTo(25.687, 2); // 3 cells of 8.562mm
    expect(ys[1] - ys[0]).toBeCloseTo(29.66, 2); // 4 rows of 7.415mm
    expect(ys.length).toBe({ 125: 4, 150: 5, 175: 5, 200: 6 }[depth]);
    expect(points.length).toBe(7 * ys.length);
    // Every boss stands where a cell would be — on the honeycomb's own lattice.
    for (const [x, y] of points) expect(centers.some(([cx, cy]) => Math.hypot(cx - x, cy - y) < 1e-6)).toBe(true);
  });

  it("makes each boss solid around an insert's pilot hole, rising 3mm above the floor", () => {
    const top = FLOOR_THICKNESS + GRID_BOSS_RISE;
    expect([GRID_PILOT_DIAMETER, GRID_BOSS_DIAMETER]).toEqual([4.5, 9]); // widened hole, same boss
    const wallMid = (GRID_PILOT_DIAMETER / 2 + GRID_BOSS_DIAMETER / 2) / 2;
    for (const [x, y] of gridPoints(depth)) {
      expect(solidAt(x + wallMid, y, top - 0.2)).toBe(true); // boss wall, to its top
      expect(solidAt(x + wallMid, y, top + 0.2)).toBe(false); // and no higher
      expect(solidAt(x, y, top - 0.5)).toBe(false); // pilot hole, open at the top
      expect(solidAt(x, y, top - GRID_PILOT_DEPTH + 0.2)).toBe(false); // ...4.8mm deep
      expect(solidAt(x, y, top - GRID_PILOT_DEPTH - 0.3)).toBe(true); // blind: solid floor under it
    }
  });

  it("gives each pilot hole a lead-in 0.2mm wider all round and 0.4mm deep, inside the 9mm boss", async () => {
    // The lead-in is a 0.2mm ring: probed with a 0.02mm cube.
    const wasm = await loadManifold();
    const fineAt = (x: number, y: number, z: number) => tray.intersect(wasm.Manifold.cube([0.02, 0.02, 0.02], true).translate([x, y, z])).volume() > 0;
    const top = FLOOR_THICKNESS + GRID_BOSS_RISE;
    expect([GRID_PILOT_LEAD_IN_DIAMETER, GRID_PILOT_LEAD_IN_DEPTH]).toEqual([GRID_PILOT_DIAMETER + 0.4, 0.4]);
    const ring = (GRID_PILOT_DIAMETER + GRID_PILOT_LEAD_IN_DIAMETER) / 4; // between the hole's edge and the lead-in's
    for (const [x, y] of gridPoints(depth)) {
      expect(fineAt(x + ring, y, top - 0.1)).toBe(false); // lead-in, at the top
      expect(fineAt(x + ring, y, top - GRID_PILOT_LEAD_IN_DEPTH - 0.1)).toBe(true); // the hole's own wall below it
      expect(solidAt(x + GRID_BOSS_DIAMETER / 2 - 0.2, y, top - 0.1)).toBe(true); // the boss's outside untouched
    }
  });

  it("debosses a left footprint into each wall's outside and a right one inside, toes forward, with no vent through them", () => {
    // Probe the middle of the sole (front of the heel), 0.4mm into the wall.
    const y = FOOT_HEEL_Y - FOOT_LENGTH * 0.3;
    for (const side of [-1, 1]) {
      expect(solidAt(side * (111 - FOOT_DEBOSS / 2), y, 20)).toBe(false); // the mark: cut into the face
      expect(solidAt(side * (111 - FOOT_DEBOSS - 0.3), y, 20)).toBe(true); // ...only 0.8mm deep
      expect(solidAt(side * (111 - FOOT_DEBOSS / 2), y, 3.5)).toBe(true); // wall below the mark untouched
      expect(solidAt(side * (107 + FOOT_DEBOSS / 2), y, 20)).toBe(false); // the right foot, on the inside face
      expect(solidAt(side * (107 + FOOT_DEBOSS + 0.3), y, 20)).toBe(true); // ...0.8mm deep
      expect(solidAt(side * 109, y, 20)).toBe(true); // 2.4mm of solid wall between the two marks
    }
    for (const v of ventPositions(depth)) {
      expect(v.y - 1.5 > FOOT_HEEL_Y || v.y + 1.5 < FOOT_HEEL_Y - FOOT_LENGTH).toBe(true);
    }
  });

  it("points each wall vent at both ends (45°), so its top prints without a bridge", () => {
    for (const side of [-1, 1]) {
      for (const v of ventPositions(depth)) {
        expect(solidAt(side * 109, v.y, v.top - 0.3)).toBe(false); // the point, on the centre line
        expect(solidAt(side * 109, v.y + 1.2, v.top - 0.3)).toBe(true); // beside the point: wall
        expect(solidAt(side * 109, v.y + 1.2, v.top - 1.6)).toBe(false); // lower down, the vent's full width
        expect(solidAt(side * 109, v.y + 1.2, 6.3)).toBe(true); // the bottom point too
      }
    }
  });

  it("cuts the back of each flange at 45°, clear of the faceplate's wedge, the full height", () => {
    for (const side of [-1, 1]) {
      for (const z of [5, 20, 35]) {
        expect(solidAt(side * 104.6, 1.5, z)).toBe(false); // behind the slope: cut away
        expect(solidAt(side * 106.4, 1.5, z)).toBe(true); // in front of it: flange
        expect(solidAt(side * 104.6, 0.15, z)).toBe(true); // the flange's front edge stays
      }
    }
  });

  it("roofs each ear slot at 45° over its round top, capped 1mm above it, so it prints without sagging", () => {
    for (const side of [-1, 1]) {
      for (const z of EAR_HOLE_Z) {
        expect(solidAt(side * EAR_HOLE_CENTER_X, 1.5, z + 3.3 + 0.8)).toBe(false); // under the roof
        expect(solidAt(side * EAR_HOLE_CENTER_X, 1.5, z + 3.3 + 1 + 0.3)).toBe(true); // above the cap
        expect(solidAt(side * (EAR_HOLE_CENTER_X + 3.6), 1.5, z + 3.3 + 0.8)).toBe(true); // beside the roof
      }
    }
    expect(EAR_HOLE_Z[2] + 3.3 + 1).toBeCloseTo(TRAY_HEIGHT - 1.8, 5); // the top slot's cap stays 1.8mm below the top
  });

  it("keeps the outer bottom edges square, so the front and ears hold the bed over their full width", () => {
    for (const side of [1, -1]) {
      expect(solidAt(side * 126.9, 1.5, 0.1)).toBe(true); // ear tip
      expect(solidAt(side * 119, 2.9, 0.1)).toBe(true); // ear's back edge
      expect(solidAt(side * 110.9, depth / 2, 0.1)).toBe(true); // side wall
    }
    expect(solidAt(0, 0.1, 0.1)).toBe(true); // front
    expect(solidAt(0, depth - 0.1, 0.1)).toBe(true); // back
  });

  it("stiffens the front with a low beam, wall to wall, clear of keystone cages, the honeycomb and whatever sits on the bosses", () => {
    for (const x of [-106, -60, 0, 60, 106]) {
      expect(solidAt(x, 12.5, 4.8)).toBe(true);
      if (Math.abs(x) < 100) {
        expect(solidAt(x, 12.5, FRONT_BEAM_TOP_Z + 0.1)).toBe(false);
        expect(solidAt(x, 10.3, 4)).toBe(false); // behind the cages (10mm deep)
      }
    }
    expect(FRONT_BEAM_Y0).toBeGreaterThan(KEYSTONE_CAGE_DEPTH);
    expect(FRONT_BEAM_TOP_Z).toBeLessThan(GRID_TOP_Z);
    // Hidden: no higher than the strip under a device's opening.
    expect(FRONT_BEAM_TOP_Z).toBeLessThanOrEqual(FLOOR_THICKNESS + DEVICE_LIFT - 0.5);
  });

  it("runs a 3mm 45° fillet along the inside foot of each side wall", () => {
    for (const side of [-1, 1]) {
      expect(solidAt(side * 105.5, depth / 2, FLOOR_THICKNESS + 1.2)).toBe(true); // in the fillet
      expect(solidAt(side * 105, depth / 2, FLOOR_THICKNESS + 1.4)).toBe(false); // above its slope
    }
  });

  it("keeps the flange in front of each slot's outer end, past the key cut, tying the wall to the front", () => {
    for (const side of [-1, 1]) {
      expect(solidAt(side * 108.5, SLOT_FRONT_Y / 2, TRAY_HEIGHT - 0.3)).toBe(true);
      expect(solidAt(side * 107.2, SLOT_FRONT_Y / 2, TRAY_HEIGHT - 0.3)).toBe(false); // the cut, 0.5mm past the key's tip
    }
  });

  it("slopes the side walls from full height behind the slots down to the back", () => {
    const back = depth - 0.5;
    const mid = depth / 2;
    for (const side of [-1, 1]) {
      expect(solidAt(side * 109, 10, 44)).toBe(true); // full height at the front
      expect(solidAt(side * 109, back, WALL_BACK_HEIGHT - 0.5)).toBe(true); // short at the back...
      expect(solidAt(side * 109, back, WALL_BACK_HEIGHT + 0.5)).toBe(false); // ...and no taller
      expect(solidAt(side * 109, mid, wallHeightAt(mid, depth) + 0.5)).toBe(false); // on the slope in between
    }
  });

  it("puts three slotted holes in each ear at the EIA 1U hole heights", () => {
    for (const z of EAR_HOLE_Z) {
      expect(solidAt(EAR_HOLE_CENTER_X, 1.5, z)).toBe(false);
      expect(solidAt(-EAR_HOLE_CENTER_X, 1.5, z)).toBe(false);
    }
    expect(solidAt(EAR_HOLE_CENTER_X, 1.5, 14)).toBe(true); // ear between holes
  });
});

describe("faceplate fit (the numbers the faceplate generator will share)", () => {
  it("gives the tab the planned clearance in thickness and length", () => {
    expect(SLOT_WIDTH - TAB_THICKNESS).toBeCloseTo(0.5, 9); // wider than FIT_CLEARANCE: slots print narrow
    expect(SLOT_OUTER_X - TAB_REACH).toBeGreaterThanOrEqual(FIT_CLEARANCE);
  });

  it("keeps the tab inside the slot front to back, with the plate's front flush at y = 0", () => {
    const tabFront = FACEPLATE_THICKNESS - TAB_THICKNESS;
    const tabBack = FACEPLATE_THICKNESS + FACEPLATE_TAB_BACK_FILL;
    expect(tabFront).toBeGreaterThan(SLOT_FRONT_Y);
    // Drawn, the filled tab's back passes the slot's back wall by the
    // overhang the thin-printing plate takes up; nothing else does.
    expect(tabBack - (SLOT_FRONT_Y + SLOT_WIDTH)).toBeCloseTo(TAB_BACK_OVERHANG, 9);
    expect(TAB_BACK_OVERHANG).toBeCloseTo(0.15, 9);
    expect(SLOT_WIDTH - (tabBack - tabFront)).toBeCloseTo(0.1, 9); // the play left, front and back together
  });

  it("finishes a standing faceplate flush with the tray top, and the tab reaches past the face", () => {
    expect(SLOT_BOTTOM_Z + FACEPLATE_HEIGHT).toBeCloseTo(TRAY_HEIGHT, 9);
    expect(TAB_REACH).toBeGreaterThan(FACE_WIDTH / 2);
  });
});

// The test that matters most: the two real parts, assembled. Generates a
// faceplate with keystones through the same code the website uses,
// stands it in the generated tray's slots, and measures any overlapping
// material. Checking each part against its own spec passed while the two
// still collided — the plate stood 0.8mm into the floor — so this checks
// them together.
describe("faceplate + tray, assembled", () => {
  let plate: ManifoldT;

  beforeAll(async () => {
    const { Manifold, Mesh } = await loadManifold();
    const shelf: Shelf = {
      id: "leftfootlabs-tray-10in-1u-200mm",
      name: "leftfootLabs 10-inch Tray",
      manufacturer: "leftfootLabs",
      widthMm: 254,
      uHeight: 1,
      maxDepthMm: 192,
      maxWeightKg: null,
      usableWidthMm: FACE_WIDTH,
      isStandard: true,
      isRetired: false,
      source: "curated",
      status: "approved",
    };
    // Keystone cages reach 5mm behind the plate, so the assembly includes
    // them at both ends of the face (where the tray's corners are) and in
    // the middle: a stacked pair at the keystone edge margin, two singles,
    // and a mirrored pair at the far edge.
    const single: Keystone = { id: "k", name: "Keystone", widthMm: 15.0, heightMm: 22.2, stackCount: 1 };
    const pair: Keystone = { id: "p", name: "Keystone pair", widthMm: 22.2, heightMm: 34.7, stackCount: 2 };
    const placement: PlacedShelf = {
      shelfId: shelf.id,
      startU: 1,
      placedDevices: [],
      placedKeystones: [
        { keystoneId: "p", xPositionMm: 1.3 },
        { keystoneId: "k", xPositionMm: 60 },
        { keystoneId: "k", xPositionMm: 77 },
        { keystoneId: "p", xPositionMm: FACE_WIDTH - 1.3 - 22.2 },
      ],
    };
    const keystones = new Map([["k", single], ["p", pair]]);
    const stl = new DataView(exportFaceplateSTL(generateFaceplateGeometry(shelf, placement, keystones)));

    // STL → indexed mesh: weld identical corners into one vertex.
    const index = new Map<string, number>();
    const pos: number[] = [];
    const tri: number[] = [];
    for (let t = 0; t < stl.getUint32(80, true); t++)
      for (let k = 0; k < 3; k++) {
        const p = [0, 1, 2].map((c) => stl.getFloat32(84 + t * 50 + 12 + k * 12 + c * 4, true));
        const key = p.join(",");
        if (!index.has(key)) {
          index.set(key, pos.length / 3);
          pos.push(...p);
        }
        tri.push(index.get(key)!);
      }
    // Faceplate frame (as printed, front face down): X along the face from
    // its left edge, Y = 0 at the plate's TOP edge (it prints upside down),
    // Z = depth behind the front face. Tray frame: X centred, Y = depth
    // from the front face, Z up.
    plate = new Manifold(new Mesh({ numProp: 3, vertProperties: new Float32Array(pos), triVerts: new Uint32Array(tri) }))
      .translate([-FACE_WIDTH / 2, 0, 0])
      .rotate([-90, 0, 0]) // depth becomes +Y; the top edge goes to Z = 0, the bottom to Z = −height
      .translate([0, 0, FACEPLATE_HEIGHT + SLOT_BOTTOM_Z]); // bottom edge onto the floor
  });

  // The same plate in every depth: the front of all four trays is identical.
  it.each(TRAY_DEPTHS)("seats in the %imm tray flush with the front and the top, touching only where the tab backs are filled", (depth) => {
    const { min, max } = plate.boundingBox();
    expect(min[1]).toBeCloseTo(0, 3); // front faces flush (STL stores 32-bit floats)
    expect(max[2]).toBeCloseTo(TRAY_HEIGHT, 3); // tops flush
    // The only shared material is the deliberate overhang: the filled tab
    // backs against the slots' back walls, in that thin band and nowhere
    // else. Slid forward by the overhang, the plate clears the tray.
    const clash = trays.get(depth)!.intersect(plate);
    if (TAB_BACK_OVERHANG > 0) {
      const slotBack = SLOT_FRONT_Y + SLOT_WIDTH;
      const box = clash.boundingBox();
      expect(clash.volume()).toBeGreaterThan(0);
      expect(box.min[1]).toBeGreaterThan(slotBack - 1e-3);
      expect(box.max[1]).toBeLessThan(slotBack + TAB_BACK_OVERHANG + 1e-3);
    }
    expect(trays.get(depth)!.intersect(plate.translate([0, -TAB_BACK_OVERHANG, 0])).volume()).toBeLessThan(1e-6);
  });

  it.each(TRAY_DEPTHS)("won't go into the %imm tray upside down: the keys meet the flanges", (depth) => {
    // Turned over about its front-to-back axis, in place.
    const mid = SLOT_BOTTOM_Z + FACEPLATE_HEIGHT / 2;
    const upsideDown = plate.translate([0, 0, -mid]).rotate([0, 180, 0]).translate([0, 0, mid]);
    expect(trays.get(depth)!.intersect(upsideDown).volume()).toBeGreaterThan(1);
  });

  it.each(TRAY_DEPTHS)("is held by the %imm tray's slots: shifted 0.6mm any way it would collide", (depth) => {
    // Fits, but not loosely — every direction it could slip is blocked
    // within a fraction of a millimetre.
    for (const shift of [[-0.6, 0, 0], [0.6, 0, 0], [0, -0.6, 0], [0, 0.6, 0]] as [number, number, number][])
      expect(trays.get(depth)!.intersect(plate.translate(shift)).volume()).toBeGreaterThan(0);
  });
});
