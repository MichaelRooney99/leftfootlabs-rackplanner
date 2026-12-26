import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// Same reasoning as devices.test.ts: db/index.ts opens the database at
// module load, so RACKPLANNER_DB_PATH has to be set before that import —
// dynamic imports below, awaited after the env var is set.
const TEST_DB_PATH = path.join(os.tmpdir(), `rackplanner-test-shelves-${Date.now()}-${process.pid}.db`);
process.env.RACKPLANNER_DB_PATH = TEST_DB_PATH;

const { db, migrate } = await import("./index.js");
const { seed } = await import("./seed.js");
const { getAllApprovedShelves, getShelf, getRackProfile } = await import("./shelves.js");

describe("shelf row -> Shelf shape", () => {
  beforeAll(() => {
    migrate();
    seed();
  });

  afterAll(() => {
    // db.close() before rmSync — better-sqlite3 holds the file open,
    // Windows locks it (EPERM) until something closes it first.
    db.close();
    fs.rmSync(TEST_DB_PATH, { force: true });
    fs.rmSync(`${TEST_DB_PATH}-wal`, { force: true });
    fs.rmSync(`${TEST_DB_PATH}-shm`, { force: true });
  });

  it("getAllApprovedShelves returns exactly the camelCase Shelf shape", () => {
    const shelves = getAllApprovedShelves();
    expect(shelves.length).toBeGreaterThan(0);

    const expectedKeys = [
      "id",
      "name",
      "manufacturer",
      "widthMm",
      "uHeight",
      "maxDepthMm",
      "maxWeightKg",
      "usableWidthMm",
      "isStandard",
      "isRetired",
      "source",
      "status",
    ].sort();

    for (const shelf of shelves) {
      expect(Object.keys(shelf).sort()).toEqual(expectedKeys);
      expect(typeof shelf.widthMm).toBe("number");
      expect(typeof shelf.uHeight).toBe("number");
      expect(typeof shelf.maxDepthMm).toBe("number");
      expect(typeof shelf.isStandard).toBe("boolean"); // real boolean, not a raw 0|1 off the row
      expect(typeof shelf.isRetired).toBe("boolean");
    }
  });

  it("seeds fourteen shelves: nine real third-party ones, leftfootLabs' tray in four depths, and its panel", () => {
    const shelves = getAllApprovedShelves();
    expect(shelves.length).toBe(14);
    expect(shelves.filter((s) => s.manufacturer === "leftfootLabs").map((s) => s.id).sort()).toEqual([
      "leftfootlabs-panel-10in-1u",
      "leftfootlabs-tray-10in-1u-125mm",
      "leftfootlabs-tray-10in-1u-150mm",
      "leftfootlabs-tray-10in-1u-175mm",
      "leftfootlabs-tray-10in-1u-200mm",
    ]);
  });

  it("gives each tray depth the floor behind its faceplate slots as its max depth", () => {
    const depths = [125, 150, 175, 200].map((d) => getShelf(`leftfootlabs-tray-10in-1u-${d}mm`)!.maxDepthMm);
    expect(depths).toEqual([117, 142, 167, 192]);
  });

  it("gives the panel no depth", () => {
    expect(getShelf("leftfootlabs-panel-10in-1u")!.maxDepthMm).toBe(0);
  });

  it("retires every reference shelf, keeping it so layouts that use it still load, and leaves only the trays and panel offered", () => {
    const shelves = getAllApprovedShelves();
    const offered = shelves.filter((s) => !s.isRetired);
    expect(offered.map((s) => s.manufacturer)).toEqual(Array(5).fill("leftfootLabs"));
    expect(shelves.filter((s) => s.isRetired)).toHaveLength(9);
    // Still there by id, with its real dimensions.
    expect(getShelf("community-6x-ssd-mount")!.isRetired).toBe(true);
    expect(getShelf("community-6x-ssd-mount")!.maxDepthMm).toBe(94.75);
  });

  it("seeds the two drive mounts from their measured mesh dimensions, not the rotated slicer readout", () => {
    const ssd = getShelf("community-6x-ssd-mount")!;
    const hdd = getShelf("community-3-5-hdd-mount")!;
    expect([ssd.widthMm, ssd.maxDepthMm, ssd.uHeight]).toEqual([254, 94.75, 1]);
    expect([hdd.widthMm, hdd.maxDepthMm, hdd.uHeight]).toEqual([255, 135.72, 1]);
    // Neither is a faceplate shelf — they carry their own front panels.
    expect(ssd.usableWidthMm).toBeNull();
    expect(hdd.usableWidthMm).toBeNull();
  });

  it("getShelf returns the same shape as a single lookup", () => {
    const [first] = getAllApprovedShelves();
    const shelf = getShelf(first.id);

    expect(shelf).toBeDefined();
    expect(shelf!.id).toBe(first.id);
    expect(typeof shelf!.widthMm).toBe("number");
  });

  it("getShelf returns undefined for an unknown id, not a thrown error", () => {
    expect(getShelf("does-not-exist")).toBeUndefined();
  });

  it("all seeded shelves have maxWeightKg as an unmeasured null, not a guessed value", () => {
    // None of the seeded shelves had a measured weight capacity
    // available. A non-null value here would mean someone guessed a
    // number rather than flagging it as unmeasured.
    const shelves = getAllApprovedShelves();
    for (const shelf of shelves) {
      expect(shelf.maxWeightKg).toBeNull();
    }
  });

  it("every seeded shelf except the faceplate trays and the panel has usableWidthMm as an unmeasured null, not a guessed value", () => {
    // Real fact, not the same for every shelf anymore — the universal tray
    // (see below) has a real measured usableWidthMm, the first one.
    const shelves = getAllApprovedShelves();
    const measured = ["community-universal-tray-13cm", "leftfootlabs-panel-10in-1u", ...[125, 150, 175, 200].map((d) => `leftfootlabs-tray-10in-1u-${d}mm`)];
    const unmeasured = shelves.filter((s) => !measured.includes(s.id));
    expect(unmeasured).toHaveLength(8);
    for (const shelf of unmeasured) {
      expect(shelf.usableWidthMm).toBeNull();
    }
  });

  it("the universal tray's usable width is its measured 200mm face, not its faceplate's 214mm bounding box", () => {
    const tray = getShelf("community-universal-tray-13cm");
    expect(tray).toBeDefined();
    expect(tray!.widthMm).toBe(254);
    expect(tray!.maxDepthMm).toBe(133);
    expect(tray!.usableWidthMm).toBe(200);
  });

  it("includes the two one-piece bracket shelves with their real measured dimensions", () => {
    const optiplex = getShelf("dell-optiplex-micro-flush-front");
    expect(optiplex).toBeDefined();
    expect(optiplex!.widthMm).toBe(253.998);
    expect(optiplex!.maxDepthMm).toBe(176.498);

    const tpLink = getShelf("tp-link-tl-sg108e-bracket");
    expect(tpLink).toBeDefined();
    expect(tpLink!.widthMm).toBe(254);
    expect(tpLink!.maxDepthMm).toBe(102.53);
  });

  it("getRackProfile returns the seeded universal 10-inch standard, including the gap table and faceplate constants", () => {
    const profile = getRackProfile();
    expect(profile.widthMm).toBe(254);
    expect(profile.toleranceMm).toBe(2);
    expect(profile.uHeightMm).toBe(44.45);
    expect(profile.minSpacingMm).toBe(4);
    expect(profile.edgeMarginMm).toBe(2.5);
    expect(profile.deviceKeystoneGapMm).toBe(3);
    expect(profile.keystoneGapMm).toBe(2);
    expect(profile.keystoneEdgeMarginMm).toBe(1.3);
    expect(profile.faceplateHeightMm).toBe(41.7);
    expect(profile.faceplateThicknessMm).toBe(5);
  });

  it("flags the four leftfootLabs trays and the panel as standard", () => {
    const shelves = getAllApprovedShelves();
    const standard = shelves.filter((s) => s.isStandard);
    expect(standard.map((s) => s.id).sort()).toEqual(["leftfootlabs-panel-10in-1u", ...[125, 150, 175, 200].map((d) => `leftfootlabs-tray-10in-1u-${d}mm`)]);
    for (const tray of standard) {
      expect(tray.widthMm).toBe(254);
      expect(tray.uHeight).toBe(1);
      expect(tray.usableWidthMm).toBe(208);
      expect(tray.isRetired).toBe(false);
    }
    expect(getShelf("leftfootlabs-tray-10in-1u-200mm")!.maxDepthMm).toBe(192); // deep enough for the 182.9mm M920q
  });
});
