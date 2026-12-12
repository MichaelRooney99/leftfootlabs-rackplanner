import { describe, it, expect } from "vitest";
import { measurements } from "@jscad/modeling";
import {
  generateFaceplateGeometry,
  exportFaceplateSTL,
  KEYSTONE_PANEL_THICKNESS,
  KEYSTONE_POCKET_MARGIN,
} from "./faceplateGeneration";
import { FACEPLATE_HEIGHT, FACEPLATE_THICKNESS, FIT_CLEARANCE, TAB_THICKNESS } from "./trayFit";
import type { Keystone, PlacedShelf, Shelf } from "./api";

// The leftfootLabs tray: a 200mm face between its front flanges.
const TRAY_SHELF: Shelf = {
  id: "leftfootlabs-tray-10in-1u-200mm",
  name: "leftfootLabs 10-inch Tray",
  manufacturer: "leftfootLabs",
  widthMm: 254,
  uHeight: 1,
  maxDepthMm: 192,
  maxWeightKg: null,
  usableWidthMm: 200,
  isStandard: true,
  source: "curated",
  status: "approved",
};

const NO_WIDTH_SHELF: Shelf = { ...TRAY_SHELF, id: "no-width", usableWidthMm: null };

const REAL_KEYSTONE: Keystone = { id: "keystone-standard", name: "Standard Keystone Jack", widthMm: 14.5, heightMm: 16 };
const keystonesById = new Map([[REAL_KEYSTONE.id, REAL_KEYSTONE]]);

const placementWith = (...xs: number[]): PlacedShelf => ({
  shelfId: TRAY_SHELF.id,
  startU: 1,
  placedDevices: [],
  placedKeystones: xs.map((xPositionMm) => ({ keystoneId: REAL_KEYSTONE.id, xPositionMm })),
});

const volumeOf = (p: PlacedShelf) => measurements.measureVolume(generateFaceplateGeometry(TRAY_SHELF, p, keystonesById));

// What the plate should weigh in mm³, worked out by hand from the design:
// the 5mm body between the flanges (less the fit play), plus a 2mm-thick
// tab at each end reaching 4.5mm past the 200mm face.
const play = FIT_CLEARANCE / 2;
const bodyVolume = (200 - 2 * play) * FACEPLATE_HEIGHT * FACEPLATE_THICKNESS;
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

  it("is the tray's faceplate shape: 5mm body, 2mm tabs reaching ±104.5mm, 42.5mm tall", () => {
    const geometry = generateFaceplateGeometry(TRAY_SHELF, placementWith(), keystonesById);
    const [min, max] = measurements.measureBoundingBox(geometry);
    // Face runs 0–200 in the plate's own X, so the tabs reach −4.5 to 204.5.
    expect(min[0]).toBeCloseTo(-4.5, 6);
    expect(max[0]).toBeCloseTo(204.5, 6);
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
