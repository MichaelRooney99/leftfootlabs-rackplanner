import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

// SQLite via better-sqlite3 for v0.5 — no accounts yet, single-file DB is
// plenty and keeps the VM footprint small. Decision #6 says "same
// React/TS/Express pattern as capstone," not "same database" — capstone
// has no persistence layer at all (read-only telemetry), so this is new
// ground either way. SQLite now, with a real migration path to Postgres
// at v1 if concurrent account writes ever justify it — normalized schema
// below is written so that move doesn't require a data-model rethink.

const DB_PATH = process.env.RACKPLANNER_DB_PATH ?? path.join(process.cwd(), "data", "rackplanner.db");

// better-sqlite3 does not create the parent directory — real bug, caught
// by actually running this rather than trusting the code on read.
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// A stable id from a manufacturer name: "TP-Link" -> "tp-link".
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function rebuildDevicesWithManufacturers(): void {
  const names = db
    .prepare(`SELECT DISTINCT manufacturer FROM devices WHERE manufacturer IS NOT NULL`)
    .all() as { manufacturer: string }[];
  const insertManufacturer = db.prepare(`INSERT OR IGNORE INTO manufacturers (id, name) VALUES (?, ?)`);

  db.transaction(() => {
    for (const { manufacturer } of names) insertManufacturer.run(slugify(manufacturer), manufacturer);
    db.exec(`
      CREATE TABLE devices_new (
        id               TEXT PRIMARY KEY,
        name             TEXT NOT NULL,
        manufacturer_id  TEXT REFERENCES manufacturers(id),
        product_line_id  TEXT REFERENCES product_lines(id),
        u_height         REAL NOT NULL,
        depth_mm         REAL NOT NULL,
        weight_kg        REAL,
        wattage          REAL NOT NULL,
        width_mm         REAL,
        height_mm        REAL,
        source_url       TEXT,
        source           TEXT NOT NULL DEFAULT 'curated' CHECK (source IN ('curated', 'community')),
        status           TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending')),
        is_kit_item      INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO devices_new
        (id, name, manufacturer_id, u_height, depth_mm, weight_kg, wattage, width_mm, height_mm, source, status, is_kit_item)
      SELECT d.id, d.name, m.id, d.u_height, d.depth_mm, d.weight_kg, d.wattage, d.width_mm, d.height_mm, d.source, d.status, d.is_kit_item
      FROM devices d LEFT JOIN manufacturers m ON m.name = d.manufacturer;
      DROP TABLE devices;
      ALTER TABLE devices_new RENAME TO devices;
    `);
  })();
}

// The category list has grown twice: network gear split into switches and
// routers & firewalls (2026-12-23), and components were added (2026-12-27).
// The column's CHECK can't be changed in place, so the table is rebuilt with
// the current list, every column carried across. Old network rows become
// switches; the seed then moves the gateways and firewalls to routers on its
// next upsert. Ids don't change, so saved layouts and Catalog picks still
// match. Runs once — the rebuilt table's CHECK names 'component'.
function rebuildDevicesForCategories(): void {
  const columns = `id, name, manufacturer_id, product_line_id, u_height, depth_mm, weight_kg, wattage, width_mm, height_mm, source_url, source, status, is_kit_item,
    category, board_layout_id, cable_side, parts_above_mm, parts_below_mm, ports_from_mm, ports_to_mm, ports_bottom_mm, ports_top_mm`;
  db.transaction(() => {
    db.exec(`
      CREATE TABLE devices_new (
        id               TEXT PRIMARY KEY,
        name             TEXT NOT NULL,
        manufacturer_id  TEXT REFERENCES manufacturers(id),
        product_line_id  TEXT REFERENCES product_lines(id),
        u_height         REAL NOT NULL,
        depth_mm         REAL NOT NULL,
        weight_kg        REAL,
        wattage          REAL NOT NULL,
        width_mm         REAL,
        height_mm        REAL,
        source_url       TEXT,
        source           TEXT NOT NULL DEFAULT 'curated' CHECK (source IN ('curated', 'community')),
        status           TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending')),
        is_kit_item      INTEGER NOT NULL DEFAULT 0,
        category         TEXT NOT NULL DEFAULT 'misc' CHECK (category IN ('pc', 'switch', 'router', 'sbc', 'component', 'misc')),
        board_layout_id  TEXT,
        cable_side       TEXT CHECK (cable_side IN ('left', 'right', 'none')),
        parts_above_mm   REAL,
        parts_below_mm   REAL,
        ports_from_mm    REAL,
        ports_to_mm      REAL,
        ports_bottom_mm  REAL,
        ports_top_mm     REAL
      );
      INSERT INTO devices_new (${columns})
      SELECT ${columns.replace("category,", "CASE category WHEN 'network' THEN 'switch' ELSE category END,")} FROM devices;
      DROP TABLE devices;
      ALTER TABLE devices_new RENAME TO devices;
    `);
  })();
}

export function migrate(): void {
  db.exec(`
    -- The device catalog's hierarchy: manufacturer -> product line ->
    -- device. Names are exact and unique (one spelling of "NETGEAR"), so
    -- search and grouping never split one maker into two. Some makers go
    -- straight to products, so a device's line is optional.
    CREATE TABLE IF NOT EXISTS manufacturers (
      id        TEXT PRIMARY KEY,   -- slug, e.g. 'netgear'
      name      TEXT NOT NULL UNIQUE,
      website   TEXT
    );

    CREATE TABLE IF NOT EXISTS product_lines (
      id               TEXT PRIMARY KEY,   -- slug, e.g. 'lenovo-thinkcentre-tiny'
      manufacturer_id  TEXT NOT NULL REFERENCES manufacturers(id),
      name             TEXT NOT NULL,
      UNIQUE (manufacturer_id, name)
    );

    CREATE TABLE IF NOT EXISTS devices (
      id               TEXT PRIMARY KEY,
      name             TEXT NOT NULL,
      manufacturer_id  TEXT REFERENCES manufacturers(id),
      product_line_id  TEXT REFERENCES product_lines(id),  -- nullable: some makers go straight to products
      u_height         REAL NOT NULL,
      depth_mm         REAL NOT NULL,
      weight_kg        REAL,          -- nullable: some makers don't publish a weight (TP-Link's switches); unpublished, not 0
      wattage          REAL NOT NULL,
      width_mm         REAL,          -- nullable: front-face width; flagged unmeasured, not guessed
      height_mm        REAL,          -- nullable: front-face height as it sits (feet included); sets the faceplate cutout
      source_url       TEXT,          -- the spec sheet every number came from (only the kit item has none)
      source           TEXT NOT NULL DEFAULT 'curated' CHECK (source IN ('curated', 'community')),
      status           TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending')),
      is_kit_item      INTEGER NOT NULL DEFAULT 0,
      category         TEXT NOT NULL DEFAULT 'misc' CHECK (category IN ('pc', 'switch', 'router', 'sbc', 'component', 'misc')),  -- what the Catalog groups by first
      -- Bare boards only (all four null otherwise): the carrier-plate
      -- layout the board screws to, the side its side-facing ports are on,
      -- and how far its parts reach above its top and below its underside.
      board_layout_id  TEXT,
      cable_side       TEXT CHECK (cable_side IN ('left', 'right', 'none')),
      parts_above_mm   REAL,
      parts_below_mm   REAL,
      -- A board's port cluster on its front edge, for its faceplate
      -- opening: from/to across the face, measured from the board's
      -- centre (right of centre positive, seen from the front), and
      -- bottom/top measured up from the board's underside. Null when
      -- unmeasured: no opening rather than a guessed one.
      ports_from_mm    REAL,
      ports_to_mm      REAL,
      ports_bottom_mm  REAL,
      ports_top_mm     REAL
    );

    -- Replaces kit_compatibility (dropped below): capacity now lives
    -- directly on the shelf itself instead of a per-device-per-kit pairing.
    -- width_mm is the number checked against rack_profiles — for a
    -- one-piece shelf that's the whole part; for a two-piece design
    -- (separate tray + faceplate) it's specifically the faceplate's
    -- width, since the faceplate is what actually clips into the rails.
    -- usable_width_mm is a real, separate number from width_mm: the real
    -- space available for placing devices across the shelf's face,
    -- bounded by the shelf's own "ears" (where it connects to the post) —
    -- always less than width_mm, never a fixed fraction of it, since that
    -- relationship depends on each shelf's actual frame design.
    CREATE TABLE IF NOT EXISTS shelves (
      id                TEXT PRIMARY KEY,
      name              TEXT NOT NULL,
      manufacturer      TEXT,
      width_mm          REAL NOT NULL,
      u_height          REAL NOT NULL,
      max_depth_mm      REAL NOT NULL,
      max_weight_kg     REAL,          -- nullable: unmeasured for several real seed rows, flagged not guessed
      usable_width_mm   REAL,          -- nullable: unmeasured for every real seeded shelf so far
      is_standard       INTEGER NOT NULL DEFAULT 0,  -- real flag, not a shelf id hardcoded in the frontend — the shelves the Build page offers until someone picks their own in the Catalog
      is_retired        INTEGER NOT NULL DEFAULT 0,  -- hidden from the Catalog and Build page, but kept so layouts that use it still load
      source            TEXT NOT NULL DEFAULT 'curated' CHECK (source IN ('curated', 'community')),
      status            TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending'))
    );

    -- Single-row table: the universal 10-inch rack standard. A table
    -- rather than a hardcoded constant, since a second rack-width class
    -- (e.g. 19-inch) is a real possibility down the line and would be a
    -- second row here, not a second copy of constants scattered through
    -- the codebase — even though only the 10-inch profile exists today.
    -- min_spacing_mm lives here rather than on shelves individually
    -- because it's the same kind of thing width_mm/tolerance_mm are: a
    -- universal constant, not a per-shelf attribute. faceplate_height_mm
    -- and faceplate_thickness_mm are the same kind of universal
    -- constant, by deliberate choice, not because a real per-shelf
    -- value couldn't exist — a faceplate's height/thickness are real
    -- manufacturing choices for the printed part itself, not something
    -- a third-party shelf's own reference design should dictate.
    -- Values: 41.7mm height, 5mm thickness — set by the slots of the
    -- leftfootLabs tray the faceplate drops into (frontend/src/lib/
    -- trayFit.ts holds the full fit, tabs included). Originally 44.4 /
    -- 2.4, from before the faceplate had a tray to fit.
    CREATE TABLE IF NOT EXISTS rack_profiles (
      id                      INTEGER PRIMARY KEY CHECK (id = 1),
      width_mm                REAL NOT NULL,
      tolerance_mm            REAL NOT NULL,
      u_height_mm             REAL NOT NULL,
      min_spacing_mm          REAL NOT NULL DEFAULT 4,
      edge_margin_mm          REAL NOT NULL DEFAULT 2.5,
      device_keystone_gap_mm  REAL NOT NULL DEFAULT 3,
      keystone_gap_mm         REAL NOT NULL DEFAULT 2,
      keystone_edge_margin_mm REAL NOT NULL DEFAULT 1.3,
      faceplate_height_mm     REAL NOT NULL DEFAULT 41.7,
      faceplate_thickness_mm  REAL NOT NULL DEFAULT 5
    );

    -- Deliberately not a devices row with nulled-out fields that don't
    -- apply — a keystone has no depth, weight, or wattage in any way
    -- comparable to a mini PC or switch. The only thing it shares with a
    -- device for placement purposes is real width and a need for spacing
    -- from whatever's next to it. width_mm/height_mm are NOT NULL, not
    -- nullable like devices.width_mm/shelves.usable_width_mm — every
    -- keystone jack shares the same standardized face regardless of
    -- connector type, so there's no unmeasured state here. They hold the
    -- keystone's footprint on the faceplate: the cage cavity the jack
    -- needs, not the bare 14.5 × 16 jack (see seed.ts).
    CREATE TABLE IF NOT EXISTS keystones (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      width_mm    REAL NOT NULL,
      height_mm   REAL NOT NULL,
      stack_count INTEGER NOT NULL DEFAULT 1  -- openings stacked in one column (2 = a stacked pair)
    );

    CREATE TABLE IF NOT EXISTS layouts (
      id               TEXT PRIMARY KEY,
      name             TEXT NOT NULL,
      rack_size_u      INTEGER NOT NULL,
      placed_shelves   TEXT NOT NULL,  -- JSON array of PlacedShelf, each
                                        -- with its own nested devices; not
                                        -- worth a join table at this scale
                                        -- (single owner per layout, no
                                        -- cross-querying into individual
                                        -- placements needed)
      created_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Real drop, not just "stop creating it" — an existing local dev DB
    -- (data/rackplanner.db) may already have this table from an earlier
    -- schema version, and IF NOT EXISTS above would silently leave it
    -- sitting there unused.
    DROP TABLE IF EXISTS kit_compatibility;
  `);

  // layouts.placed_devices -> placed_shelves: an existing local dev DB may
  // already have this table from before shelves existed, and CREATE TABLE
  // IF NOT EXISTS above won't touch an existing table's columns. No real
  // layout data exists yet to worry about losing, but a real rename is
  // still the correct move over a silent mismatch between the column name
  // and what it actually stores now.
  const layoutsColumns = db.prepare(`PRAGMA table_info(layouts)`).all() as { name: string }[];
  const hasOldColumnName = layoutsColumns.some((c) => c.name === "placed_devices");
  if (hasOldColumnName) {
    db.exec(`ALTER TABLE layouts RENAME COLUMN placed_devices TO placed_shelves`);
  }

  // Same real-migration treatment as the rename above: CREATE TABLE IF
  // NOT EXISTS won't add a column to a table that already exists from an
  // earlier schema version, so an existing dev DB needs each new column
  // checked for and added explicitly, not just declared in the CREATE
  // TABLE statement above (which only ever fires for a genuinely fresh
  // database).
  const devicesColumns = db.prepare(`PRAGMA table_info(devices)`).all() as { name: string }[];
  if (!devicesColumns.some((c) => c.name === "width_mm")) {
    db.exec(`ALTER TABLE devices ADD COLUMN width_mm REAL`);
  }
  if (!devicesColumns.some((c) => c.name === "height_mm")) {
    db.exec(`ALTER TABLE devices ADD COLUMN height_mm REAL`);
  }

  // The catalog hierarchy (2026-12-14): an older devices table has a
  // free-text manufacturer column and a weight that can't be null. SQLite
  // can't drop NOT NULL or swap a column for a foreign key in place, so
  // the table is rebuilt: each distinct manufacturer name becomes a
  // manufacturers row first, then every device is copied across pointing
  // at it. Ids don't change, so saved layouts and Catalog picks still
  // match. Runs once — the rebuilt table has no manufacturer column.
  if (devicesColumns.some((c) => c.name === "manufacturer")) {
    rebuildDevicesWithManufacturers();
  }

  // Device categories (2026-12-16): PCs, network devices, SBCs and
  // miscellaneous. Added after any rebuild above, which copies only the
  // older columns. Existing rows start as 'misc'; the seed sets each
  // curated device's real category on its next upsert.
  const devicesColumnsNow = db.prepare(`PRAGMA table_info(devices)`).all() as { name: string }[];
  if (!devicesColumnsNow.some((c) => c.name === "category")) {
    db.exec(`ALTER TABLE devices ADD COLUMN category TEXT NOT NULL DEFAULT 'misc' CHECK (category IN ('pc', 'network', 'sbc', 'misc'))`);
  }

  // Bare boards on carrier plates (2026-12-17). Older rows are all
  // devices that sit on the tray itself, so the new columns stay null.
  if (!devicesColumnsNow.some((c) => c.name === "board_layout_id")) {
    db.exec(`
      ALTER TABLE devices ADD COLUMN board_layout_id TEXT;
      ALTER TABLE devices ADD COLUMN cable_side TEXT CHECK (cable_side IN ('left', 'right', 'none'));
      ALTER TABLE devices ADD COLUMN parts_above_mm REAL;
      ALTER TABLE devices ADD COLUMN parts_below_mm REAL;
    `);
  }
  // Their port clusters (2026-12-17 evening), for the faceplate opening.
  const devicesColumnsLater = db.prepare(`PRAGMA table_info(devices)`).all() as { name: string }[];
  if (!devicesColumnsLater.some((c) => c.name === "ports_from_mm")) {
    db.exec(`
      ALTER TABLE devices ADD COLUMN ports_from_mm REAL;
      ALTER TABLE devices ADD COLUMN ports_to_mm REAL;
      ALTER TABLE devices ADD COLUMN ports_bottom_mm REAL;
      ALTER TABLE devices ADD COLUMN ports_top_mm REAL;
    `);
  }

  // New categories, after every column above exists.
  const devicesSql = (db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'devices'`).get() as { sql: string }).sql;
  if (!devicesSql.includes("'component'")) {
    rebuildDevicesForCategories();
  }

  const shelvesColumns = db.prepare(`PRAGMA table_info(shelves)`).all() as { name: string }[];
  if (!shelvesColumns.some((c) => c.name === "usable_width_mm")) {
    db.exec(`ALTER TABLE shelves ADD COLUMN usable_width_mm REAL`);
  }
  if (!shelvesColumns.some((c) => c.name === "is_standard")) {
    db.exec(`ALTER TABLE shelves ADD COLUMN is_standard INTEGER NOT NULL DEFAULT 0`);
  }
  if (!shelvesColumns.some((c) => c.name === "is_retired")) {
    db.exec(`ALTER TABLE shelves ADD COLUMN is_retired INTEGER NOT NULL DEFAULT 0`);
  }

  // rack_profiles is a single real row, not a fresh-per-database concept
  // — an existing row from before min_spacing_mm existed needs the
  // column added AND that existing row backfilled with the real value,
  // since ALTER TABLE ADD COLUMN leaves existing rows NULL and this
  // table's seed step uses INSERT OR IGNORE (a no-op against a row that
  // already exists).
  const rackProfilesColumns = db.prepare(`PRAGMA table_info(rack_profiles)`).all() as { name: string }[];
  if (!rackProfilesColumns.some((c) => c.name === "min_spacing_mm")) {
    db.exec(`ALTER TABLE rack_profiles ADD COLUMN min_spacing_mm REAL NOT NULL DEFAULT 8`);
  }
  if (!rackProfilesColumns.some((c) => c.name === "faceplate_height_mm")) {
    db.exec(`ALTER TABLE rack_profiles ADD COLUMN faceplate_height_mm REAL NOT NULL DEFAULT 41.7`);
  }
  if (!rackProfilesColumns.some((c) => c.name === "edge_margin_mm")) {
    db.exec(`ALTER TABLE rack_profiles ADD COLUMN edge_margin_mm REAL NOT NULL DEFAULT 2.5`);
  }
  if (!rackProfilesColumns.some((c) => c.name === "faceplate_thickness_mm")) {
    db.exec(`ALTER TABLE rack_profiles ADD COLUMN faceplate_thickness_mm REAL NOT NULL DEFAULT 5`);
  }
  if (!rackProfilesColumns.some((c) => c.name === "device_keystone_gap_mm")) {
    db.exec(`ALTER TABLE rack_profiles ADD COLUMN device_keystone_gap_mm REAL NOT NULL DEFAULT 3`);
  }
  if (!rackProfilesColumns.some((c) => c.name === "keystone_gap_mm")) {
    db.exec(`ALTER TABLE rack_profiles ADD COLUMN keystone_gap_mm REAL NOT NULL DEFAULT 2`);
  }
  if (!rackProfilesColumns.some((c) => c.name === "keystone_edge_margin_mm")) {
    db.exec(`ALTER TABLE rack_profiles ADD COLUMN keystone_edge_margin_mm REAL NOT NULL DEFAULT 1.3`);
  }
  db.prepare(`UPDATE rack_profiles SET min_spacing_mm = 8 WHERE id = 1 AND min_spacing_mm IS NULL`).run();

  // keystones shipped without height_mm initially — an existing dev DB
  // may already have the table from before this column existed. SQLite
  // requires a DEFAULT for a NOT NULL column added via ALTER TABLE, so
  // the real value (16.0mm, the actual keystone standard) is used as
  // that default directly, rather than a placeholder that would need
  // backfilling separately.
  const keystonesColumns = db.prepare(`PRAGMA table_info(keystones)`).all() as { name: string }[];
  if (!keystonesColumns.some((c) => c.name === "height_mm")) {
    db.exec(`ALTER TABLE keystones ADD COLUMN height_mm REAL NOT NULL DEFAULT 16.0`);
  }
  if (!keystonesColumns.some((c) => c.name === "stack_count")) {
    db.exec(`ALTER TABLE keystones ADD COLUMN stack_count INTEGER NOT NULL DEFAULT 1`);
  }
}
