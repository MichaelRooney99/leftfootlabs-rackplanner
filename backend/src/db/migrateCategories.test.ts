import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import Database from "better-sqlite3";

// A database from before network gear was split into switches and
// routers & firewalls: its category CHECK knows only 'network', and it
// holds a hand-added network device the seed doesn't know about. Built
// with that schema first, then opened through db/index.ts (which reads
// RACKPLANNER_DB_PATH at import, hence the dynamic imports) and migrated.
const TEST_DB_PATH = path.join(os.tmpdir(), `rackplanner-test-categories-${Date.now()}-${process.pid}.db`);
const old = new Database(TEST_DB_PATH);
old.exec(`
  CREATE TABLE manufacturers (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, website TEXT);
  CREATE TABLE devices (
    id TEXT PRIMARY KEY, name TEXT NOT NULL,
    manufacturer_id TEXT REFERENCES manufacturers(id), product_line_id TEXT,
    u_height REAL NOT NULL, depth_mm REAL NOT NULL, weight_kg REAL, wattage REAL NOT NULL,
    width_mm REAL, height_mm REAL, source_url TEXT,
    source TEXT NOT NULL DEFAULT 'curated' CHECK (source IN ('curated', 'community')),
    status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending')),
    is_kit_item INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT 'misc' CHECK (category IN ('pc', 'network', 'sbc', 'misc')),
    board_layout_id TEXT, cable_side TEXT CHECK (cable_side IN ('left', 'right', 'none')),
    parts_above_mm REAL, parts_below_mm REAL,
    ports_from_mm REAL, ports_to_mm REAL, ports_bottom_mm REAL, ports_top_mm REAL
  );
  INSERT INTO devices (id, name, u_height, depth_mm, weight_kg, wattage, width_mm, height_mm, category)
  VALUES ('ubiquiti-ucg-ultra', 'Ubiquiti UniFi Cloud Gateway Ultra (UCG-Ultra)', 1, 127.6, 0.52, 6.2, 141.8, 30, 'network'),
         ('someones-own-switch', 'Hand-added switch', 1, 80, 0.3, 5, 120, 25, 'network'),
         ('someones-own-pc', 'Hand-added PC', 1, 150, 1, 35, 150, 35, 'pc');
`);
old.close();
process.env.RACKPLANNER_DB_PATH = TEST_DB_PATH;

const { db, migrate } = await import("./index.js");
const { seed } = await import("./seed.js");
const { getDevice } = await import("./devices.js");

describe("splitting network devices into switches and routers & firewalls", () => {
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

  it("turns every old network device into a switch, keeping everything else", () => {
    expect(getDevice("someones-own-switch")).toMatchObject({ category: "switch", widthMm: 120, depthMm: 80, wattage: 5 });
    expect(getDevice("someones-own-pc")!.category).toBe("pc");
  });

  it("lets the seed move a gateway to routers & firewalls", () => {
    expect(getDevice("ubiquiti-ucg-ultra")!.category).toBe("router");
  });

  it("accepts the new categories and still refuses anything else", () => {
    expect(() => db.prepare(`UPDATE devices SET category = 'router' WHERE id = 'someones-own-pc'`).run()).not.toThrow();
    expect(() => db.prepare(`UPDATE devices SET category = 'component' WHERE id = 'someones-own-pc'`).run()).not.toThrow();
    expect(() => db.prepare(`UPDATE devices SET category = 'network' WHERE id = 'someones-own-pc'`).run()).toThrow(/CHECK/);
  });

  it("runs once: migrating again changes nothing", () => {
    migrate();
    expect(getDevice("someones-own-switch")!.category).toBe("switch");
  });
});
