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

export function seed(): void {
  migrate();

  const insertDevice = db.prepare(`
    INSERT OR IGNORE INTO devices
      (id, name, manufacturer, u_height, depth_mm, weight_kg, wattage, width_mm, source, status, is_kit_item)
    VALUES (@id, @name, @manufacturer, @uHeight, @depthMm, @weightKg, @wattage, @widthMm, @source, @status, @isKitItem)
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
    },
  ];

  for (const device of realDevices) {
    insertDevice.run({ ...device, source: "curated", status: "approved", isKitItem: 0 });
  }

  // The universal 10-inch rack standard — one row, id fixed at 1 by the
  // table's own CHECK constraint. ±2mm tolerance matches the real
  // measured spread across multiple independent 10-inch rack shelf
  // designs (see the shelf rows below); a table rather than a hardcoded
  // constant leaves room for a second rack-width profile later without
  // a schema change, even though only 10-inch exists today. min_spacing_mm
  // (8mm) is the real minimum gap required both between two placed items
  // on a shelf's face and between an item and the shelf's own "ear" —
  // named explicitly here rather than left to the column's default, same
  // preference for explicit real values over implicit ones as elsewhere
  // in this file (e.g. wattage: 0, not left unset).
  db.prepare(`
    INSERT OR IGNORE INTO rack_profiles (id, width_mm, tolerance_mm, u_height_mm, min_spacing_mm)
    VALUES (1, 254, 2, 44.45, 8)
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
      // (254 x 133 x 44.426mm), not read off a screenshot. The real
      // faceplate reference for this same design measures 214mm wide —
      // the first non-null usableWidthMm in the catalog, real evidence
      // for how much a shelf's ears actually eat into its outer width
      // (254 - 214 = 40mm total, 20mm each side, for this specific
      // design — not assumed to generalize to every shelf).
      id: "community-universal-tray-13cm",
      name: "Universal 10-inch Rack Tray (13cm, Sodola SL-SGT108J-D reference)",
      manufacturer: "Community (Sodola SL-SGT108J-D reference design)",
      widthMm: 254,
      uHeight: 1, // 44.426mm measured, matches 1U (44.45mm) within normal print tolerance
      maxDepthMm: 133,
      maxWeightKg: null,
      usableWidthMm: 214,
      isStandard: 1, // the one real shelf with a real usableWidthMm — the Build page needs this to actually generate a faceplate, not just match the rack-width standard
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
  db.prepare(`UPDATE shelves SET is_standard = 0 WHERE id = 'community-10-inch-rack-shelf'`).run();
  db.prepare(`UPDATE shelves SET is_standard = 1 WHERE id = 'community-universal-tray-13cm'`).run();

  // One real keystone entry — every real keystone jack shares the exact
  // same standardized 14.5mm x 16.0mm face regardless of connector type
  // (RJ45, RJ11, F-connector, HDMI, USB all snap into the identical real
  // cutout), confirmed convergent across multiple independent real
  // sources. One universal row, not a per-connector-type catalog, since
  // the standard itself guarantees the dimension is the same either way.
  db.prepare(`
    INSERT OR IGNORE INTO keystones (id, name, width_mm, height_mm)
    VALUES ('keystone-standard', 'Standard Keystone Jack (RJ45/Cat6 and compatible)', 14.5, 16.0)
  `).run();
}

// Run directly: `node --loader ts-node/esm src/db/seed.ts` or via npm script
if (import.meta.url === `file://${process.argv[1]}`) {
  seed();
  console.log("Seed complete.");
}
