import { describe, it, expect } from "vitest";
import { booleans, measurements, primitives } from "@jscad/modeling";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import {
  generateFaceplateGeometry,
  exportFaceplateSTL,
  DEVICE_CUTOUT_BOTTOM_STRIP,
  DEVICE_CUTOUT_TOP_STRIP,
  DEVICE_CUTOUT_CLEARANCE,
  KEYSTONE_CAGE_DEPTH,
} from "./faceplateGeneration";
import { DEVICE_LIFT, FACE_WIDTH, FACEPLATE_HEIGHT, FACEPLATE_KEY_HEIGHT, KEY_CLEARANCE, FACEPLATE_THICKNESS, FIT_CLEARANCE, FACEPLATE_LAYER_HEIGHT, FACEPLATE_TAB_BACK_FILL, TAB_THICKNESS } from "./trayFit";
import type { Device, Keystone, PlacedShelf, Shelf } from "./api";

const { cuboid } = primitives;
const H = FACEPLATE_HEIGHT;

// The leftfootLabs tray: a 208mm face between its front flanges.
const TRAY_SHELF: Shelf = {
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

const NO_WIDTH_SHELF: Shelf = { ...TRAY_SHELF, id: "no-width", usableWidthMm: null };

// Seeded footprints: the cage cavity each needs, not the bare jack.
const SINGLE: Keystone = { id: "keystone-standard", name: "Standard Keystone Jack", widthMm: 15.0, heightMm: 22.2, stackCount: 1 };
const PAIR: Keystone = { id: "keystone-stacked-pair", name: "Keystone Jacks ×2, stacked", widthMm: 22.2, heightMm: 34.7, stackCount: 2 };
const keystonesById = new Map([
  [SINGLE.id, SINGLE],
  [PAIR.id, PAIR],
]);

// Lenovo M920q as seeded: 179mm wide, 37mm tall on its feet.
const M920Q: Device = {
  id: "lenovo-thinkcentre-m920q",
  name: "Lenovo ThinkCentre M920q Tiny",
  manufacturer: "Lenovo",
  productLine: "ThinkCentre Tiny",
  uHeight: 1,
  depthMm: 182.9,
  weightKg: 1.32,
  wattage: 35,
  widthMm: 179,
  heightMm: 37,
  source: "curated",
  status: "approved",
  isKitItem: false,
  sourceUrl: null,
  category: "pc",
  board: null,
};
const UNMEASURED: Device = { ...M920Q, id: "unmeasured", heightMm: null };
const SWITCH: Device = { ...M920Q, id: "switch", widthMm: 158, heightMm: 25 };
const devicesById = new Map([
  [M920Q.id, M920Q],
  [UNMEASURED.id, UNMEASURED],
  [SWITCH.id, SWITCH],
]);

function placement(keystones: [Keystone, number][] = [], devices: [Device, number][] = []): PlacedShelf {
  return {
    shelfId: TRAY_SHELF.id,
    startU: 1,
    placedDevices: devices.map(([d, xPositionMm]) => ({ deviceId: d.id, xPositionMm })),
    placedKeystones: keystones.map(([k, xPositionMm]) => ({ keystoneId: k.id, xPositionMm })),
  };
}
const generate = (p: PlacedShelf) => generateFaceplateGeometry(TRAY_SHELF, p, keystonesById, devicesById);

// Is there plastic at this point? Given in design coordinates — x from the
// face's left edge, y up from the plate's bottom, d behind the front face —
// and converted to the print orientation the generator outputs (front
// face down, plate upside down: y_print = H − y, z_print = d).
function solidAt(geometry: Geom3, x: number, y: number, d: number): boolean {
  const probe = cuboid({ size: [0.1, 0.1, 0.1], center: [x, H - y, d] });
  return measurements.measureVolume(booleans.intersect(geometry, probe)) > 0.0005;
}

// Open edges in the exported STL — every edge must be shared by exactly
// two triangles, or a slicer has to guess (the coupons once shipped with
// 18 open edges where two cut shapes shared a side plane).
function openEdges(geometry: Geom3): number {
  const stl = new DataView(exportFaceplateSTL(geometry));
  const ids = new Map<string, number>();
  const id = (p: number[]) => {
    const key = p.map((v) => v.toFixed(4)).join(",");
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key)!;
  };
  const edges = new Map<string, number>();
  for (let t = 0; t < stl.getUint32(80, true); t++) {
    const v = [0, 1, 2].map((k) => id([0, 1, 2].map((c) => stl.getFloat32(84 + t * 50 + 12 + k * 12 + c * 4, true))));
    for (const [a, b] of [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]]) {
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  return [...edges.values()].filter((n) => n !== 2).length;
}

// The plain plate, worked out by hand: the 5mm body between the flanges
// (less the fit play), plus a 2mm-thick tab at each end reaching 4.5mm
// past the face, and a key in front of each tab at the top: 3mm thick,
// reaching 3mm past the face, KEY_CLEARANCE short of the tray's 5mm key cut.
const play = FIT_CLEARANCE / 2;
const KEY_HEIGHT = FACEPLATE_KEY_HEIGHT - KEY_CLEARANCE; // 4.5
const keyVolume = (3 + play) * KEY_HEIGHT * (FACEPLATE_THICKNESS - TAB_THICKNESS);
// And a 45° wedge under each tab, 3 × 3mm, the full height (less where
// the key already fills it).
const wedgeVolume = 0.5 * 3 * 3 * (H - KEY_HEIGHT);
// Less a 0.5mm 45° chamfer along the front face's two long edges, each
// running the plate's full width. Along the keys' edge it takes the
// triangle off key tip to key tip; along the other it takes it off the
// body and runs on through each wedge's front corner, trimming c³/6 there.
const chamferArea = 0.5 * 0.5 * 0.5;
const wedgeCornerTrim = 0.5 ** 3 / 6;
// Each tab is TAB_THICKNESS plus the back fill, standing proud of the plate.
const TAB_DEPTH = TAB_THICKNESS + FACEPLATE_TAB_BACK_FILL;
const plainVolume =
  (FACE_WIDTH - 2 * play) * H * FACEPLATE_THICKNESS + 2 * (4.5 + play) * H * TAB_DEPTH + 2 * keyVolume + 2 * wedgeVolume -
  chamferArea * (FACE_WIDTH - 2 * play) -
  2 * wedgeCornerTrim -
  chamferArea * (FACE_WIDTH + 6);

describe("generateFaceplateGeometry — the plate", () => {
  it("builds the extra on the tabs' backs in whole layers, so every slicer prints it the same", () => {
    const layers = FACEPLATE_TAB_BACK_FILL / FACEPLATE_LAYER_HEIGHT;
    expect(layers).toBeCloseTo(Math.round(layers), 9);
    expect(layers).toBeGreaterThan(0);
    expect((FACEPLATE_THICKNESS / FACEPLATE_LAYER_HEIGHT) % 1).toBeCloseTo(0, 9); // and it starts on a layer
  });

  it("throws for a shelf with no measured usable width, rather than guessing one", () => {
    expect(() => generateFaceplateGeometry(NO_WIDTH_SHELF, placement(), keystonesById)).toThrow(/usable width/);
  });

  it("is the tray's faceplate shape, printed front face down: 5mm body, tabs 4.5mm past the face at the back, standing proud of it by the back fill", () => {
    const plate = generate(placement());
    expect(measurements.measureVolume(plate)).toBeCloseTo(plainVolume, 3);
    const [min, max] = measurements.measureBoundingBox(plate);
    [-4.5, 0, 0].forEach((v, i) => expect(min[i]).toBeCloseTo(v, 6));
    [FACE_WIDTH + 4.5, H, FACEPLATE_THICKNESS + FACEPLATE_TAB_BACK_FILL].forEach((v, i) => expect(max[i]).toBeCloseTo(v, 6));
    // The tabs sit at the back of the plate (3mm to 5mm plus the fill behind the front face).
    expect(solidAt(plate, -2, 20, 4)).toBe(true);
    expect(solidAt(plate, -2, 20, 2)).toBe(false);
  });

  it("fills a 45° wedge under each tab, so it prints face down without supports", () => {
    const plate = generate(placement());
    for (const [x, outward] of [[0, -1], [FACE_WIDTH, 1]] as const) {
      expect(solidAt(plate, x + outward * 0.5, 20, 1)).toBe(true); // near the front, just past the face's edge
      expect(solidAt(plate, x + outward * 2.5, 20, 2.9)).toBe(true); // reaching the tab
      expect(solidAt(plate, x + outward * 2.5, 20, 1)).toBe(false); // below the slope: open
      expect(solidAt(plate, x + outward * 4, 20, 2.5)).toBe(false); // the last 1.5mm of tab still overhangs
    }
  });

  it("chamfers the front face's top and bottom edges 0.5mm at 45°, against the first layer's flare", () => {
    const plate = generate(placement());
    for (const x of [20, 104, 190]) {
      expect(solidAt(plate, x, 0.12, 0.12)).toBe(false); // bottom edge
      expect(solidAt(plate, x, 0.8, 0.12)).toBe(true);
      expect(solidAt(plate, x, H - 0.12, 0.12)).toBe(false); // top edge
      expect(solidAt(plate, x, H - 0.8, 0.12)).toBe(true);
    }
    expect(solidAt(plate, -2, H - 0.12, 0.12)).toBe(false); // along the keys too
  });

  it("thickens each tab 0.4mm at its back, standing proud of the plate, and leaves the body alone", () => {
    const plate = generate(placement());
    for (const y of [5, 20, 35]) {
      expect(solidAt(plate, -2, y, FACEPLATE_THICKNESS + 0.12)).toBe(true); // left tab
      expect(solidAt(plate, FACE_WIDTH + 2, y, FACEPLATE_THICKNESS + 0.12)).toBe(true); // right tab
      expect(solidAt(plate, -2, y, FACEPLATE_THICKNESS + FACEPLATE_TAB_BACK_FILL + 0.08)).toBe(false);
      expect(solidAt(plate, 104, y, FACEPLATE_THICKNESS + 0.12)).toBe(false); // the plate's back is where it was
    }
  });

  it("carries a key in front of each tab at its top, so it only goes into the tray top up", () => {
    const plate = generate(placement());
    for (const x of [-2, FACE_WIDTH + 2]) {
      expect(solidAt(plate, x, H - 2, 1)).toBe(true); // key, in front of the tab at the top
      expect(solidAt(plate, x, H - KEY_HEIGHT + 0.2, 1)).toBe(true); // 4.7mm down
      expect(solidAt(plate, x, H - KEY_HEIGHT - 0.2, 1)).toBe(false); // and no further
      expect(solidAt(plate, x, 2, 1)).toBe(false); // nothing at the bottom
    }
    // 3mm past the face, not into the slot's full depth
    for (const x of [-3.3, FACE_WIDTH + 3.3]) {
      expect(solidAt(plate, x, H - 2, 1)).toBe(false);
    }
  });

  it("is watertight", () => {
    expect(openEdges(generate(placement()))).toBe(0);
  });
});

describe("keystone cages", () => {
  it("adds a 10mm-deep cage only around keystones; the rest of the plate stays 5mm", () => {
    const plate = generate(placement([[SINGLE, 50]])); // footprint 50–65, cage 48–67
    expect(measurements.measureBoundingBox(plate)[1][2]).toBe(KEYSTONE_CAGE_DEPTH);
    expect(solidAt(plate, 48.5, 5, 9)).toBe(true); // cage wall
    expect(solidAt(plate, 47, 5, 9)).toBe(false); // just outside the cage
    expect(solidAt(plate, 47, 5, 4)).toBe(true); // …where the 5mm plate still is
    expect(solidAt(plate, 120, 20, 7)).toBe(false); // nothing behind the plate elsewhere
  });

  it("cuts a single upright jack's profile: 16.4 × 15.0 opening, 1.7mm panel, sloped end on top for the latch, rear lip at 10mm with a flat land", () => {
    const plate = generate(placement([[SINGLE, 50]]));
    // Footprint 50–65 × 9.75–31.95 (22.2 tall, centred); front opening x 50–65, y 10.9–27.3.
    expect(solidAt(plate, 57.5, 19.1, 0.5)).toBe(false); // front opening
    expect(solidAt(plate, 50.2, 19.1, 0.5)).toBe(false); // 15.0 wide: open just inside each side…
    expect(solidAt(plate, 49.8, 19.1, 0.5)).toBe(true); // …solid just outside
    // Square end (bottom): square through the 1.7mm panel, then 1.15mm of hook room.
    expect(solidAt(plate, 57.5, 10.5, 0.5)).toBe(true);
    expect(solidAt(plate, 57.5, 10.5, 3)).toBe(false);
    // Rear lip at the square end: ramp from 8.55, then a flat land 9.6–10.
    expect(solidAt(plate, 57.5, 10.5, 9.0)).toBe(false);
    expect(solidAt(plate, 57.5, 10.5, 9.8)).toBe(true);
    // Sloped end (top), where the latch goes: the opening widens across the
    // panel so the jack can rotate in — from 28.39 at the face (the ramp
    // starts at the 1mm overcut, as printed on the coupons) to 30.25 at the
    // panel's back.
    expect(solidAt(plate, 57.5, 28.9, 0.1)).toBe(true);
    expect(solidAt(plate, 57.5, 28.9, 1.2)).toBe(false);
  });

  it("cuts a stacked pair as two sideways openings 4.7mm apart, latches toward the middle of the plate", () => {
    // Left half: the sloped (latch) end faces right. Front openings x
    // 2.45–18.85, the sloped end already 1.09mm wider at the face; rows
    // centred at y 11 and 30.7.
    const left = generate(placement([[PAIR, 1.3]]));
    expect(solidAt(left, 2.8, 11, 0.5)).toBe(false);
    expect(solidAt(left, 2.1, 11, 0.5)).toBe(true); // square end
    expect(solidAt(left, 20.4, 11, 0.05)).toBe(true);
    expect(solidAt(left, 19.5, 11, 0.5)).toBe(false); // sloping out to the right
    expect(solidAt(left, 10, 30.7, 0.5)).toBe(false); // the upper opening
    expect(solidAt(left, 10, 20.85, 0.5)).toBe(true); // the 4.7mm bar between them
    // Right half: mirrored, latches to the left. Front openings x 184.65–201.05.
    const right = generate(placement([[PAIR, 180]]));
    expect(solidAt(right, 200.7, 11, 0.5)).toBe(false);
    expect(solidAt(right, 201.4, 11, 0.5)).toBe(true); // square end, now on the right
    expect(solidAt(right, 183.1, 11, 0.05)).toBe(true);
    expect(solidAt(right, 184.0, 11, 0.5)).toBe(false); // sloping out to the left
  });

  it("never cuts into the tab, even for a pair at the keystone edge margin", () => {
    const plate = generate(placement([[PAIR, 1.3]]));
    const tabOnly = booleans.intersect(plate, cuboid({ size: [10, 100, 100], center: [-5 + play, 0, 0] }));
    expect(measurements.measureVolume(tabOnly)).toBeCloseTo((4.5 + play) * H * TAB_DEPTH + keyVolume + wedgeVolume - wedgeCornerTrim - chamferArea * (3 + play), 3);
  });

  it("merges neighbouring keystones' cages into one block with a shared wall", () => {
    const plate = generate(placement([[SINGLE, 50], [SINGLE, 67]])); // 2mm apart
    expect(solidAt(plate, 66, 5, 9)).toBe(true); // the shared wall
    expect(openEdges(plate)).toBe(0);
  });

  it("skips a placed keystone id that isn't in the catalog, rather than throwing", () => {
    const p: PlacedShelf = { ...placement(), placedKeystones: [{ keystoneId: "nope", xPositionMm: 30 }] };
    expect(measurements.measureVolume(generate(p))).toBeCloseTo(plainVolume, 3);
  });

  it("is watertight for a single, a pair, and a mirrored pair", () => {
    expect(openEdges(generate(placement([[SINGLE, 50]])))).toBe(0);
    expect(openEdges(generate(placement([[PAIR, 1.3]])))).toBe(0);
    expect(openEdges(generate(placement([[PAIR, 180]])))).toBe(0);
  });
});

describe("device cutouts", () => {
  it("cuts a device's front face plus 0.5mm all round, lifted 3mm onto the grid bosses", () => {
    // A 25mm switch rests on the bosses at 3mm: its face runs 3–28mm up the
    // plate, so the opening is 2.5–28.5mm, 0.5mm wider each side.
    expect(DEVICE_LIFT).toBe(3);
    const opening = (158 + 2 * DEVICE_CUTOUT_CLEARANCE) * (28.5 - 2.5);
    const removed = plainVolume - measurements.measureVolume(generate(placement([], [[SWITCH, 20]])));
    expect(removed).toBeCloseTo(opening * FACEPLATE_THICKNESS, 3);
    const plate = generate(placement([], [[SWITCH, 20]]));
    expect(solidAt(plate, 60, 2.2, 2)).toBe(true); // bottom strip, below the lifted device
    expect(solidAt(plate, 60, 2.8, 2)).toBe(false); // opening starts 0.5mm under the device
    expect(solidAt(plate, 60, 28.3, 2)).toBe(false); // ...and ends 0.5mm over it
    expect(solidAt(plate, 60, 28.7, 2)).toBe(true);
  });

  it("stops a tall device's opening at the top strip, keeping the frame closed", () => {
    // The M920q (37mm) lifted 3mm reaches 40mm — past the 38.7mm the 3mm top strip allows.
    expect(DEVICE_CUTOUT_TOP_STRIP).toBe(3);
    const opening = (179 + 2 * DEVICE_CUTOUT_CLEARANCE) * (FACEPLATE_HEIGHT - 3 - (DEVICE_LIFT - DEVICE_CUTOUT_CLEARANCE));
    const removed = plainVolume - measurements.measureVolume(generate(placement([], [[M920Q, 26.5]])));
    expect(removed).toBeCloseTo(opening * FACEPLATE_THICKNESS, 3);
    expect(DEVICE_CUTOUT_BOTTOM_STRIP).toBeLessThan(DEVICE_LIFT - DEVICE_CUTOUT_CLEARANCE);
  });

  it("skips a device whose height isn't measured, rather than guessing an opening", () => {
    expect(measurements.measureVolume(generate(placement([], [[UNMEASURED, 26.5]])))).toBeCloseTo(plainVolume, 3);
  });

  it("builds the real M920q layout: pair at 1.3, a 2mm cage wall, then the PC's opening — watertight", () => {
    const plate = generate(placement([[PAIR, 1.3]], [[M920Q, 26.5]]));
    // Pair footprint 1.3–23.5, cage wall 23.5–25.5, plate 25.5–26, PC opening from 26.
    expect(solidAt(plate, 24.5, 20, 7)).toBe(true); // the cage wall, full cage depth
    expect(solidAt(plate, 25.8, 20, 2)).toBe(true); // the extra 0.5mm of plate from the tighter clearance
    expect(solidAt(plate, 26.3, 20, 2)).toBe(false); // the PC opening
    expect(solidAt(plate, 205.7, 20, 2)).toBe(false); // opening ends 0.5mm past the PC (205.5)…
    expect(solidAt(plate, 206.2, 20, 2)).toBe(true); // …then plate
    expect(openEdges(plate)).toBe(0);
  });
});

describe("exportFaceplateSTL", () => {
  it("produces a structurally valid binary STL buffer", () => {
    const buffer = exportFaceplateSTL(generate(placement([[SINGLE, 50]])));
    // Binary STL: an 80-byte header, a 4-byte little-endian triangle
    // count, then 50 bytes per triangle.
    const view = new DataView(buffer);
    const triangleCount = view.getUint32(80, true);
    expect(triangleCount).toBeGreaterThan(0);
    expect(buffer.byteLength).toBe(84 + triangleCount * 50);
  });
});
