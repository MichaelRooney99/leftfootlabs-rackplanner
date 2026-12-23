import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import Database from "better-sqlite3";

// An existing database from before the catalog hierarchy: devices with a
// free-text manufacturer column and a NOT NULL weight, plus a device the
// seed doesn't know about. Built with the old schema first, then opened
// through db/index.ts (which reads RACKPLANNER_DB_PATH at import, hence
// the dynamic imports) and migrated.
const TEST_DB_PATH = path.join(os.tmpdir(), `rackplanner-test-migrate-${Date.now()}-${process.pid}.db`);
const old = new Database(TEST_DB_PATH);
old.exec(`
  CREATE TABLE devices (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, manufacturer TEXT,
    u_height REAL NOT NULL, depth_mm REAL NOT NULL, weight_kg REAL NOT NULL, wattage REAL NOT NULL,
    width_mm REAL, height_mm REAL,
    source TEXT NOT NULL DEFAULT 'curated', status TEXT NOT NULL DEFAULT 'approved', is_kit_item INTEGER NOT NULL DEFAULT 0
  );
  INSERT INTO devices (id, name, manufacturer, u_height, depth_mm, weight_kg, wattage, width_mm, height_mm)
  VALUES ('lenovo-thinkcentre-m920q', 'Lenovo ThinkCentre M920q Tiny', 'Lenovo', 1, 182.9, 1.32, 35, 179, 37),
         ('tp-link-tl-sg1005p', 'TP-Link TL-SG1005P', 'TP-Link', 1, 98, 0, 4.29, 99.8, 25),
         ('someones-own-device', 'Hand-added box', 'Acme Rack Co', 1, 80, 0.3, 5, 120, 30);
`);
old.close();
process.env.RACKPLANNER_DB_PATH = TEST_DB_PATH;

const { db, migrate } = await import("./index.js");
const { seed } = await import("./seed.js");
const { getDevice } = await import("./devices.js");

describe("upgrading an older devices table to the catalog hierarchy", () => {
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

  it("replaces the free-text column with a manufacturer reference and lets weight be null", () => {
    const cols = db.prepare(`PRAGMA table_info(devices)`).all() as { name: string; notnull: number }[];
    expect(cols.some((c) => c.name === "manufacturer")).toBe(false);
    expect(cols.find((c) => c.name === "manufacturer_id")).toBeDefined();
    expect(cols.find((c) => c.name === "weight_kg")!.notnull).toBe(0);
  });

  it("adds the category column: seeded devices get theirs, a hand-added one starts as miscellaneous", () => {
    const cols = db.prepare(`PRAGMA table_info(devices)`).all() as { name: string }[];
    expect(cols.some((c) => c.name === "category")).toBe(true);
    expect(getDevice("lenovo-thinkcentre-m920q")!.category).toBe("pc");
    expect(getDevice("tp-link-tl-sg1005p")!.category).toBe("switch");
    expect(getDevice("ubiquiti-ucg-ultra")!.category).toBe("router");
    expect(getDevice("someones-own-device")!.category).toBe("misc");
    expect(() => db.prepare(`UPDATE devices SET category = 'toaster' WHERE id = 'someones-own-device'`).run()).toThrow(/CHECK/);
  });

  it("adds the board columns: older rows aren't boards, and a seeded board gets its mount", () => {
    const cols = (db.prepare(`PRAGMA table_info(devices)`).all() as { name: string }[]).map((c) => c.name);
    for (const col of ["board_layout_id", "cable_side", "parts_above_mm", "parts_below_mm", "ports_from_mm", "ports_to_mm", "ports_bottom_mm", "ports_top_mm"]) expect(cols).toContain(col);
    expect(getDevice("someones-own-device")!.board).toBeNull();
    expect(getDevice("lenovo-thinkcentre-m920q")!.board).toBeNull();
    expect(getDevice("raspberry-pi-4-model-b")!.board).toEqual({
      layoutId: "raspberry-pi-model-b",
      cableSide: "left",
      partsAboveMm: 16.2,
      partsBelowMm: 1.8,
      ports: { fromMm: -26.45, toMm: 25.7, bottomMm: 1.45, topMm: 17.8 },
    });
    expect(() => db.prepare(`UPDATE devices SET cable_side = 'up' WHERE id = 'raspberry-pi-4-model-b'`).run()).toThrow(/CHECK/);
  });

  it("keeps every device id, including ones the seed doesn't know about, with their manufacturer", () => {
    const own = getDevice("someones-own-device")!;
    expect(own.manufacturer).toBe("Acme Rack Co"); // became a manufacturers row of its own
    expect([own.widthMm, own.depthMm, own.weightKg]).toEqual([120, 80, 0.3]);
    expect(getDevice("lenovo-thinkcentre-m920q")!.manufacturer).toBe("Lenovo");
  });

  it("then brings seeded devices up to date: product line, source, and the 0 placeholder weight made null", () => {
    expect(getDevice("lenovo-thinkcentre-m920q")).toMatchObject({ productLine: "ThinkCentre Tiny", weightKg: 1.32 });
    expect(getDevice("tp-link-tl-sg1005p")!.weightKg).toBeNull();
    expect(getDevice("tp-link-tl-sg1005p")!.sourceUrl).toMatch(/^https:\/\//);
  });

  it("doesn't rebuild again on the next start", () => {
    migrate();
    seed();
    expect(getDevice("someones-own-device")!.manufacturer).toBe("Acme Rack Co");
  });
});
