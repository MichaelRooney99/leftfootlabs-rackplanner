import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const TEST_DB_PATH = path.join(os.tmpdir(), `rackplanner-test-validate-${Date.now()}-${process.pid}.db`);
process.env.RACKPLANNER_DB_PATH = TEST_DB_PATH;

const { db, migrate } = await import("./index.js");
const { seed } = await import("./seed.js");
const { validateLayout } = await import("./validate.js");

// Every real seeded shelf is 1U (see seed.ts) — picking two of them keeps
// most fixtures simple without needing bespoke test-only shelf rows.
const SHELF_A = "community-10in-rack-shelf";
const SHELF_B = "community-10-inch-rack-shelf";
// Real seeded shelf that happens to sit exactly at the tolerance boundary
// (252mm vs. a 254mm ±2mm standard — delta is exactly 2mm) — genuinely
// useful for the inclusive-boundary test without inventing a fixture.
const SHELF_AT_BOUNDARY = "community-10in-rack-shelf-tesy-hony";
// No real seeded shelf is actually out of tolerance — this one is a
// deliberate test-only fixture, not a real product.
const BAD_WIDTH_SHELF = "test-bad-width-shelf";
// Width-compliant (254mm) on purpose, so capacity tests below don't also
// trip the width check and confound what's actually being tested.
const CAPACITY_SHELF = "test-capacity-shelf"; // maxDepthMm: 100, maxWeightKg: 5
const SHALLOW_LIGHT_DEVICE = "test-shallow-light-device"; // depthMm: 50, weightKg: 2
const DEEP_DEVICE = "test-deep-device"; // depthMm: 150, weightKg: 2 — exceeds CAPACITY_SHELF's depth alone
const UNWEIGHED_DEVICE = "test-unweighed-device"; // depthMm: 50, weightKg: null — maker publishes no weight
const MEDIUM_WEIGHT_DEVICE = "test-medium-weight-device"; // depthMm: 50, weightKg: 3 — fine alone, two of these exceed weight together
// Real fixture devices with a known width — every real seeded device
// has widthMm: null today, so width-fit tests need their own fixtures
// with a real, deliberately-chosen width, same treatment test-only
// shelves already got above.
const WIDE_DEVICE = "test-wide-device"; // widthMm: 20
const NARROW_DEVICE = "test-narrow-device"; // widthMm: 10
const NO_WIDTH_DEVICE = "test-no-width-device"; // widthMm: null, deliberately
// Real seeded shelf with a real, non-null usableWidthMm (214mm) — the
// one exception among the seven real shelves — used for the checks that
// specifically need a known usable width (right-ear clearance,
// exceeds_shelf_face_width).
const MEASURED_WIDTH_SHELF = "community-universal-tray-13cm";
// Real seeded keystones. Their widths are cage footprints: the single is
// 15.0mm wide (upright), the stacked pair 22.2mm (two jacks sideways).
const REAL_KEYSTONE = "keystone-standard";
const STACKED_PAIR = "keystone-stacked-pair";
const LEFTFOOTLABS_TRAY = "leftfootlabs-tray-10in-1u-200mm"; // 208mm usable face
const M920Q = "lenovo-thinkcentre-m920q"; // 179mm wide

describe("validateLayout — collision, height, and rack-width checks against shelves", () => {
  beforeAll(() => {
    migrate();
    seed();
    db.prepare(
      `INSERT INTO shelves (id, name, manufacturer, width_mm, u_height, max_depth_mm, max_weight_kg, source, status)
       VALUES (@id, 'Test Bad Width Shelf', NULL, 300, 1, 200, NULL, 'curated', 'approved')`
    ).run({ id: BAD_WIDTH_SHELF });
    db.prepare(
      `INSERT INTO shelves (id, name, manufacturer, width_mm, u_height, max_depth_mm, max_weight_kg, source, status)
       VALUES (@id, 'Test Capacity Shelf', NULL, 254, 1, 100, 5, 'curated', 'approved')`
    ).run({ id: CAPACITY_SHELF });
    const insertDevice = db.prepare(
      `INSERT INTO devices (id, name, u_height, depth_mm, weight_kg, wattage, source, status, is_kit_item)
       VALUES (@id, @name, 1, @depthMm, @weightKg, 0, 'curated', 'approved', 0)`
    );
    insertDevice.run({ id: SHALLOW_LIGHT_DEVICE, name: "Shallow Light Device", depthMm: 50, weightKg: 2 });
    insertDevice.run({ id: DEEP_DEVICE, name: "Deep Device", depthMm: 150, weightKg: 2 });
    insertDevice.run({ id: MEDIUM_WEIGHT_DEVICE, name: "Medium Weight Device", depthMm: 50, weightKg: 3 });
    insertDevice.run({ id: UNWEIGHED_DEVICE, name: "Unweighed Device", depthMm: 50, weightKg: null });

    const insertDeviceWithWidth = db.prepare(
      `INSERT INTO devices (id, name, u_height, depth_mm, weight_kg, wattage, width_mm, source, status, is_kit_item)
       VALUES (@id, @name, 1, 50, 1, 0, @widthMm, 'curated', 'approved', 0)`
    );
    insertDeviceWithWidth.run({ id: WIDE_DEVICE, name: "Wide Device", widthMm: 20 });
    insertDeviceWithWidth.run({ id: NARROW_DEVICE, name: "Narrow Device", widthMm: 10 });
    insertDeviceWithWidth.run({ id: NO_WIDTH_DEVICE, name: "No Width Device", widthMm: null });
  });

  afterAll(() => {
    db.close();
    fs.rmSync(TEST_DB_PATH, { force: true });
    fs.rmSync(`${TEST_DB_PATH}-wal`, { force: true });
    fs.rmSync(`${TEST_DB_PATH}-shm`, { force: true });
  });

  it("a single shelf within the rack passes with no errors", () => {
    const result = validateLayout(5, [{ shelfId: SHELF_A, startU: 1, placedDevices: [] }]);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("two non-overlapping 1U shelves both pass", () => {
    const result = validateLayout(5, [
      { shelfId: SHELF_A, startU: 1, placedDevices: [] },
      { shelfId: SHELF_B, startU: 2, placedDevices: [] },
    ]);
    expect(result.valid).toBe(true);
  });

  it("two shelves claiming the same U position collide", () => {
    const result = validateLayout(5, [
      { shelfId: SHELF_A, startU: 1, placedDevices: [] },
      { shelfId: SHELF_B, startU: 1, placedDevices: [] },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.kind === "collision")).toBe(true);
  });

  it("a shelf placed past the top of the rack fails with exceeds_rack_height", () => {
    const result = validateLayout(2, [{ shelfId: SHELF_A, startU: 3, placedDevices: [] }]);
    expect(result.valid).toBe(false);
    expect(result.errors[0].kind).toBe("exceeds_rack_height");
  });

  it("an unknown shelf id is a hard collision-kind error, not a silent skip", () => {
    const result = validateLayout(5, [{ shelfId: "does-not-exist", startU: 1, placedDevices: [] }]);
    expect(result.valid).toBe(false);
    expect(result.errors[0].kind).toBe("collision");
    expect(result.errors[0].message).toContain("does-not-exist");
  });

  it("an empty layout is trivially valid", () => {
    const result = validateLayout(5, []);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("a shelf within the rack-width tolerance passes", () => {
    const result = validateLayout(5, [{ shelfId: SHELF_A, startU: 1, placedDevices: [] }]);
    expect(result.valid).toBe(true);
  });

  it("a shelf right at the tolerance boundary passes — inclusive, not strict", () => {
    const result = validateLayout(5, [{ shelfId: SHELF_AT_BOUNDARY, startU: 1, placedDevices: [] }]);
    expect(result.valid).toBe(true);
    expect(result.errors.some((e) => e.kind === "exceeds_rack_width")).toBe(false);
  });

  it("a shelf clearly outside the rack-width tolerance fails with exceeds_rack_width", () => {
    const result = validateLayout(5, [{ shelfId: BAD_WIDTH_SHELF, startU: 1, placedDevices: [] }]);
    expect(result.valid).toBe(false);
    expect(result.errors[0].kind).toBe("exceeds_rack_width");
    expect(result.errors[0].deviceId).toBe(BAD_WIDTH_SHELF);
  });

  it("a multi-shelf layout with only one shelf out of spec flags that shelf specifically, not the whole layout", () => {
    const result = validateLayout(5, [
      { shelfId: SHELF_A, startU: 1, placedDevices: [] },
      { shelfId: BAD_WIDTH_SHELF, startU: 2, placedDevices: [] },
    ]);
    expect(result.valid).toBe(false);
    const widthErrors = result.errors.filter((e) => e.kind === "exceeds_rack_width");
    expect(widthErrors).toHaveLength(1);
    expect(widthErrors[0].deviceId).toBe(BAD_WIDTH_SHELF);
  });

  it("a device that individually exceeds a shelf's depth fails with depth_exceeds_shelf", () => {
    const result = validateLayout(5, [
      { shelfId: CAPACITY_SHELF, startU: 1, placedDevices: [{ deviceId: DEEP_DEVICE }] },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.kind === "depth_exceeds_shelf" && e.deviceId === DEEP_DEVICE)).toBe(true);
  });

  it("a device that fits a shelf's depth passes", () => {
    const result = validateLayout(5, [
      { shelfId: CAPACITY_SHELF, startU: 1, placedDevices: [{ deviceId: SHALLOW_LIGHT_DEVICE }] },
    ]);
    expect(result.valid).toBe(true);
  });

  it("two devices individually within weight limits fail once their combined total exceeds the shelf's capacity — a real running total, not per-device", () => {
    // Two of MEDIUM_WEIGHT_DEVICE at 3kg each = 6kg combined, over
    // CAPACITY_SHELF's 5kg limit — neither one alone (3kg) would fail.
    const result = validateLayout(5, [
      {
        shelfId: CAPACITY_SHELF,
        startU: 1,
        placedDevices: [{ deviceId: MEDIUM_WEIGHT_DEVICE }, { deviceId: MEDIUM_WEIGHT_DEVICE }],
      },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.kind === "weight_exceeds_shelf")).toBe(true);
    // The first placement alone (3kg) is under the 5kg limit and must not
    // be flagged — only the second placement, which pushes the running
    // total to 6kg, should fail.
    const weightErrors = result.errors.filter((e) => e.kind === "weight_exceeds_shelf");
    expect(weightErrors).toHaveLength(1);
  });

  it("a device with no published weight is left out of the shelf's total rather than counted as 0, and the message says so", () => {
    // 3 + (unpublished) + 3: the total is 6kg from the two weighed devices,
    // over the 5kg limit — and the error names the device it couldn't count.
    const result = validateLayout(5, [
      {
        shelfId: CAPACITY_SHELF,
        startU: 1,
        placedDevices: [{ deviceId: MEDIUM_WEIGHT_DEVICE }, { deviceId: UNWEIGHED_DEVICE }, { deviceId: MEDIUM_WEIGHT_DEVICE }],
      },
    ]);
    const weightErrors = result.errors.filter((e) => e.kind === "weight_exceeds_shelf");
    expect(weightErrors).toHaveLength(1);
    expect(weightErrors[0].message).toContain("6kg");
    expect(weightErrors[0].message).toContain("not counting 1 device with no published weight");
  });

  it("a device with no published weight never fails a weight check on its own", () => {
    const result = validateLayout(5, [
      { shelfId: CAPACITY_SHELF, startU: 1, placedDevices: [{ deviceId: UNWEIGHED_DEVICE }] },
    ]);
    expect(result.errors.some((e) => e.kind === "weight_exceeds_shelf")).toBe(false);
  });

  it("a shelf with an unmeasured (null) weight capacity skips the weight check entirely, even for a heavy device", () => {
    // SHELF_A is a real seeded shelf with maxWeightKg: null. DEEP_DEVICE
    // is also too deep for CAPACITY_SHELF, but SHELF_A's own maxDepthMm
    // (180.119mm) comfortably fits it — isolating this test to weight
    // behavior only, not an incidental depth failure.
    const result = validateLayout(5, [
      { shelfId: SHELF_A, startU: 1, placedDevices: [{ deviceId: DEEP_DEVICE }] },
    ]);
    expect(result.valid).toBe(true);
  });

  it("an item too close to the face's left edge fails with insufficient_ear_clearance, checked from position alone", () => {
    const result = validateLayout(5, [
      { shelfId: SHELF_A, startU: 1, placedDevices: [{ deviceId: WIDE_DEVICE, xPositionMm: 2 }] }, // under the 2.5mm edge margin
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.kind === "insufficient_ear_clearance" && e.deviceId === WIDE_DEVICE)).toBe(true);
  });

  it("an item exactly at the 2.5mm edge margin passes — inclusive, not strict", () => {
    const result = validateLayout(5, [
      { shelfId: SHELF_A, startU: 1, placedDevices: [{ deviceId: WIDE_DEVICE, xPositionMm: 2.5 }] },
    ]);
    expect(result.errors.some((e) => e.kind === "insufficient_ear_clearance")).toBe(false);
  });

  it("left-ear clearance is still checked even when the item's own width is unmeasured — position alone is enough", () => {
    const result = validateLayout(5, [
      { shelfId: SHELF_A, startU: 1, placedDevices: [{ deviceId: NO_WIDTH_DEVICE, xPositionMm: 1 }] },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors[0].kind).toBe("insufficient_ear_clearance");
  });

  it("right-ear clearance and exceeds_shelf_face_width are both genuinely unchecked when usableWidthMm is unmeasured", () => {
    // SHELF_A has usableWidthMm: null (true for six of the seven real
    // seeded shelves) — placing a device far out shouldn't fail a check
    // that has no real boundary to check against.
    const result = validateLayout(5, [
      { shelfId: SHELF_A, startU: 1, placedDevices: [{ deviceId: WIDE_DEVICE, xPositionMm: 1000 }] },
    ]);
    expect(result.errors.some((e) => e.kind === "exceeds_shelf_face_width")).toBe(false);
    expect(result.errors.some((e) => e.kind === "insufficient_ear_clearance" && e.deviceId === WIDE_DEVICE)).toBe(false);
  });

  it("an item that overflows a real measured usable width fails with exceeds_shelf_face_width", () => {
    // MEASURED_WIDTH_SHELF has a real usableWidthMm of 200. Placed at
    // 200 with a 20mm width, it ends at 220 — past the real boundary.
    const result = validateLayout(5, [
      { shelfId: MEASURED_WIDTH_SHELF, startU: 1, placedDevices: [{ deviceId: WIDE_DEVICE, xPositionMm: 200 }] },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.kind === "exceeds_shelf_face_width" && e.deviceId === WIDE_DEVICE)).toBe(true);
  });

  it("an item that fits within the real usable width but violates the right-ear buffer fails with insufficient_ear_clearance", () => {
    // 200 usable width, item ends at 199 (within bounds) but only 1mm
    // from the real 200mm edge — inside the 2.5mm edge margin, a different
    // real problem than not fitting at all.
    const result = validateLayout(5, [
      { shelfId: MEASURED_WIDTH_SHELF, startU: 1, placedDevices: [{ deviceId: NARROW_DEVICE, xPositionMm: 189 }] },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.kind === "insufficient_ear_clearance" && e.deviceId === NARROW_DEVICE)).toBe(true);
    expect(result.errors.some((e) => e.kind === "exceeds_shelf_face_width")).toBe(false);
  });

  it("two devices closer together than 4mm fail with insufficient_spacing, flagging the second item specifically", () => {
    const result = validateLayout(5, [
      {
        shelfId: SHELF_A,
        startU: 1,
        placedDevices: [
          { deviceId: WIDE_DEVICE, xPositionMm: 20 }, // occupies 20-40
          { deviceId: NARROW_DEVICE, xPositionMm: 43 }, // starts only 3mm after the first ends
        ],
      },
    ]);
    expect(result.valid).toBe(false);
    const spacingErrors = result.errors.filter((e) => e.kind === "insufficient_spacing");
    expect(spacingErrors).toHaveLength(1);
    expect(spacingErrors[0].deviceId).toBe(NARROW_DEVICE);
  });

  it("two devices exactly 4mm apart pass — inclusive, not strict", () => {
    const result = validateLayout(5, [
      {
        shelfId: SHELF_A,
        startU: 1,
        placedDevices: [
          { deviceId: WIDE_DEVICE, xPositionMm: 20 }, // occupies 20-40
          { deviceId: NARROW_DEVICE, xPositionMm: 44 }, // starts exactly 4mm after the first ends
        ],
      },
    ]);
    expect(result.errors.some((e) => e.kind === "insufficient_spacing")).toBe(false);
  });

  it("a real placed keystone gets the same width-fit checks as a device", () => {
    const result = validateLayout(5, [
      {
        shelfId: SHELF_A,
        startU: 1,
        placedDevices: [],
        placedKeystones: [{ keystoneId: REAL_KEYSTONE, xPositionMm: 1 }], // inside the 1.3mm keystone edge margin
      },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.kind === "insufficient_ear_clearance" && e.deviceId === REAL_KEYSTONE)).toBe(true);
  });

  it("a fully compliant multi-item shelf face passes with zero width-fit errors", () => {
    const result = validateLayout(5, [
      {
        shelfId: MEASURED_WIDTH_SHELF,
        startU: 1,
        placedDevices: [
          { deviceId: WIDE_DEVICE, xPositionMm: 2.5 }, // 2.5-22.5, exactly at the device edge margin
          { deviceId: NARROW_DEVICE, xPositionMm: 26.5 }, // 26.5-36.5, exactly 4mm after the previous
        ],
        placedKeystones: [{ keystoneId: REAL_KEYSTONE, xPositionMm: 39.5 }], // 39.5-54.5, exactly 3mm after NARROW_DEVICE
      },
    ]);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  // The gap two neighbours need is the faceplate wall between their
  // openings, so it depends on both: 4mm device–device, 3mm
  // device–keystone, 2mm keystone–keystone; 2.5mm from the edge for a
  // device, 1.3mm for a keystone. Each checked at its boundary and just
  // under it.
  describe("validateLayout — gaps depend on what sits on each side", () => {
    const face = (placedDevices: { deviceId: string; xPositionMm: number }[], placedKeystones: { keystoneId: string; xPositionMm: number }[]) =>
      validateLayout(5, [{ shelfId: MEASURED_WIDTH_SHELF, startU: 1, placedDevices, placedKeystones }]);
    const spacing = (r: ReturnType<typeof validateLayout>) => r.errors.filter((e) => e.kind === "insufficient_spacing");
    const edge = (r: ReturnType<typeof validateLayout>) => r.errors.filter((e) => e.kind === "insufficient_ear_clearance");

    it("keystone–keystone: 2mm passes, 1.5mm fails", () => {
      // single 10-25, next starts 27 (2mm) / 26.5 (1.5mm)
      expect(spacing(face([], [{ keystoneId: REAL_KEYSTONE, xPositionMm: 10 }, { keystoneId: REAL_KEYSTONE, xPositionMm: 27 }]))).toHaveLength(0);
      expect(spacing(face([], [{ keystoneId: REAL_KEYSTONE, xPositionMm: 10 }, { keystoneId: REAL_KEYSTONE, xPositionMm: 26.5 }]))).toHaveLength(1);
    });

    it("device–keystone: 3mm passes, 2.5mm fails — in either order", () => {
      // device 10-30; keystone at 33 / 32.5
      expect(spacing(face([{ deviceId: WIDE_DEVICE, xPositionMm: 10 }], [{ keystoneId: REAL_KEYSTONE, xPositionMm: 33 }]))).toHaveLength(0);
      expect(spacing(face([{ deviceId: WIDE_DEVICE, xPositionMm: 10 }], [{ keystoneId: REAL_KEYSTONE, xPositionMm: 32.5 }]))).toHaveLength(1);
      // keystone 10-25; device at 28 / 27.5
      expect(spacing(face([{ deviceId: WIDE_DEVICE, xPositionMm: 28 }], [{ keystoneId: REAL_KEYSTONE, xPositionMm: 10 }]))).toHaveLength(0);
      expect(spacing(face([{ deviceId: WIDE_DEVICE, xPositionMm: 27.5 }], [{ keystoneId: REAL_KEYSTONE, xPositionMm: 10 }]))).toHaveLength(1);
    });

    it("a keystone may sit 1.3mm from the edge; a device at the same spot is too close", () => {
      expect(edge(face([], [{ keystoneId: REAL_KEYSTONE, xPositionMm: 1.3 }]))).toHaveLength(0);
      expect(edge(face([], [{ keystoneId: REAL_KEYSTONE, xPositionMm: 1.2 }]))).toHaveLength(1);
      expect(edge(face([{ deviceId: WIDE_DEVICE, xPositionMm: 1.3 }], []))).toHaveLength(1);
      // right edge of the 200mm face: keystone ending 1.3mm short is fine
      expect(edge(face([], [{ keystoneId: REAL_KEYSTONE, xPositionMm: 200 - 1.3 - 15 }]))).toHaveLength(0);
    });

    it("the real M920q layout fits on leftfootLabs' 208mm tray with zero slack: pair at 1.3, M920q 3mm after it, ending 2.5mm from the edge", () => {
      const result = validateLayout(5, [
        {
          shelfId: LEFTFOOTLABS_TRAY,
          startU: 1,
          placedDevices: [{ deviceId: M920Q, xPositionMm: 1.3 + 22.2 + 3 }], // 26.5-205.5, exactly 2.5mm from the right edge
          placedKeystones: [{ keystoneId: STACKED_PAIR, xPositionMm: 1.3 }],
        },
      ]);
      expect(result.errors).toEqual([]);
    });
  });

  describe("validateLayout — bare boards on carrier plates", () => {
    const PI5 = "raspberry-pi-5"; // 56mm board + 25mm cable room on its left; 85mm deep
    const TRAY_125 = "leftfootlabs-tray-10in-1u-125mm"; // 117mm floor behind the faceplate
    const showBoards = (on: boolean) => {
      if (on) process.env.RACKPLANNER_SHOW_PENDING_BOARDS = "1";
      else delete process.env.RACKPLANNER_SHOW_PENDING_BOARDS;
    };
    afterAll(() => showBoards(false));
    const kinds = (r: ReturnType<typeof validateLayout>) => r.errors.map((e) => e.kind);

    it("an approved board is in the library on the live site, without the pending flag", () => {
      showBoards(false);
      const result = validateLayout(5, [{ shelfId: LEFTFOOTLABS_TRAY, startU: 1, placedDevices: [{ deviceId: PI5, xPositionMm: 10 }] }]);
      expect(result.errors).toEqual([]);
    });

    it("a board on the shortest leftfootLabs tray passes: 0.5 + 85 + 10 = 95.5mm of its 117", () => {
      showBoards(true);
      const result = validateLayout(5, [{ shelfId: TRAY_125, startU: 1, placedDevices: [{ deviceId: PI5, xPositionMm: 10 }] }]);
      expect(result.errors).toEqual([]);
    });

    it("a panel takes twelve keystones, but no device", () => {
      const panel = "leftfootlabs-panel-10in-1u";
      const keystones = Array.from({ length: 12 }, (_, i) => ({ keystoneId: REAL_KEYSTONE, xPositionMm: 1.3 + 17 * i }));
      expect(validateLayout(5, [{ shelfId: panel, startU: 1, placedDevices: [], placedKeystones: keystones }]).valid).toBe(true);
      const result = validateLayout(5, [{ shelfId: panel, startU: 1, placedDevices: [{ deviceId: M920Q, xPositionMm: 10 }] }]);
      expect(kinds(result)).toEqual(["depth_exceeds_shelf"]);
      expect(result.errors[0].message).toMatch(/needs a tray/);
    });

    it("a drive needs a tray with the grid, deep enough for its plug", () => {
      const on = (shelfId: string, ...ids: string[]) =>
        kinds(validateLayout(5, [{ shelfId, startU: 1, placedDevices: ids.map((deviceId, i) => ({ deviceId, xPositionMm: 2.5 + i * 116 })) }]));
      const tray = (depth: number) => `leftfootlabs-tray-10in-1u-${depth}mm`;
      expect(on(tray(150), "drive-2-5in")).toEqual(["depth_exceeds_shelf"]);
      expect(on(tray(175), "drive-2-5in-x4")).toEqual([]);
      expect(on(tray(175), "drive-3-5in")).toEqual(["depth_exceeds_shelf"]);
      expect(on(tray(200), "drive-3-5in", "drive-2-5in-x4")).toEqual([]);
      expect(on(MEASURED_WIDTH_SHELF, "drive-2-5in")).toContain("needs_mounting_grid");
      expect(on("leftfootlabs-panel-10in-1u", "drive-2-5in")).toEqual(["depth_exceeds_shelf"]);
    });

    it("a panel takes four fans, and a tray's faceplate none", () => {
      const fans = (shelfId: string, n: number) =>
        kinds(validateLayout(5, [{ shelfId, startU: 1, placedDevices: [], placedKeystones: Array.from({ length: n }, (_, i) => ({ keystoneId: "fan-40mm", xPositionMm: 1.3 + 43 * i })) }]));
      expect(fans("leftfootlabs-panel-10in-1u", 4)).toEqual([]);
      expect(fans("leftfootlabs-panel-10in-1u", 5)).not.toEqual([]);
      expect(fans(TRAY_125, 1)).toEqual(["needs_panel"]);
    });

    it("a board on a shelf without the grid fails with needs_mounting_grid", () => {
      showBoards(true);
      const result = validateLayout(5, [{ shelfId: MEASURED_WIDTH_SHELF, startU: 1, placedDevices: [{ deviceId: PI5, xPositionMm: 10 }] }]);
      expect(kinds(result)).toEqual(["needs_mounting_grid"]);
      expect(result.errors[0].message).toMatch(/carrier plate.*leftfootLabs tray's grid/);
    });

    it("counts the cable room as part of the board: a neighbour can't sit in it", () => {
      showBoards(true);
      // Board's footprint 10–91 (25mm of cable room, then the 56mm board).
      const at = (x: number) =>
        validateLayout(5, [
          {
            shelfId: LEFTFOOTLABS_TRAY,
            startU: 1,
            placedDevices: [
              { deviceId: PI5, xPositionMm: 10 },
              { deviceId: PI5, xPositionMm: x },
            ],
          },
        ]);
      expect(kinds(at(95))).toEqual([]); // 4mm after the first footprint
      expect(kinds(at(94))).toEqual(["insufficient_spacing"]);
      expect(kinds(at(70))).toEqual(["insufficient_spacing"]); // 70 would put its cables against the first board
    });
  });
});
