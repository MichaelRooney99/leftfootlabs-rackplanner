import { db, migrate } from "./index.js";

// Dimensions here are pulled directly from the leftfootLabs Rack design
// handoff (08-17-2026) — real verified numbers, not placeholders:
//   - 254mm x 254mm footprint, verified against a measured 10" universal
//     shelf bracket (rack_width_ext / rack_depth params)
//   - 5U stock height = 222.25mm (standard 1U = 44.45mm), expandable to
//     8U/10U via stackable post segments
// Kit itself draws no power — wattage 0, not null, so power rollup logic
// doesn't need a special case for "device with no wattage field."
// The frame is informational-only in this model — never placed in a
// layout, never touched by fit or capacity validation. It stays a
// device row purely as a catalog/product record.

const KIT_SKU = "lfl-5u-10in";

// The leftfootLabs tray's depths, and the shelf id for each — the same
// as TRAY_DEPTHS and trayShelfId in frontend/src/lib/trayFit.ts, where
// the tray STLs are generated from. Keep them in step.
const LEFTFOOTLABS_TRAY_DEPTHS = [125, 150, 175, 200];
const leftfootlabsTrayId = (depth: number) => `leftfootlabs-tray-10in-1u-${depth}mm`;

export function seed(): void {
  migrate();

  const insertDevice = db.prepare(`
    INSERT OR IGNORE INTO devices
      (id, name, manufacturer, u_height, depth_mm, weight_kg, wattage, width_mm, height_mm, source, status, is_kit_item)
    VALUES (@id, @name, @manufacturer, @uHeight, @depthMm, @weightKg, @wattage, @widthMm, @heightMm, @source, @status, @isKitItem)
  `);

  insertDevice.run({
    id: KIT_SKU,
    name: "leftfootLabs 5U 10-inch Rack Kit",
    manufacturer: "leftfootLabs",
    uHeight: 5,
    depthMm: 254,
    weightKg: 0, // frame weight not yet measured — placeholder, flag before shipping real numbers
    wattage: 0,
    widthMm: null,
    heightMm: null,
    source: "curated",
    status: "approved",
    isKitItem: 1,
  });

  // Real devices from a real home lab — the gear this planner was built
  // around — with every number taken from the manufacturer's own published
  // spec, not estimated. Before these, the catalog held only the rack kit
  // (a catalog-only record), so the Build page's device list was empty.
  //
  // Conventions:
  // - widthMm is the FRONT face as the device sits on a shelf (the side
  //   with the ports), since that's what a faceplate and the shelf's
  //   usable width care about. Manufacturer W×D×H already means this.
  // - uHeight is the rack units the device needs, not its height in mm
  //   as a fraction: every device here sits inside one 1U shelf.
  // - wattage is the manufacturer's maximum (or the closest published
  //   figure, noted per row). Real draw is lower; replace with a
  //   UPS-measured number when one exists.
  // - manufacturer spellings are deliberately exact and consistent — they
  //   are meant to become rows of their own in a future catalog.
  const realDevices = [
    {
      // Lenovo spec: 179 x 182.9 x 34.5mm (W x D x H; 37mm on its rubber
      // feet), 1.32kg. Wattage: Lenovo publishes the adapter rating and a
      // 35W processor class for the M920q, not a typical system draw — 35W
      // stands in until a UPS-measured figure replaces it.
      // Note: 182.9mm deep — deeper than the 133mm community universal
      // tray, so validation will (correctly) flag it on that shelf.
      id: "lenovo-thinkcentre-m920q",
      name: "Lenovo ThinkCentre M920q Tiny",
      manufacturer: "Lenovo",
      uHeight: 1,
      depthMm: 182.9,
      weightKg: 1.32,
      wattage: 35,
      widthMm: 179,
      heightMm: 37, // 34.5mm body on 2.5mm rubber feet, as it sits on a shelf (Lenovo: "34.5 / 37 mm with rubber feet")
    },
    {
      // NETGEAR GS308E (hardware v4) spec: 158 x 101 x 29mm, 0.5kg, 3.7W max.
      id: "netgear-gs308e",
      name: "NETGEAR GS308E 8-Port Gigabit Easy Smart Switch",
      manufacturer: "NETGEAR",
      uHeight: 1,
      depthMm: 101,
      weightKg: 0.5,
      wattage: 3.7,
      widthMm: 158,
      heightMm: 29,
    },
    {
      // NETGEAR GS308T (S350 series, smart managed) spec: 158 x 101 x 30mm,
      // 0.41kg, 6.4W max. Not the plain unmanaged GS308 — same footprint,
      // different switch.
      id: "netgear-gs308t",
      name: "NETGEAR GS308T S350 8-Port Gigabit Smart Managed Switch",
      manufacturer: "NETGEAR",
      uHeight: 1,
      depthMm: 101,
      weightKg: 0.41,
      wattage: 6.4,
      widthMm: 158,
      heightMm: 30,
    },
    {
      // TP-Link spec: 99.8 x 98 x 25mm. Power: 4.29W for the switch itself
      // with nothing powered over PoE; up to ~74W with its full 65W PoE
      // budget in use — that extra power goes to whatever is plugged into
      // the PoE ports, so it isn't counted against the switch here.
      // weightKg: TP-Link doesn't publish a weight, and the real unit is
      // in service and can't be taken down to weigh. 0 is a placeholder
      // (same as the rack kit's). Harmless today — no seeded shelf has a
      // measured weight capacity, so no weight check runs — but any
      // weight total that includes this switch is low by its real weight.
      id: "tp-link-tl-sg1005p",
      name: "TP-Link TL-SG1005P 5-Port Gigabit PoE+ Switch",
      manufacturer: "TP-Link",
      uHeight: 1,
      depthMm: 98,
      weightKg: 0,
      wattage: 4.29,
      widthMm: 99.8,
      heightMm: 25,
    },
  ];

  for (const device of realDevices) {
    insertDevice.run({ ...device, source: "curated", status: "approved", isKitItem: 0 });
    // INSERT OR IGNORE won't touch a row that already exists, so a database
    // seeded before these columns were filled in gets them set here too.
    db.prepare(`UPDATE devices SET width_mm = ?, height_mm = ? WHERE id = ?`).run(device.widthMm, device.heightMm, device.id);
  }

  // An earlier version of this list seeded the plain unmanaged GS308; the
  // real switch is the GS308T (S350 series). Renaming the id in the list
  // above only stops new databases getting the wrong row — existing ones
  // keep it, so it's removed explicitly. A saved layout that placed it
  // reports it as not found, the same as any missing catalog item.
  db.prepare(`DELETE FROM devices WHERE id = 'netgear-gs308'`).run();

  // The universal 10-inch rack standard — one row, id fixed at 1 by the
  // table's own CHECK constraint. ±2mm tolerance matches the real
  // measured spread across multiple independent 10-inch rack shelf
  // designs (see the shelf rows below); a table rather than a hardcoded
  // constant leaves room for a second rack-width profile later without
  // a schema change, even though only 10-inch exists today. min_spacing_mm
  // is the gap between two devices on a shelf's face (4mm — each device
  // opening has 0.5mm of clearance, leaving a 3mm wall); the other gaps are
  // set further down, with the keystones they apply to.
  db.prepare(`
    INSERT OR IGNORE INTO rack_profiles (id, width_mm, tolerance_mm, u_height_mm, min_spacing_mm)
    VALUES (1, 254, 2, 44.45, 4)
  `).run();

  // Seven real, independently-measured 10-inch shelves — none of them a
  // leftfootLabs product (leftfootLabs doesn't have a real shelf yet).
  // Seeded specifically to prove the "works for any 10-inch rack" claim
  // with real non-leftfootLabs data from day one. max_weight_kg is NULL
  // for all seven — none had a real measured weight capacity available,
  // so it's left unmeasured rather than guessed. usable_width_mm is
  // NULL for six of them for the same real reason; the seventh (the
  // universal tray below) has a real measured value, the first one.
  // Exactly one row is flagged is_standard — every real shelf here
  // converges on ~254mm width anyway, so the Build page offers just
  // this one rather than making someone choose among named products
  // for a decision that doesn't change what actually gets generated.
  // Not a newly-invented abstract entry: this is a real shelf that
  // already happens to measure exactly 254mm x 1U.
  const insertShelf = db.prepare(`
    INSERT OR IGNORE INTO shelves
      (id, name, manufacturer, width_mm, u_height, max_depth_mm, max_weight_kg, usable_width_mm, is_standard, source, status)
    VALUES (@id, @name, @manufacturer, @widthMm, @uHeight, @maxDepthMm, @maxWeightKg, @usableWidthMm, @isStandard, @source, @status)
  `);

  const shelves = [
    {
      id: "community-10in-rack-shelf",
      name: "10 Inch Rack Shelf",
      manufacturer: null,
      widthMm: 252.982,
      uHeight: 1,
      maxDepthMm: 180.119,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      id: "community-10in-rack-shelf-tesy-hony",
      name: "10 Inch Rack Shelf (Tesy Hony)",
      manufacturer: null,
      widthMm: 252,
      uHeight: 1,
      maxDepthMm: 212.997,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      id: "community-10-inch-rack-shelf",
      name: "10-inch Rack Shelf",
      manufacturer: null,
      widthMm: 254,
      uHeight: 1,
      maxDepthMm: 211.5,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0, // real 254mm x 1U match, but no real usableWidthMm to generate a faceplate from — the universal tray below has the only real one, and now carries the standard flag instead
    },
    {
      id: "community-rack-tray-10inch-1u",
      name: "Rack+Tray+10inch+1U",
      manufacturer: null,
      widthMm: 254,
      uHeight: 1,
      maxDepthMm: 160,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      id: "dell-optiplex-micro-flush-front",
      name: "Dell OptiPlex Micro 10-inch Flush Front Bracket",
      manufacturer: "Community (Dell OptiPlex Micro form factor)",
      widthMm: 253.998,
      uHeight: 1, // 44.4mm measured, matches 1U (44.45mm) within normal print tolerance
      maxDepthMm: 176.498,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      id: "tp-link-tl-sg108e-bracket",
      name: "TP-Link TL-SG108E 10-inch Bracket",
      manufacturer: "Community (TP-Link TL-SG108E form factor)",
      widthMm: 254,
      uHeight: 1, // 44.44mm measured, matches 1U within normal print tolerance
      maxDepthMm: 102.53,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      // Real dimensions taken directly from the STL's own mesh geometry
      // (254 x 133 x 44.426mm), not read off a screenshot.
      // usableWidthMm: 200 — the face visible between its front flanges,
      // measured from the 3MF mesh. It was first seeded as 214, which
      // turned out to be its faceplate's bounding box (tabs and corner
      // feet included), not the usable face. Its 2.2mm faceplate slots
      // take the planner's 2mm tabs, so generated faceplates fit it too.
      id: "community-universal-tray-13cm",
      name: "Universal 10-inch Rack Tray (13cm, Sodola SL-SGT108J-D reference)",
      manufacturer: "Community (Sodola SL-SGT108J-D reference design)",
      widthMm: 254,
      uHeight: 1, // 44.426mm measured, matches 1U (44.45mm) within normal print tolerance
      maxDepthMm: 133,
      maxWeightKg: null,
      usableWidthMm: 200,
      isStandard: 0,
    },
    // Two drive mounts from a real home lab. Each is a front panel with
    // rack ears and drive cages behind it — nothing is placed ON them, so
    // they're shelves with a fixed purpose, the same way the OptiPlex and
    // TL-SG108E brackets above are. Measured from the community 3MF files'
    // own mesh vertices. The slicer's size readout for both showed equal
    // width and depth (206.929 and 207.888) — a part rotated 45° on the
    // plate, the same artifact noted for the GMKtec mount — so the real
    // dimensions come from the mesh in its own orientation instead.
    {
      // 254 x 44.5 x 94.75mm (the 4mm-front-plate variant in use).
      id: "community-6x-ssd-mount",
      name: "10-inch Mount for 6x 2.5-inch SSD",
      manufacturer: null,
      widthMm: 254,
      uHeight: 1,
      maxDepthMm: 94.75,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      // 255 x 44.17 x 135.72mm (the HexB front-panel variant in use; the
      // other four panel variants are within 0.2mm). 255mm is 1mm over the
      // 254mm nominal — inside the rack profile's ±2mm tolerance.
      id: "community-3-5-hdd-mount",
      name: "10-inch Mount for 3.5-inch HDDs (Hex front)",
      manufacturer: null,
      widthMm: 255,
      uHeight: 1,
      maxDepthMm: 135.72,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
  ];

  // leftfootLabs' own tray, generated by frontend/scripts/trayGeometry.ts
  // and offered as a download, in four depths: 200mm so a Lenovo M920q
  // (182.9mm) fits, and 125/150/175 for shorter gear. A honeycomb floor,
  // and slots at the front that the planner's generated faceplates drop
  // into — the front is the same on all four. maxDepthMm is the floor
  // behind the faceplate slots (depth - 7.95mm of slot and retaining lip,
  // rounded down). usableWidthMm is the 208mm face between its front
  // flanges — the same FACE_WIDTH as frontend/src/lib/trayFit.ts, whose
  // TRAY_DEPTHS these depths match; keep them in step.
  for (const depth of LEFTFOOTLABS_TRAY_DEPTHS) {
    shelves.push({
      id: leftfootlabsTrayId(depth),
      name: `leftfootLabs 10-inch Tray (1U, ${depth}mm, honeycomb)`,
      manufacturer: "leftfootLabs",
      widthMm: 254,
      uHeight: 1, // 44.2mm, a hair under 1U so neighbouring trays don't bind
      maxDepthMm: Math.floor(depth - 7.95),
      maxWeightKg: null,
      usableWidthMm: 208,
      isStandard: 1, // offered on the Build page by default: these are the trays the faceplates are designed for, and the ones people can download
    });
  }

  for (const shelf of shelves) {
    insertShelf.run({ ...shelf, source: "curated", status: "approved" });
  }

  // INSERT OR IGNORE above is a no-op against a row that already exists
  // from before is_standard was added, or from before this specific
  // swap — same real gap the rack_profiles min_spacing_mm backfill had
  // to close once already. A real UPDATE here, not relying on the
  // insert, so an existing local database's already-seeded rows
  // actually reflect the current real choice, not just a fresh one.
  // Real swap: community-10-inch-rack-shelf matched the rack-width
  // standard exactly but has no real usableWidthMm to generate a
  // faceplate from — community-universal-tray-13cm is the only shelf
  // with one (214mm, real measured), so it carries the flag instead.
  //
  // Then (2026-12-12) the flag moved again, to leftfootLabs' own tray —
  // the tray the faceplates are designed for — and the universal tray's
  // usable width was corrected from 214 to the measured 200.
  // (2026-12-14) The tray now comes in four depths, all flagged.
  db.prepare(`UPDATE shelves SET is_standard = 0`).run();
  for (const depth of LEFTFOOTLABS_TRAY_DEPTHS) {
    db.prepare(`UPDATE shelves SET is_standard = 1 WHERE id = ?`).run(leftfootlabsTrayId(depth));
  }
  db.prepare(`UPDATE shelves SET usable_width_mm = 200 WHERE id = 'community-universal-tray-13cm'`).run();
  // ...and leftfootLabs' tray's face widened from 200 to 208mm (2026-12-12).
  db.prepare(`UPDATE shelves SET usable_width_mm = 208 WHERE id = 'leftfootlabs-tray-10in-1u-200mm'`).run();

  // The reference shelves helped design the leftfootLabs tray, and some
  // are hardware from a real home lab, but none of them takes a generated
  // faceplate. Retired rather than deleted: a saved or shared layout that
  // uses one still loads with its real dimensions; they're just no longer
  // offered when building.
  const retired = [
    "community-10in-rack-shelf",
    "community-10in-rack-shelf-tesy-hony",
    "community-10-inch-rack-shelf",
    "community-rack-tray-10inch-1u",
    "dell-optiplex-micro-flush-front",
    "tp-link-tl-sg108e-bracket",
    "community-universal-tray-13cm",
    "community-6x-ssd-mount",
    "community-3-5-hdd-mount",
  ];
  const retire = db.prepare(`UPDATE shelves SET is_retired = 1 WHERE id = ?`);
  for (const id of retired) retire.run(id);

  // Faceplate dimensions now follow the tray's slots: a 5mm plate,
  // 41.7mm tall (standing on the 2.5mm floor, flush with the 44.2mm tray
  // top), with 2mm tabs (frontend/src/lib/trayFit.ts holds the full
  // fit; these two values mirror it for the API). Set explicitly, because
  // the old 44.4 / 2.4 lived only in column defaults on existing databases.
  db.prepare(`UPDATE rack_profiles SET faceplate_height_mm = 41.7, faceplate_thickness_mm = 5 WHERE id = 1`).run();

  // Device edge margin, separate from the gaps between items (see
  // RackProfile in types/index.ts). Set explicitly, like the faceplate
  // values above, so an existing row doesn't rely on a column default.
  db.prepare(`UPDATE rack_profiles SET edge_margin_mm = 2.5 WHERE id = 1`).run();

  // Keystone footprints are the cage cavity each jack needs in the
  // printed faceplate — opening, latch room and rear lip — measured and
  // tuned over ten test prints with real CAT6A jacks. Along the jack's
  // latch axis that's 22.2mm; across
  // it, 15.0mm. The cage walls aren't part of the footprint: they come
  // from rack_profiles' gaps, which depend on what sits next to it.
  //
  // A single jack stands upright: 15.0 wide × 22.2 tall.
  db.prepare(`
    INSERT OR IGNORE INTO keystones (id, name, width_mm, height_mm, stack_count)
    VALUES ('keystone-standard', 'Standard Keystone Jack (RJ45/Cat6 and compatible)', 15.0, 22.2, 1)
  `).run();

  // Two jacks turned sideways and stacked in one column, 4.7mm apart —
  // the way a real home-lab mount fits a pair beside an M920q:
  // 22.2 wide × (15.0 + 4.7 + 15.0) = 34.7 tall.
  db.prepare(`
    INSERT OR IGNORE INTO keystones (id, name, width_mm, height_mm, stack_count)
    VALUES ('keystone-stacked-pair', 'Keystone Jacks ×2, stacked (turned sideways)', 22.2, 34.7, 2)
  `).run();

  // Existing databases seeded the bare jack sizes (14.5 × 16 and
  // 16 × 14.5), and the single 8mm gap / no keystone gaps — INSERT OR
  // IGNORE won't touch those rows, so set the real values explicitly.
  db.prepare(`UPDATE keystones SET width_mm = 15.0, height_mm = 22.2 WHERE id = 'keystone-standard'`).run();
  db.prepare(`UPDATE keystones SET width_mm = 22.2, height_mm = 34.7 WHERE id = 'keystone-stacked-pair'`).run();
  db.prepare(`
    UPDATE rack_profiles
    SET min_spacing_mm = 4, device_keystone_gap_mm = 3, keystone_gap_mm = 2, keystone_edge_margin_mm = 1.3
    WHERE id = 1
  `).run();
}

// Run directly: `node --loader ts-node/esm src/db/seed.ts` or via npm script
if (import.meta.url === `file://${process.argv[1]}`) {
  seed();
  console.log("Seed complete.");
}
