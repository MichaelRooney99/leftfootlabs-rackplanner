import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const TEST_DB_PATH = path.join(os.tmpdir(), `rackplanner-test-keystones-${Date.now()}-${process.pid}.db`);
process.env.RACKPLANNER_DB_PATH = TEST_DB_PATH;

const { db, migrate } = await import("./index.js");
const { seed } = await import("./seed.js");
const { getAllKeystones, getKeystone } = await import("./keystones.js");

// Every keystone jack shares the same standardized face regardless of
// connector type, so one row covers them all. The seeded sizes are the
// cage footprint each jack needs in a printed faceplate, measured over
// test prints — not the bare 14.5 × 16 jack.
describe("keystones — real seeded standard, not a synthetic fixture", () => {
  beforeAll(() => {
    migrate();
    seed();
  });

  afterAll(() => {
    db.close();
    fs.rmSync(TEST_DB_PATH, { force: true });
    fs.rmSync(`${TEST_DB_PATH}-wal`, { force: true });
    fs.rmSync(`${TEST_DB_PATH}-shm`, { force: true });
  });

  it("getAllKeystones returns exactly the camelCase Keystone shape", () => {
    const keystones = getAllKeystones();
    expect(keystones.length).toBe(9); // the jack, the stacked pair, a cable clip for each, the blank, three cable windows and the fan mount
    expect(Object.keys(keystones[0]).sort()).toEqual(["id", "name", "widthMm", "heightMm", "stackCount"].sort());
    expect(typeof keystones[0].widthMm).toBe("number");
    expect(typeof keystones[0].heightMm).toBe("number");
  });

  it("seeds a single jack's cage footprint — 15.0mm wide x 22.2mm tall, upright", () => {
    const keystone = getKeystone("keystone-standard");
    expect(keystone).toBeDefined();
    expect(keystone!.widthMm).toBe(15.0);
    expect(keystone!.heightMm).toBe(22.2);
  });

  it("seeds a stacked pair: two sideways jacks, 4.7mm apart, in one 22.2mm-wide column", () => {
    const pair = getKeystone("keystone-stacked-pair")!;
    expect([pair.widthMm, pair.heightMm, pair.stackCount]).toEqual([22.2, 34.7, 2]);
    expect(getKeystone("keystone-standard")!.stackCount).toBe(1);
  });

  it("seeds a cable clip the same size as each jack, since it uses the same opening", () => {
    const size = (id: string) => {
      const { widthMm, heightMm, stackCount } = getKeystone(id)!;
      return [widthMm, heightMm, stackCount];
    };
    expect(size("keystone-cable-clip")).toEqual(size("keystone-standard"));
    expect(size("keystone-cable-clip-pair")).toEqual(size("keystone-stacked-pair"));
  });

  it("seeds a blank the size of a jack, and three cable windows of one size", () => {
    const blank = getKeystone("keystone-blank")!;
    expect([blank.widthMm, blank.heightMm]).toEqual([15.0, 22.2]);
    for (const id of ["cable-window-empty", "cable-window-clip", "cable-window-comb"]) {
      const window = getKeystone(id)!;
      expect([window.widthMm, window.heightMm, window.stackCount]).toEqual([38.0, 34.7, 1]);
    }
  });

  it("seeds a 40mm fan with 0.5mm either side, so five don't fit a 208mm face but four do", () => {
    const fan = getKeystone("fan-40mm")!;
    expect([fan.widthMm, fan.heightMm, fan.stackCount]).toEqual([41, 41, 1]);
    const across = (n: number) => 2 * 1.3 + n * fan.widthMm + (n - 1) * 2;
    expect(across(4)).toBeLessThanOrEqual(208);
    expect(across(5)).toBeGreaterThan(208);
  });

  it("getKeystone returns undefined for an unknown id, not a thrown error", () => {
    expect(getKeystone("does-not-exist")).toBeUndefined();
  });
});
