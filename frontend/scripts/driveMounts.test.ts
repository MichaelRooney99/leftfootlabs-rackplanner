import type { Manifold as ManifoldT } from "manifold-3d";
import { beforeAll, describe, expect, it } from "vitest";
import { DRIVE_FOOTPRINT, DRIVE_FRONT_Y, driveDepthOnTray, driveFootholds, STACK_PITCH } from "../src/lib/drives";
import { GRID_PITCH_X, GRID_TOP_Z, TRAY_HEIGHT } from "../src/lib/trayFit";
import { generateHddPlate, generateSsdPlate, HDD, SSD } from "./driveMounts";
import { generateTray, loadManifold } from "./trayGeometry";

type Range = [number, number];
let ssd: ManifoldT;
let hdd: ManifoldT;
let box: (x: Range, y: Range, z: Range) => ManifoldT;
let union: (parts: ManifoldT[]) => ManifoldT;
let screws: (mount: typeof SSD | typeof HDD, outsideX: number, shaft: number, head: number, length: number, backedOut?: number) => ManifoldT;
let standoff: (x: number, y: number) => ManifoldT;

beforeAll(async () => {
  const { Manifold } = await loadManifold();
  box = (x, y, z) => Manifold.cube([x[1] - x[0], y[1] - y[0], z[1] - z[0]]).translate([x[0], y[0], z[0]]);
  union = (parts) => Manifold.union(parts);
  screws = (mount, outsideX, shaft, head, length, backedOut = 0) => {
    const seat = outsideX - mount.head.recess + backedOut;
    const rod = (r: number, from: number, to: number, y: number) => Manifold.cylinder(to - from, r, r, 32).rotate([0, 90, 0]).translate([from, y, mount.holeZ]);
    const side = union(mount.holesY.flatMap((y) => [rod(shaft, seat - length, seat, y), rod(head, seat, seat + 1.65, y)]));
    return union([side, side.mirror([1, 0, 0])]);
  };
  // Mike's 6+6: a 5.9mm body, 4.6mm across the flats.
  standoff = (x, y) => Manifold.cylinder(5.9, 4.6 / Math.sqrt(3), 4.6 / Math.sqrt(3), 6).translate([x, y, 3]);
  [ssd, hdd] = [await generateSsdPlate(), await generateHddPlate()];
});

const overlap = (a: ManifoldT, b: ManifoldT) => a.intersect(b).volume();
const drive25 = () => box([-34.925, 34.925], [DRIVE_FRONT_Y, DRIVE_FRONT_Y + 100.35], [SSD.floor, SSD.floor + 7]);
const drive35 = () => box([-50.8, 50.8], [DRIVE_FRONT_Y, DRIVE_FRONT_Y + 147], [HDD.seat, HDD.seat + 26.1]);

describe("the 2.5-inch plate", () => {
  it("is one solid piece", () => {
    expect(ssd.status()).toBe("NoError");
    expect(ssd.decompose()).toHaveLength(1);
  });

  it("holds a 7mm drive, clear of it, with its screws seated between 1.5 and 3mm deep", () => {
    expect(overlap(ssd, drive25())).toBeCloseTo(0, 4);
    expect(overlap(ssd, screws(SSD, SSD.tabX[1], 1.48, 2.85, 6))).toBeCloseTo(0, 4);
    const intoDrive = 6 - (SSD.tabX[1] - SSD.head.recess - 34.925);
    expect(intoDrive).toBeGreaterThan(1.5);
    expect(intoDrive).toBeLessThan(3);
  });

  it("lets a drive with loose screws drop in, and won't let a tightened one lift out", () => {
    const loose = union([drive25(), screws(SSD, SSD.tabX[1], 1.48, 2.85, 6, 1.2)]);
    for (const up of [0.5, 2, 4]) expect(overlap(ssd, loose.translate([0, 0, up]))).toBeCloseTo(0, 4);
    expect(overlap(ssd, screws(SSD, SSD.tabX[1], 1.48, 2.85, 6).translate([0, 0, 0.5]))).toBeGreaterThan(0.1);
  });

  it("has a rib down each side as high as the front lip", () => {
    for (const x of [-37, 37]) {
      expect(overlap(ssd, box([x - 0.5, x + 0.5], [50, 90], [2.5, 2.9]))).toBeCloseTo(16, 3);
      expect(overlap(ssd, box([x - 0.5, x + 0.5], [50, 90], [3.05, 9]))).toBeCloseTo(0, 4);
    }
  });

  it("stacks four high inside 1U, lined up by its tabs, in any tray it's allowed in", async () => {
    const posts = driveFootholds("2.5", 0).map(([x, y]) => standoff(x, y));
    const level = (n: number) => union([ssd, drive25(), ...(n < 3 ? posts : [])]).translate([0, 0, n * STACK_PITCH]);
    for (let n = 0; n < 3; n++) expect(overlap(level(n), level(n + 1))).toBeCloseTo(0, 3);
    for (const [dx, dy] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) {
      expect(overlap(ssd, ssd.translate([dx, dy, STACK_PITCH]))).toBeGreaterThan(1);
    }
    const stack = union([0, 1, 2, 3].map(level));
    expect(GRID_TOP_Z + stack.boundingBox().max[2]).toBeLessThan(TRAY_HEIGHT - 2);
    const tray = await generateTray(175);
    const reach = 104 - 2.5 - DRIVE_FOOTPRINT["2.5"].widthMm / 2; // right against either edge margin
    for (const x of [-reach, 0, reach]) expect(overlap(stack.translate([x, 0, GRID_TOP_Z]), tray)).toBeCloseTo(0, 3);
  });
});

describe("the 3.5-inch plate", () => {
  it("is one solid piece that clears the drive and its screws", () => {
    expect(hdd.status()).toBe("NoError");
    expect(hdd.decompose()).toHaveLength(1);
    expect(overlap(hdd, drive35())).toBeCloseTo(0, 4);
    expect(overlap(hdd, screws(HDD, HDD.postX[1], 1.7, 3.45, 6.35))).toBeCloseTo(0, 4);
    expect(6.35 - (HDD.postX[1] - HDD.head.recess - 50.8)).toBeLessThan(3.55);
  });

  it("fits the 200mm tray beside a 2.5-inch stack", async () => {
    const tray = await generateTray(200);
    const x = -(104 - 2.5 - DRIVE_FOOTPRINT["3.5"].widthMm / 2);
    expect(overlap(union([hdd, drive35()]).translate([x, 0, GRID_TOP_Z]), tray)).toBeCloseTo(0, 3);
    expect(DRIVE_FOOTPRINT["3.5"].widthMm + DRIVE_FOOTPRINT["2.5"].widthMm + 4 + 2 * 2.5).toBeLessThanOrEqual(208);
  });
});

describe("the room a drive takes", () => {
  it("covers each plate and its screw heads", () => {
    expect(2 * (SSD.tabX[1] - SSD.head.recess + 1.65)).toBeLessThanOrEqual(DRIVE_FOOTPRINT["2.5"].widthMm);
    expect(2 * (HDD.postX[1] - HDD.head.recess + 2.1)).toBeLessThanOrEqual(DRIVE_FOOTPRINT["3.5"].widthMm);
  });

  it("needs the 175mm tray for a 2.5-inch drive and the 200mm one for a 3.5", () => {
    expect(driveDepthOnTray("2.5")).toBeCloseTo(154.35);
    expect(driveDepthOnTray("3.5")).toBeCloseTo(191);
  });

  it("always reaches two footholds, wherever the mount sits", () => {
    for (let x = -64; x <= 64; x += 0.5) {
      const [[a], [b]] = driveFootholds("2.5", x);
      expect(b - a).toBeGreaterThanOrEqual(GRID_PITCH_X - 1e-6);
      for (const hole of [a, b]) expect(Math.abs(hole)).toBeLessThanOrEqual(3 * GRID_PITCH_X + 1e-6);
    }
    for (let x = -46; x <= 46; x += 0.5) {
      const [[a], [b]] = driveFootholds("3.5", x);
      expect(b - a).toBeGreaterThanOrEqual(2 * GRID_PITCH_X - 1e-6);
    }
  });
});
