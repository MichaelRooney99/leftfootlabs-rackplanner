import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// db/index.ts reads RACKPLANNER_DB_PATH the moment it's imported (it opens
// the database at module load, not inside a function call), so the env
// var has to be set BEFORE that import happens. Static imports at the top
// of this file would be hoisted ahead of any plain statement that sets
// process.env — so the imports below are dynamic and deliberately awaited
// after the env var is set, not a stylistic choice.
const TEST_DB_PATH = path.join(os.tmpdir(), `rackplanner-test-${Date.now()}-${process.pid}.db`);
process.env.RACKPLANNER_DB_PATH = TEST_DB_PATH;

const { db, migrate } = await import("./index.js");
const { seed } = await import("./seed.js");
const { getAllApprovedDevices, getDevice } = await import("./devices.js");
const { driveRoomOf } = await import("../lib/drives.js");
const { MAX_DEVICE_WIDTH_MM, MAX_DEVICE_DEPTH_MM, MAX_DEVICE_HEIGHT_MM, assertFitsTheFace, assertFitsATray } = await import(
  "./seed.js"
);
const { BOARD_LAYOUT_IDS, BOARD_LAYOUT_STANDOFF_MM, assertBoardFits, roomAboveBoardMm } = await import("./seed.js");

const byIdNow = (id: string) => getAllApprovedDevices().find((d) => d.id === id)!;
// Everything that sits on a tray itself: every approved device except the
// boards, which go on carrier plates and have their own tests below.
const onTray = () => getAllApprovedDevices().filter((d) => d.board === null && d.category !== "component");

describe("device row -> Device shape", () => {
  beforeAll(() => {
    migrate();
    seed();
  });

  afterAll(() => {
    // better-sqlite3 holds the file open until explicitly closed. On
    // Linux this doesn't block deleting the file out from under it, but
    // Windows locks open file handles and refuses the delete (EPERM)
    // until something closes them — close() first so the rmSync calls
    // below actually succeed on every platform, not just the ones that
    // happen to allow deleting open files.
    db.close();
    fs.rmSync(TEST_DB_PATH, { force: true });
    fs.rmSync(`${TEST_DB_PATH}-wal`, { force: true });
    fs.rmSync(`${TEST_DB_PATH}-shm`, { force: true });
  });

  it("getAllApprovedDevices returns exactly the camelCase Device shape", () => {
    const devices = getAllApprovedDevices();
    expect(devices.length).toBeGreaterThan(0);

    // A real runtime shape check, not just a compile-time assumption —
    // this is the assertion that would have caught the original bug
    // (routes returning raw snake_case rows) instead of it only ever
    // surfacing by someone happening to inspect a response by hand.
    const expectedKeys = [
      "id",
      "name",
      "manufacturer",
      "uHeight",
      "depthMm",
      "weightKg",
      "wattage",
      "widthMm",
      "heightMm",
      "source",
      "status",
      "isKitItem",
      "productLine",
      "sourceUrl",
      "category",
      "board",
    ].sort();

    for (const device of devices) {
      expect(Object.keys(device).sort()).toEqual(expectedKeys);
      expect(typeof device.uHeight).toBe("number");
      expect(typeof device.depthMm).toBe("number");
      // A real number, or null when the maker doesn't publish one — never
      // a 0 standing in for "unknown".
      if (device.weightKg !== null) expect(device.weightKg).toBeGreaterThan(0);
      expect(typeof device.wattage).toBe("number");
      expect(typeof device.isKitItem).toBe("boolean"); // was truthy/falsy 0|1 off the raw row before this fix
      // Either unmeasured (null) or a real positive width — never 0 or
      // negative, which would mean a placeholder slipped in as data.
      if (device.widthMm !== null) expect(device.widthMm).toBeGreaterThan(0);
    }
  });

  it("getDevice returns the same shape as a single lookup", () => {
    const [first] = getAllApprovedDevices();
    const device = getDevice(first.id);

    expect(device).toBeDefined();
    expect(device!.id).toBe(first.id);
    expect(typeof device!.isKitItem).toBe("boolean");
  });

  it("getDevice returns undefined for an unknown id, not a thrown error", () => {
    expect(getDevice("does-not-exist")).toBeUndefined();
  });

  it("seeds the home-lab gear plus a catalog of commonly racked 1-litre PCs, switches and gateways", () => {
    const placeable = onTray().filter((d) => !d.isKitItem);
    expect(placeable).toHaveLength(98);
    // The original four from a real home lab are still there, same ids.
    for (const id of ["lenovo-thinkcentre-m920q", "netgear-gs308e", "netgear-gs308t", "tp-link-tl-sg1005p"]) {
      expect(placeable.some((d) => d.id === id)).toBe(true);
    }
  });

  it("fits every placeable device in a 1U tray: no deeper than 192mm, no taller than 38.7mm above the grid bosses", () => {
    for (const device of onTray().filter((d) => !d.isKitItem)) {
      expect(device.depthMm).toBeLessThanOrEqual(MAX_DEVICE_DEPTH_MM);
      expect(device.heightMm).not.toBeNull();
      expect(device.heightMm!).toBeLessThanOrEqual(MAX_DEVICE_HEIGHT_MM);
    }
  });

  it("refuses a device too deep or too tall for a tray when it's added", () => {
    // A Ubiquiti Enterprise 8 PoE is 248mm deep and 44mm tall; an ASUS
    // NUC 14 Pro in its tall chassis is 54mm tall.
    expect(() => assertFitsATray("ubiquiti-usw-enterprise-8-poe", 248, 44)).toThrow(/248mm deep.*192mm/);
    expect(() => assertFitsATray("asus-nuc-14-pro-tall", 112, 54)).toThrow(/54mm tall.*38.7mm/);
    expect(() => assertFitsATray("protectli-vault-fw4b", 107.5, 39)).toThrow(/39mm tall.*38.7mm/);
    expect(() => assertFitsATray("exactly-at-the-limits", 192, 38.7)).not.toThrow();
    expect(() => assertFitsATray("unmeasured-height", 100, null)).not.toThrow();
  });

  it("gives every placeable device a real width that a 10-inch faceplate can take (203mm)", () => {
    for (const device of onTray().filter((d) => !d.isKitItem)) {
      expect(device.widthMm).not.toBeNull();
      expect(device.widthMm!).toBeLessThanOrEqual(MAX_DEVICE_WIDTH_MM);
    }
    expect(MAX_DEVICE_WIDTH_MM).toBe(203); // 208mm face less 2.5mm each edge
  });

  it("refuses a device too wide for the face when it's added — e.g. NETGEAR's 286mm GS316", () => {
    expect(() => assertFitsTheFace("netgear-gs316", 286)).toThrow(/286mm wide.*203mm/);
    expect(() => assertFitsTheFace("exactly-203", 203)).not.toThrow();
    expect(() => assertFitsTheFace("unmeasured", null)).not.toThrow();
  });

  it("cites a spec sheet for every real device, and puts every device under a manufacturer", () => {
    for (const device of onTray()) {
      expect(device.manufacturer).not.toBeNull();
      if (!device.isKitItem) expect(device.sourceUrl).toMatch(/^https:\/\//);
    }
  });

  it("groups devices by exact manufacturer name and product line", () => {
    const byId = new Map(onTray().map((d) => [d.id, d]));
    expect(byId.get("lenovo-thinkcentre-m920q")).toMatchObject({ manufacturer: "Lenovo", productLine: "ThinkCentre Tiny" });
    expect(byId.get("dell-optiplex-7070-micro")).toMatchObject({ manufacturer: "Dell", productLine: "OptiPlex Micro" });
    expect(byId.get("netgear-gs308t")).toMatchObject({ manufacturer: "NETGEAR", productLine: "S350 Smart Switches" });
    expect(byId.get("lfl-5u-10in")).toMatchObject({ manufacturer: "leftfootLabs", productLine: null });
    const names = new Set(onTray().map((d) => d.manufacturer));
    expect([...names].sort()).toEqual([
      "ASUS",
      "Cisco",
      "D-Link",
      "Dell",
      "Firewalla",
      "GEEKOM",
      "GL.iNet",
      "HP",
      "IceWhale (Zima)",
      "Lenovo",
      "MikroTik",
      "NETGEAR",
      "Netgate",
      "QNAP",
      "TP-Link",
      "Ubiquiti",
      "ZOTAC",
      "Zyxel",
      "leftfootLabs",
    ]);
  });

  it("puts every device in a category: PCs, switches, routers & firewalls, SBCs or miscellaneous", () => {
    const devices = onTray();
    const ofCategory = (c: string) => devices.filter((d) => d.category === c).map((d) => d.manufacturer);
    expect(new Set(ofCategory("pc"))).toEqual(new Set(["ASUS", "Dell", "GEEKOM", "HP", "IceWhale (Zima)", "Lenovo", "ZOTAC"]));
    expect(new Set(ofCategory("switch"))).toEqual(new Set(["Cisco", "D-Link", "MikroTik", "NETGEAR", "QNAP", "TP-Link", "Ubiquiti", "Zyxel"]));
    expect(new Set(ofCategory("router"))).toEqual(new Set(["Firewalla", "GL.iNet", "MikroTik", "Netgate", "TP-Link", "Ubiquiti"]));
    // The gateways and firewalls that were "network" devices before the split.
    for (const id of ["ubiquiti-ucg-ultra", "ubiquiti-ucg-max", "ubiquiti-uxg-lite", "ubiquiti-er-x", "mikrotik-hex-s", "firewalla-gold-plus"]) {
      expect(byIdNow(id).category).toBe("router");
    }
    expect(byIdNow("tp-link-oc200").category).toBe("misc"); // a controller, not a router
    expect(ofCategory("sbc")).toEqual([]); // boards come with carrier plates; they're tested below
    expect(getAllApprovedDevices().filter((d) => d.board !== null).every((d) => d.category === "sbc")).toBe(true);
    expect(byIdNow("lfl-5u-10in").category).toBe("misc");
  });

  it("seeds both ZimaBoards as PCs, ports on their short face", () => {
    expect(byIdNow("icewhale-zimaboard-832")).toMatchObject({ category: "pc", widthMm: 81.4, depthMm: 138.7, heightMm: 34.9, weightKg: 0.278, wattage: 6 });
    expect(byIdNow("icewhale-zimaboard-2")).toMatchObject({ category: "pc", widthMm: 83, depthMm: 140, heightMm: 31, weightKg: null, wattage: 6 });
  });

  it("removes a device that no longer fits from a database seeded before — the 39mm Protectli FW4B", () => {
    db.prepare(`INSERT INTO manufacturers (id, name, website) VALUES ('protectli', 'Protectli', NULL)`).run();
    db.prepare(`INSERT INTO product_lines (id, manufacturer_id, name) VALUES ('protectli-vault', 'protectli', 'Vault')`).run();
    db.prepare(
      `INSERT INTO devices (id, name, manufacturer_id, product_line_id, u_height, depth_mm, weight_kg, wattage, width_mm, height_mm, source_url, source, status, is_kit_item)
       VALUES ('protectli-vault-fw4b', 'Protectli Vault FW4B', 'protectli', 'protectli-vault', 1, 107.5, 0.5, 20, 115, 39, NULL, 'curated', 'approved', 0)`
    ).run();
    seed();
    expect(getDevice("protectli-vault-fw4b")).toBeUndefined();
    expect(db.prepare(`SELECT COUNT(*) AS n FROM manufacturers WHERE id = 'protectli'`).get()).toEqual({ n: 0 });
    expect(db.prepare(`SELECT COUNT(*) AS n FROM product_lines WHERE id = 'protectli-vault'`).get()).toEqual({ n: 0 });
    expect(onTray().filter((d) => !d.isKitItem)).toHaveLength(98);
  });

  it("puts the widest device exactly at the face limit — Ubiquiti's 203mm Switch Ultra", () => {
    expect(getDevice("ubiquiti-usw-ultra")!.widthMm).toBe(MAX_DEVICE_WIDTH_MM);
  });

  it("stores Dell's standing-up dimensions turned to how the Micro lies on a shelf", () => {
    // Dell publishes H 182 x W 36 x D 178mm — flat on a shelf that's a
    // 182mm-wide, 36mm-tall front face.
    const dell = getDevice("dell-optiplex-3070-micro")!;
    expect([dell.widthMm, dell.heightMm, dell.depthMm]).toEqual([182, 36, 178]);
  });

  it("turns other standing-published PCs flat too: ThinkStation Tiny and the Wyse 5070", () => {
    // Lenovo gives the P330 Tiny as 37 x 182.9 x 179mm (W x D x H, standing);
    // Dell gives the Wyse 5070 as H 184 x W 35.6 x D 184mm.
    const p330 = getDevice("lenovo-thinkstation-p330-tiny")!;
    expect([p330.widthMm, p330.heightMm, p330.depthMm]).toEqual([179, 37, 182.9]);
    const wyse = getDevice("dell-wyse-5070")!;
    expect([wyse.widthMm, wyse.heightMm, wyse.depthMm]).toEqual([184, 35.6, 184]);
  });

  it("leaves unpublished weights null instead of 0 (TP-Link, MikroTik, the rack kit)", () => {
    expect(getDevice("tp-link-tl-sg1005p")!.weightKg).toBeNull();
    expect(getDevice("mikrotik-hex-s")!.weightKg).toBeNull();
    expect(getDevice("lfl-5u-10in")!.weightKg).toBeNull();
  });

  it("stores the manufacturer's published numbers exactly (M920q as the example)", () => {
    const pc = getDevice("lenovo-thinkcentre-m920q")!;
    expect(pc.widthMm).toBe(179);
    expect(pc.depthMm).toBe(182.9);
    expect(pc.weightKg).toBe(1.32);
    expect(pc.uHeight).toBe(1);
    expect(pc.heightMm).toBe(37); // on its rubber feet, as it sits on a shelf
  });

  it("gives nothing that sits on the tray itself a board mount", () => {
    for (const device of getAllApprovedDevices().filter((d) => d.category !== "sbc")) expect(device.board).toBeNull();
  });

  it("seeds bare drives by size, with no maker, each stack weighing and drawing that many drives", () => {
    const drives = getAllApprovedDevices().filter((d) => d.category === "component");
    expect(drives.map((d) => d.id).sort()).toEqual(["drive-2-5in", "drive-2-5in-x2", "drive-2-5in-x3", "drive-2-5in-x4", "drive-3-5in"]);
    for (const d of drives) {
      expect(d.manufacturer).toBeNull();
      expect(d.sourceUrl).toMatch(/^https:/);
      expect(driveRoomOf(d.id)!.faceWidthMm).toBeGreaterThan(d.widthMm!);
      expect(driveRoomOf(d.id)!.depthOnTrayMm).toBeLessThanOrEqual(MAX_DEVICE_DEPTH_MM);
    }
    expect(getDevice("drive-2-5in-x4")).toMatchObject({ wattage: 10, weightKg: 0.192, widthMm: 69.85, depthMm: 100.35 });
    expect(getDevice("drive-3-5in")).toMatchObject({ wattage: 10.1, weightKg: 0.72 });
  });

  it("includes the seeded leftfootLabs kit with real dimensions", () => {
    const kit = getDevice("lfl-5u-10in");
    expect(kit).toBeDefined();
    expect(kit!.isKitItem).toBe(true);
    expect(kit!.uHeight).toBe(5);
    expect(kit!.depthMm).toBe(254);
  });

  describe("bare boards (SBCs) on carrier plates", () => {
    const boardIds = () =>
      (db.prepare(`SELECT id FROM devices WHERE board_layout_id IS NOT NULL ORDER BY id`).all() as { id: string }[]).map((r) => r.id);

    it("names the same layouts the plate generator has (frontend/src/lib/boardLayouts.ts)", () => {
      // The same list as the frontend's own test. Change both together.
      expect([...BOARD_LAYOUT_IDS]).toEqual(["raspberry-pi-model-b", "odroid-m1s", "libre-la-frite", "odroid-n2-plus", "lattepanda-3-delta", "orange-pi-zero-3", "orange-pi-5", "orange-pi-5-plus", "radxa-rock-5b", "lattepanda-iota", "lattepanda-alpha", "lattepanda-sigma", "orange-pi-89"]);
    });

    it("seeds the boards that share the Raspberry Pi plate, all from the makers' own models and pages", () => {
      const piBoards = boardIds().filter((id) => getDevice(id)!.board!.layoutId === "raspberry-pi-model-b");
      expect(piBoards).toEqual([
        "banana-pi-bpi-m5",
        "hardkernel-odroid-c4",
        "libre-computer-alta",
        "libre-computer-le-potato",
        "libre-computer-renegade",
        "libre-computer-sweet-potato",
        "orange-pi-3b",
        "radxa-rock-4c-plus",
        "radxa-rock-5a",
        "radxa-rock-5c",
        "raspberry-pi-1-model-b-plus",
        "raspberry-pi-2-model-b",
        "raspberry-pi-3-model-b",
        "raspberry-pi-3-model-b-plus",
        "raspberry-pi-4-model-b",
        "raspberry-pi-5",
      ]);
      for (const id of piBoards) {
        const board = getDevice(id)!;
        expect(board.category).toBe("sbc");
        expect(board.board!.layoutId).toBe("raspberry-pi-model-b");
        expect(board.board!.cableSide).toBe("left");
        expect(board.widthMm).toBe(56);
        expect(board.sourceUrl).toMatch(/^https?:\/\//);
        expect(board.manufacturer).not.toBeNull();
        expect(board.wattage).toBeGreaterThan(0);
      }
    });

    it("seeds the ODROID-M1S on its own layout, from Hardkernel's model: ports along the whole long edge, cables right", () => {
      expect(getDevice("hardkernel-odroid-m1s")).toMatchObject({
        category: "sbc",
        widthMm: 90,
        depthMm: 65,
        weightKg: 0.052,
        wattage: 3.7,
        board: {
          layoutId: "odroid-m1s",
          cableSide: "right",
          partsAboveMm: 9.36,
          partsBelowMm: 5.52,
          // the Ethernet jack drops below the board, through its notch
          ports: { fromMm: -44.07, toMm: 44.85, bottomMm: -1.68, topMm: 9.86 },
        },
      });
    });

    it("seeds La Frite on its own layout: ports on a short edge, the Ethernet jack sunk below the board, no cable room at the sides", () => {
      expect(getDevice("libre-computer-la-frite")).toMatchObject({
        category: "sbc",
        widthMm: 56,
        depthMm: 65,
        weightKg: null,
        wattage: 4,
        board: {
          layoutId: "libre-la-frite",
          cableSide: "none",
          partsAboveMm: 8.6,
          partsBelowMm: 3,
          ports: { fromMm: -21.33, toMm: 20.88, bottomMm: -3, topMm: 8.07 },
        },
      });
    });

    it("seeds the ODROID-N2+ on its own heatsink: the heatsink's 100 x 91mm footprint, standing 12mm under the board", () => {
      expect(getDevice("hardkernel-odroid-n2-plus")).toMatchObject({
        category: "sbc",
        widthMm: 100,
        depthMm: 91,
        wattage: 6.2,
        board: {
          layoutId: "odroid-n2-plus",
          cableSide: "none",
          partsAboveMm: 16.15,
          partsBelowMm: 12,
          ports: { fromMm: -42.65, toMm: 42.65, bottomMm: 1.7, topMm: 17.85 },
        },
      });
      // 38.7 above the bosses, less the plate, the strips and heatsink, and the board
      expect(roomAboveBoardMm("odroid-n2-plus")).toBeCloseTo(20.5, 9);
    });

    it("seeds the LattePanda 3 Delta on 10mm standoffs, its RJ45 sunk 1.69mm below the board", () => {
      expect(getDevice("lattepanda-3-delta")).toMatchObject({
        category: "sbc",
        manufacturer: "LattePanda",
        widthMm: 78,
        depthMm: 125,
        wattage: 18.2,
        board: {
          layoutId: "lattepanda-3-delta",
          cableSide: "none",
          partsAboveMm: 11.65,
          partsBelowMm: 5.7,
          ports: { fromMm: -30.42, toMm: 29.42, bottomMm: -1.69, topMm: 9.69 },
        },
      });
      // 38.7 above the bosses, less the plate, 10mm standoffs and the 1.2mm board
      expect(roomAboveBoardMm("lattepanda-3-delta")).toBeCloseTo(24.5, 9);
    });

    it("seeds the Orange Pi Zero 3 on its own 5mm-standoff plate, ports along one 55mm edge", () => {
      expect(getDevice("orange-pi-zero-3")).toMatchObject({
        category: "sbc",
        manufacturer: "Orange Pi",
        widthMm: 55,
        depthMm: 50.2,
        wattage: 15,
        board: {
          layoutId: "orange-pi-zero-3",
          cableSide: "none",
          partsAboveMm: 13.7,
          partsBelowMm: 2.57,
          ports: { fromMm: -21.37, toMm: 21.5, bottomMm: 1.2, topMm: 14.9 },
        },
      });
      expect(roomAboveBoardMm("orange-pi-zero-3")).toBeCloseTo(29.5, 9);
    });

    it("seeds the Orange Pi 5 on 10mm standoffs, its side ports on the left", () => {
      expect(getDevice("orange-pi-5")).toMatchObject({
        category: "sbc",
        manufacturer: "Orange Pi",
        widthMm: 61.8,
        depthMm: 100,
        weightKg: 0.046,
        wattage: 20,
        board: {
          layoutId: "orange-pi-5",
          cableSide: "left",
          partsAboveMm: 16.21,
          partsBelowMm: 4.9,
          ports: { fromMm: -22.32, toMm: 24.36, bottomMm: -2.6, topMm: 17.41 },
        },
      });
      expect(roomAboveBoardMm("orange-pi-5")).toBeCloseTo(24.5, 9);
    });

    it("seeds the Orange Pi 5 Plus on 10mm standoffs over its SSD, ports along one long edge", () => {
      expect(getDevice("orange-pi-5-plus")).toMatchObject({
        category: "sbc",
        manufacturer: "Orange Pi",
        widthMm: 100,
        depthMm: 75,
        wattage: 20,
        board: {
          layoutId: "orange-pi-5-plus",
          cableSide: "none",
          partsAboveMm: 16.45,
          partsBelowMm: 6.39,
          ports: { fromMm: -48.15, toMm: 47.38, bottomMm: -1.75, topMm: 18.05 },
        },
      });
      expect(roomAboveBoardMm("orange-pi-5-plus")).toBeCloseTo(24.1, 9);
    });

    it("seeds the ROCK 5B and 5B+ on one shared plate, each with its own ports and heights", () => {
      expect(getDevice("radxa-rock-5b")).toMatchObject({
        category: "sbc",
        manufacturer: "Radxa",
        widthMm: 100.2,
        depthMm: 74.24,
        wattage: 30,
        board: { layoutId: "radxa-rock-5b", cableSide: "none", partsAboveMm: 16.6, partsBelowMm: 5.72, ports: { fromMm: -46.88, toMm: 47.92, bottomMm: 0, topMm: 18.2 } },
      });
      expect(getDevice("radxa-rock-5b-plus")).toMatchObject({
        widthMm: 100.2,
        depthMm: 74.24,
        wattage: 40,
        board: { layoutId: "radxa-rock-5b", cableSide: "none", partsAboveMm: 16.45, partsBelowMm: 3.93, ports: { fromMm: -46.95, toMm: 48.06, bottomMm: -2.11, topMm: 18.05 } },
      });
      expect(roomAboveBoardMm("radxa-rock-5b")).toBeCloseTo(24.1, 9);
    });

    it("seeds the LattePanda IOTA and V1 on one plate, and the 2 Alpha and 2 Delta on another", () => {
      expect(getDevice("lattepanda-iota")).toMatchObject({
        manufacturer: "LattePanda", widthMm: 70, depthMm: 88, wattage: 15,
        board: { layoutId: "lattepanda-iota", cableSide: "none", partsAboveMm: 15.57, partsBelowMm: 4.09, ports: { fromMm: -26.73, toMm: 26.74, bottomMm: -0.16, topMm: 14.23 } },
      });
      expect(getDevice("lattepanda-v1")).toMatchObject({
        widthMm: 70, depthMm: 88, wattage: 6,
        board: { layoutId: "lattepanda-iota", partsAboveMm: 16.56, partsBelowMm: 3.91 },
      });
      expect(getDevice("lattepanda-alpha")).toMatchObject({
        widthMm: 78, depthMm: 115, wattage: 36,
        board: { layoutId: "lattepanda-alpha", cableSide: "none", partsAboveMm: 9.47, partsBelowMm: 3.93, ports: { fromMm: -29.5, toMm: 29.5, bottomMm: -1.75, topMm: 9.75 } },
      });
      expect(getDevice("lattepanda-delta-2")).toMatchObject({
        widthMm: 78, depthMm: 115, wattage: 24,
        board: { layoutId: "lattepanda-alpha", partsAboveMm: 8.49, partsBelowMm: 4.78 },
      });
      expect(roomAboveBoardMm("lattepanda-iota")).toBeCloseTo(24.7, 9);
      expect(roomAboveBoardMm("lattepanda-alpha")).toBeCloseTo(24.5, 9);
    });

    it("seeds the LattePanda Sigma and Sigma 2 on one plate", () => {
      expect(getDevice("lattepanda-sigma")).toMatchObject({
        manufacturer: "LattePanda", widthMm: 146, depthMm: 101.6, wattage: 60,
        board: { layoutId: "lattepanda-sigma", cableSide: "none", partsAboveMm: 22.6, partsBelowMm: 6.64, ports: { fromMm: -66.22, toMm: 73.99, bottomMm: -6.64, topMm: 18 } },
      });
      expect(getDevice("lattepanda-sigma-2")).toMatchObject({
        widthMm: 146, depthMm: 101.6, wattage: 95,
        board: { layoutId: "lattepanda-sigma", cableSide: "none", partsAboveMm: 19.76, partsBelowMm: 6, ports: { fromMm: -65.85, toMm: 64.58, bottomMm: -1.75, topMm: 17.84 } },
      });
      // 38.7 - (3 + 10) - 1.6: the Sigma's cooler (22.6) fits with 1.5mm to spare
      expect(roomAboveBoardMm("lattepanda-sigma")).toBeCloseTo(24.1, 9);
    });

    it("seeds the older Raspberry Pi Model Bs on the Pi plate with the 3B+'s ports: same footprint, no heights", () => {
      for (const [id, watts] of [["raspberry-pi-1-model-b-plus", 9], ["raspberry-pi-2-model-b", 9], ["raspberry-pi-3-model-b", 12.5]] as const) {
        expect(getDevice(id)).toMatchObject({
          widthMm: 56, depthMm: 85, wattage: watts,
          board: { layoutId: "raspberry-pi-model-b", cableSide: "left", partsAboveMm: null, partsBelowMm: null, ports: getDevice("raspberry-pi-3-model-b-plus")!.board!.ports },
        });
      }
    });

    it("seeds Orange Pi's 89mm boards on one plate: Pi holes, 10mm standoffs", () => {
      const ids = boardIds().filter((id) => getDevice(id)!.board!.layoutId === "orange-pi-89");
      expect(ids).toEqual(["orange-pi-4-pro", "orange-pi-5-max", "orange-pi-5-pro", "orange-pi-5-ultra"]);
      expect(getDevice("orange-pi-4-pro")).toMatchObject({
        widthMm: 56, depthMm: 89, weightKg: 0.058, wattage: 15,
        board: { cableSide: "left", partsAboveMm: 16.44, partsBelowMm: 2.91, ports: { fromMm: -27.22, toMm: 26.5, bottomMm: -2.15, topMm: 18.04 } },
      });
      expect(getDevice("orange-pi-5-pro")).toMatchObject({ widthMm: 56, wattage: 25, board: { partsAboveMm: null, ports: { fromMm: -25.88, toMm: 26.99 } } });
      // the 5 Max and 5 Ultra share a drawing: 57mm wide, the same ports
      expect(getDevice("orange-pi-5-ultra")!.board!.ports).toEqual(getDevice("orange-pi-5-max")!.board!.ports);
      expect(getDevice("orange-pi-5-max")).toMatchObject({ widthMm: 57, depthMm: 89, weightKg: 0.062, wattage: 25 });
      // 38.7 - (3 + 10) - 1.6: the 4 Pro's 16.44 fits with 7.7mm to spare
      expect(roomAboveBoardMm("orange-pi-89")).toBeCloseTo(24.1, 9);
    });

    it("lists every board in the Catalog (approved after the M2.5 insert test)", () => {
      expect(getAllApprovedDevices().filter((d) => d.category === "sbc")).toHaveLength(35);
      expect(getDevice("raspberry-pi-5")!.status).toBe("approved");
    });

    it("returns a board's mount in the Device shape", () => {
      expect(getDevice("raspberry-pi-5")).toMatchObject({
        name: "Raspberry Pi 5",
        manufacturer: "Raspberry Pi",
        widthMm: 56,
        depthMm: 85,
        heightMm: null,
        wattage: 10.1,
        board: {
          layoutId: "raspberry-pi-model-b",
          cableSide: "left",
          partsAboveMm: 17.1,
          partsBelowMm: 2.9,
          ports: { fromMm: -25.75, toMm: 26.45, bottomMm: 1.6, topMm: 18.74 },
        },
      });
      // Le Potato's board is 84mm: 1mm short at the port edge.
      expect(getDevice("libre-computer-le-potato")!.depthMm).toBe(84);
      // Unmeasured heights stay null, not 0.
      expect(getDevice("orange-pi-3b")!.board).toMatchObject({ partsAboveMm: null, partsBelowMm: null });
    });

    it("gives every seeded board a port cluster inside its own width and under the room above it", () => {
    for (const id of boardIds()) {
      const { widthMm, board } = getDevice(id)!;
      const ports = board!.ports!;
      expect(ports.fromMm).toBeGreaterThan(-widthMm! / 2 - 1); // within the board, give or take a shell's lip
      expect(ports.toMm).toBeLessThan(widthMm! / 2 + 1);
      expect(ports.toMm - ports.fromMm).toBeGreaterThan(40); // the Pi-layout clusters are all about 52mm, the M1S's 89, La Frite's 42
      expect(ports.bottomMm).toBeLessThan(ports.topMm);
      expect(ports.topMm).toBeLessThanOrEqual(roomAboveBoardMm(board!.layoutId as "raspberry-pi-model-b") + 1.6);
    }
  });

  it("leaves 29.1mm above a 1.6mm board on 5mm standoffs, 24.48 above the M1S's 1.22mm board on 10mm: 38.7 above the bosses, less the plate, standoffs and board", () => {
      expect(roomAboveBoardMm("raspberry-pi-model-b")).toBeCloseTo(29.1, 9);
      expect(roomAboveBoardMm("odroid-m1s")).toBeCloseTo(24.48, 9);
      for (const id of boardIds()) {
        const { partsAboveMm: above, partsBelowMm: below, layoutId } = getDevice(id)!.board!;
        if (above !== null) expect(above).toBeLessThanOrEqual(roomAboveBoardMm(layoutId as "raspberry-pi-model-b"));
        // standoffs: clear of the plate; a heatsink: standing right on it
        if (below !== null && layoutId === "odroid-n2-plus") expect(below).toBeLessThanOrEqual(BOARD_LAYOUT_STANDOFF_MM[layoutId]);
        else if (below !== null) expect(below).toBeLessThan(BOARD_LAYOUT_STANDOFF_MM[layoutId as "raspberry-pi-model-b"]);
      }
    });

    it("refuses a board with no plate, parts too tall for 1U, or parts that would touch the plate", () => {
      const pi = {
        id: "test-board",
        name: "Test board",
        manufacturerId: "raspberry-pi",
        widthMm: 56,
        depthMm: 85,
        weightKg: null,
        wattage: 5,
        sourceUrl: "https://example.com",
        boardLayoutId: "raspberry-pi-model-b",
        cableSide: "left" as const,
        partsAboveMm: 17,
        partsBelowMm: 2,
        ports: null,
      };
      expect(() => assertBoardFits(pi)).not.toThrow();
      expect(() => assertBoardFits({ ...pi, boardLayoutId: "no-such-layout" })).toThrow(/no carrier plate/);
      // The ODROID-H4's 35mm connectors: a 2U board.
      expect(() => assertBoardFits({ ...pi, partsAboveMm: 35 })).toThrow(/35mm above.*29.1mm/);
      expect(() => assertBoardFits({ ...pi, partsBelowMm: 5 })).toThrow(/5mm standoffs/);
      // A layout on 10mm standoffs takes what 5mm can't, up to its own 10mm.
      const m1s = { ...pi, widthMm: 90, depthMm: 65, boardLayoutId: "odroid-m1s" };
      expect(() => assertBoardFits({ ...m1s, partsBelowMm: 5.52 })).not.toThrow();
      expect(() => assertBoardFits({ ...m1s, partsBelowMm: 10 })).toThrow(/10mm standoffs/);
      // A board on its own heatsink: what's below is the heatsink, exactly its height.
      const n2 = { ...pi, widthMm: 100, depthMm: 91, boardLayoutId: "odroid-n2-plus" };
      expect(() => assertBoardFits({ ...n2, partsBelowMm: 12 })).not.toThrow();
      expect(() => assertBoardFits({ ...n2, partsBelowMm: 14 })).toThrow(/heatsink/);
      expect(() => assertBoardFits({ ...pi, partsAboveMm: null, partsBelowMm: null })).not.toThrow();
    });
  });
});
