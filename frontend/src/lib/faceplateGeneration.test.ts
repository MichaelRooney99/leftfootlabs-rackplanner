import { describe, it, expect } from "vitest";
import { generateFaceplateGeometry, exportFaceplateSTL } from "./faceplateGeneration";
import type { Keystone, PlacedShelf, RackProfile, Shelf } from "./api";

const RACK_PROFILE: RackProfile = {
  widthMm: 254,
  toleranceMm: 2,
  uHeightMm: 44.45,
  minSpacingMm: 8,
  faceplateHeightMm: 44.4,
  faceplateThicknessMm: 2.4,
};

const STANDARD_SHELF: Shelf = {
  id: "community-universal-tray-13cm",
  name: "Universal 10-inch Rack Tray",
  manufacturer: null,
  widthMm: 254,
  uHeight: 1,
  maxDepthMm: 133,
  maxWeightKg: null,
  usableWidthMm: 214,
  isStandard: true,
  source: "curated",
  status: "approved",
};

const NO_WIDTH_SHELF: Shelf = { ...STANDARD_SHELF, id: "no-width", usableWidthMm: null };

const REAL_KEYSTONE: Keystone = { id: "keystone-standard", name: "Standard Keystone Jack", widthMm: 14.5, heightMm: 16 };
const keystonesById = new Map([[REAL_KEYSTONE.id, REAL_KEYSTONE]]);

describe("generateFaceplateGeometry", () => {
  it("throws a real error for a shelf with no measured usable width, rather than guessing one", () => {
    const placement: PlacedShelf = { shelfId: NO_WIDTH_SHELF.id, startU: 1, placedDevices: [], placedKeystones: [] };
    expect(() => generateFaceplateGeometry(NO_WIDTH_SHELF, RACK_PROFILE, placement, keystonesById)).toThrow();
  });

  it("generates a plain plate with no cutouts when nothing is placed", () => {
    const placement: PlacedShelf = { shelfId: STANDARD_SHELF.id, startU: 1, placedDevices: [], placedKeystones: [] };
    const geometry = generateFaceplateGeometry(STANDARD_SHELF, RACK_PROFILE, placement, keystonesById);
    // A plain cuboid has exactly 6 polygons (one per face) — confirms no
    // boolean operation ran at all when there's nothing to cut.
    expect(geometry.polygons.length).toBe(6);
  });

  it("generates a real cutout for a placed keystone, changing the polygon structure", () => {
    const placement: PlacedShelf = {
      shelfId: STANDARD_SHELF.id,
      startU: 1,
      placedDevices: [],
      placedKeystones: [{ keystoneId: REAL_KEYSTONE.id, xPositionMm: 20 }],
    };
    const geometry = generateFaceplateGeometry(STANDARD_SHELF, RACK_PROFILE, placement, keystonesById);
    // A real boolean subtraction changes the polygon count from the
    // plain 6-face plate — the exact number depends on JSCAD's own
    // triangulation, not something to hardcode, but "more than 6" is a
    // real, meaningful signal that a cut actually happened.
    expect(geometry.polygons.length).toBeGreaterThan(6);
  });

  it("skips a placed keystone id that isn't in the catalog, rather than throwing", () => {
    const placement: PlacedShelf = {
      shelfId: STANDARD_SHELF.id,
      startU: 1,
      placedDevices: [],
      placedKeystones: [{ keystoneId: "does-not-exist", xPositionMm: 20 }],
    };
    expect(() => generateFaceplateGeometry(STANDARD_SHELF, RACK_PROFILE, placement, keystonesById)).not.toThrow();
    const geometry = generateFaceplateGeometry(STANDARD_SHELF, RACK_PROFILE, placement, keystonesById);
    expect(geometry.polygons.length).toBe(6); // no real cut happened
  });

  it("generates two separate real cutouts for two placed keystones", () => {
    const placement: PlacedShelf = {
      shelfId: STANDARD_SHELF.id,
      startU: 1,
      placedDevices: [],
      placedKeystones: [
        { keystoneId: REAL_KEYSTONE.id, xPositionMm: 20 },
        { keystoneId: REAL_KEYSTONE.id, xPositionMm: 60 },
      ],
    };
    const geometry = generateFaceplateGeometry(STANDARD_SHELF, RACK_PROFILE, placement, keystonesById);
    const oneKeystonePlacement: PlacedShelf = {
      shelfId: STANDARD_SHELF.id,
      startU: 1,
      placedDevices: [],
      placedKeystones: [{ keystoneId: REAL_KEYSTONE.id, xPositionMm: 20 }],
    };
    const oneKeystoneGeometry = generateFaceplateGeometry(STANDARD_SHELF, RACK_PROFILE, oneKeystonePlacement, keystonesById);
    // Two real, separate cuts produce more geometry than one — not
    // asserting an exact number, since JSCAD's triangulation isn't
    // something to hardcode against, but a real relative comparison.
    expect(geometry.polygons.length).toBeGreaterThan(oneKeystoneGeometry.polygons.length);
  });
});

describe("exportFaceplateSTL", () => {
  it("produces a real, structurally valid binary STL buffer", () => {
    const placement: PlacedShelf = {
      shelfId: STANDARD_SHELF.id,
      startU: 1,
      placedDevices: [],
      placedKeystones: [{ keystoneId: REAL_KEYSTONE.id, xPositionMm: 20 }],
    };
    const geometry = generateFaceplateGeometry(STANDARD_SHELF, RACK_PROFILE, placement, keystonesById);
    const buffer = exportFaceplateSTL(geometry);

    // Real binary STL structure: an 80-byte header, then a 4-byte
    // little-endian triangle count, then 50 real bytes per triangle
    // (12 floats for normal+3 vertices, plus a 2-byte attribute count).
    expect(buffer.byteLength).toBeGreaterThan(84);
    const view = new DataView(buffer);
    const triangleCount = view.getUint32(80, true);
    const expectedLength = 84 + triangleCount * 50;
    expect(buffer.byteLength).toBe(expectedLength);
    expect(triangleCount).toBeGreaterThan(0);
  });
});
