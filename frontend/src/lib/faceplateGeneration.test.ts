import { describe, it, expect } from "vitest";
import { booleans, measurements, primitives } from "@jscad/modeling";
import {
  generateFaceplateGeometry,
  exportFaceplateSTL,
  DEVICE_CUTOUT_BOTTOM_STRIP,
  DEVICE_CUTOUT_CLEARANCE,
  KEYSTONE_PANEL_THICKNESS,
  KEYSTONE_POCKET_MARGIN,
  KEYSTONE_STACK_GAP,
} from "./faceplateGeneration";
import { FACE_WIDTH, FACEPLATE_HEIGHT, FACEPLATE_THICKNESS, FIT_CLEARANCE, TAB_REACH, TAB_THICKNESS } from "./trayFit";

const { cuboid } = primitives;
import type { Device, Keystone, PlacedShelf, Shelf } from "./api";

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
  source: "curated",
  status: "approved",
};

const NO_WIDTH_SHELF: Shelf = { ...TRAY_SHELF, id: "no-width", usableWidthMm: null };

const REAL_KEYSTONE: Keystone = { id: "keystone-standard", name: "Standard Keystone Jack", widthMm: 14.5, heightMm: 16, stackCount: 1 };
const STACKED_PAIR: Keystone = { id: "keystone-stacked-pair", name: "Keystone Jacks ×2, stacked", widthMm: 16, heightMm: 14.5, stackCount: 2 };
const keystonesById = new Map([
  [REAL_KEYSTONE.id, REAL_KEYSTONE],
  [STACKED_PAIR.id, STACKED_PAIR],
]);

// Lenovo M920q as seeded: 179mm wide, 37mm tall on its feet.
const M920Q: Device = {
  id: "lenovo-thinkcentre-m920q",
  name: "Lenovo ThinkCentre M920q Tiny",
  manufacturer: "Lenovo",
  uHeight: 1,
  depthMm: 182.9,
  weightKg: 1.32,
  wattage: 35,
  widthMm: 179,
  heightMm: 37,
  source: "curated",
  status: "approved",
  isKitItem: false,
};
const UNMEASURED: Device = { ...M920Q, id: "unmeasured", heightMm: null };
const devicesById = new Map([
  [M920Q.id, M920Q],
  [UNMEASURED.id, UNMEASURED],
]);

const placementWith = (...xs: number[]): PlacedShelf => ({
  shelfId: TRAY_SHELF.id,
  startU: 1,
  placedDevices: [],
  placedKeystones: xs.map((xPositionMm) => ({ keystoneId: REAL_KEYSTONE.id, xPositionMm })),
});

const volumeOf = (p: PlacedShelf) => measurements.measureVolume(generateFaceplateGeometry(TRAY_SHELF, p, keystonesById));

// What the plate should weigh in mm³, worked out by hand from the design:
// the 5mm body between the flanges (less the fit play), plus a 2mm-thick
// tab at each end reaching 4.5mm past the face.
const play = FIT_CLEARANCE / 2;
const bodyVolume = (FACE_WIDTH - 2 * play) * FACEPLATE_HEIGHT * FACEPLATE_THICKNESS;
const tabVolume = (4.5 + play) * FACEPLATE_HEIGHT * TAB_THICKNESS;
const plainVolume = bodyVolume + 2 * tabVolume;

// One keystone removes a through-cut of its own size, plus a pocket ring
// around it taken down to the thin panel thickness.
const cutArea = 14.5 * 16;
const pocketArea = (14.5 + 2 * KEYSTONE_POCKET_MARGIN) * (16 + 2 * KEYSTONE_POCKET_MARGIN);
const perKeystone = cutArea * FACEPLATE_THICKNESS + (pocketArea - cutArea) * (FACEPLATE_THICKNESS - KEYSTONE_PANEL_THICKNESS);

describe("generateFaceplateGeometry", () => {
  it("throws for a shelf with no measured usable width, rather than guessing one", () => {
    expect(() => generateFaceplateGeometry(NO_WIDTH_SHELF, placementWith(), keystonesById)).toThrow();
  });

  it("is the tray's faceplate shape: 5mm body, 2mm tabs reaching 4.5mm past the face, standing flush with the tray top", () => {
    const geometry = generateFaceplateGeometry(TRAY_SHELF, placementWith(), keystonesById);
    const [min, max] = measurements.measureBoundingBox(geometry);
    // Face runs 0–208 in the plate's own X, so the tabs reach −4.5 to 212.5.
    expect(min[0]).toBeCloseTo(-4.5, 6);
    expect(max[0]).toBeCloseTo(FACE_WIDTH + 4.5, 6);
    expect(max[1] - min[1]).toBeCloseTo(FACEPLATE_HEIGHT, 6);
    expect(max[2] - min[2]).toBeCloseTo(FACEPLATE_THICKNESS, 6);
    expect(measurements.measureVolume(geometry)).toBeCloseTo(plainVolume, 3);
  });

  it("cuts a keystone through the plate and thins a pocket around it to a clip-in 2mm panel", () => {
    expect(plainVolume - volumeOf(placementWith(20))).toBeCloseTo(perKeystone, 3);
  });

  it("cuts two separate keystones independently", () => {
    expect(plainVolume - volumeOf(placementWith(20, 100))).toBeCloseTo(2 * perKeystone, 3);
  });

  it("leaves a solid wall between the pockets of keystones at the 8mm minimum spacing", () => {
    // 8mm apart, two 3mm pocket margins still leave 2mm of full-thickness
    // plate between them — each keystone removes exactly its own share.
    expect(plainVolume - volumeOf(placementWith(20, 20 + 14.5 + 8))).toBeCloseTo(2 * perKeystone, 3);
  });

  it("merges overlapping pockets without removing anything twice", () => {
    // 4mm apart (closer than validation allows, but the generator must
    // still be correct): the pockets overlap by 2mm.
    const overlap = 2 * (16 + 2 * KEYSTONE_POCKET_MARGIN) * (FACEPLATE_THICKNESS - KEYSTONE_PANEL_THICKNESS);
    expect(plainVolume - volumeOf(placementWith(20, 20 + 14.5 + 4))).toBeCloseTo(2 * perKeystone - overlap, 3);
  });

  it("skips a placed keystone id that isn't in the catalog, rather than throwing", () => {
    const placement: PlacedShelf = {
      ...placementWith(),
      placedKeystones: [{ keystoneId: "does-not-exist", xPositionMm: 20 }],
    };
    expect(() => generateFaceplateGeometry(TRAY_SHELF, placement, keystonesById)).not.toThrow();
    expect(volumeOf(placement)).toBeCloseTo(plainVolume, 3);
  });
});

describe("device and stacked-keystone cutouts", () => {
  const withDevice = (deviceId: string, x: number, keystones: PlacedShelf["placedKeystones"] = []): PlacedShelf => ({
    shelfId: TRAY_SHELF.id,
    startU: 1,
    placedDevices: [{ deviceId, xPositionMm: x }],
    placedKeystones: keystones,
  });
  const volume = (p: PlacedShelf) => measurements.measureVolume(generateFaceplateGeometry(TRAY_SHELF, p, keystonesById, devicesById));

  it("cuts a device's whole front face plus 1mm all round, keeping a solid strip along the bottom", () => {
    // 181mm wide (179 + 1 each side); from the 2mm bottom strip up to 38mm (37 + 1).
    const opening = (179 + 2 * DEVICE_CUTOUT_CLEARANCE) * (37 + DEVICE_CUTOUT_CLEARANCE - DEVICE_CUTOUT_BOTTOM_STRIP);
    expect(plainVolume - volume(withDevice(M920Q.id, 26.5))).toBeCloseTo(opening * FACEPLATE_THICKNESS, 3);
  });

  it("skips a device whose height isn't measured, rather than guessing an opening", () => {
    expect(volume(withDevice(UNMEASURED.id, 26.5))).toBeCloseTo(plainVolume, 3);
  });

  it("cuts a stacked pair as two sideways openings one above the other, each thinned for clip-in", () => {
    const placement: PlacedShelf = { ...placementWith(), placedKeystones: [{ keystoneId: STACKED_PAIR.id, xPositionMm: 2.5 }] };
    const cut = 2 * 16 * 14.5;
    // Two pockets, each 3mm round its opening; 3.2mm apart, so they overlap
    // vertically by 2×3 − 3.2 = 2.8mm and merge into one.
    // At 2.5mm from the edge the 3mm pocket would run off the face, so it
    // stops at the body's edge (0.15mm in, half the fit clearance).
    const pocketWidth = 2.5 + 16 + KEYSTONE_POCKET_MARGIN - FIT_CLEARANCE / 2;
    const pocketUnion = pocketWidth * (2 * (14.5 + 2 * KEYSTONE_POCKET_MARGIN) - (2 * KEYSTONE_POCKET_MARGIN - KEYSTONE_STACK_GAP));
    const expected = cut * FACEPLATE_THICKNESS + (pocketUnion - cut) * (FACEPLATE_THICKNESS - KEYSTONE_PANEL_THICKNESS);
    expect(plainVolume - volume(placement)).toBeCloseTo(expected, 3);
  });

  it("never cuts into the tab, even for a jack at the 2.5mm edge margin", () => {
    const geometry = generateFaceplateGeometry(
      TRAY_SHELF,
      { ...placementWith(), placedKeystones: [{ keystoneId: STACKED_PAIR.id, xPositionMm: 2.5 }] },
      keystonesById,
      devicesById
    );
    const tabOnly = booleans.intersect(geometry, cuboid({ size: [10, 100, 100], center: [-5 + FIT_CLEARANCE / 2, 0, 0] }));
    const tabReach = TAB_REACH - FACE_WIDTH / 2;
    expect(measurements.measureVolume(tabOnly)).toBeCloseTo((tabReach + FIT_CLEARANCE / 2) * FACEPLATE_HEIGHT * TAB_THICKNESS, 3);
  });

  it("fits the real M920q layout on the 208mm face: stacked pair, then the PC, with nothing overlapping", () => {
    // 2.5 + 16 + 8 + 179 + 2.5 = 208. The pair's pocket and the PC's opening
    // are separate cuts; removed volume is exactly their sum.
    const both = volume(withDevice(M920Q.id, 26.5, [{ keystoneId: STACKED_PAIR.id, xPositionMm: 2.5 }]));
    const pairOnly = volume({ ...placementWith(), placedKeystones: [{ keystoneId: STACKED_PAIR.id, xPositionMm: 2.5 }] });
    const pcOnly = volume(withDevice(M920Q.id, 26.5));
    expect(plainVolume - both).toBeCloseTo(plainVolume - pairOnly + (plainVolume - pcOnly), 3);
  });
});

describe("exportFaceplateSTL", () => {
  it("produces a structurally valid binary STL buffer", () => {
    const buffer = exportFaceplateSTL(generateFaceplateGeometry(TRAY_SHELF, placementWith(20), keystonesById));
    // Binary STL: an 80-byte header, a 4-byte little-endian triangle
    // count, then 50 bytes per triangle.
    const view = new DataView(buffer);
    const triangleCount = view.getUint32(80, true);
    expect(triangleCount).toBeGreaterThan(0);
    expect(buffer.byteLength).toBe(84 + triangleCount * 50);
  });
});
