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

// The widest device a faceplate can take: the tray's 208mm face less the
// 2.5mm device edge margin at each side. Anything wider never enters the
// catalog — checked here, at the point it's added, not just when drawn.
export const MAX_DEVICE_WIDTH_MM = 208 - 2 * 2.5; // 203

export function assertFitsTheFace(id: string, widthMm: number | null): void {
  if (widthMm !== null && widthMm > MAX_DEVICE_WIDTH_MM) {
    throw new Error(`${id} is ${widthMm}mm wide — wider than the ${MAX_DEVICE_WIDTH_MM}mm a 10-inch faceplate can take.`);
  }
}

export function seed(): void {
  migrate();

  // ── Device catalog ────────────────────────────────────────────────
  // manufacturer → product line → device. Names are exact and stay that
  // way: they're what the Catalog searches and groups by.
  const manufacturers = [
    { id: "leftfootlabs", name: "leftfootLabs", website: null },
    { id: "lenovo", name: "Lenovo", website: "https://www.lenovo.com" },
    { id: "dell", name: "Dell", website: "https://www.dell.com" },
    { id: "hp", name: "HP", website: "https://www.hp.com" },
    { id: "netgear", name: "NETGEAR", website: "https://www.netgear.com" },
    { id: "tp-link", name: "TP-Link", website: "https://www.tp-link.com" },
  ];
  const upsertManufacturer = db.prepare(`
    INSERT INTO manufacturers (id, name, website) VALUES (@id, @name, @website)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, website = excluded.website
  `);
  for (const m of manufacturers) upsertManufacturer.run(m);

  const productLines = [
    { id: "lenovo-thinkcentre-tiny", manufacturerId: "lenovo", name: "ThinkCentre Tiny" },
    { id: "dell-optiplex-micro", manufacturerId: "dell", name: "OptiPlex Micro" },
    { id: "hp-elitedesk-mini", manufacturerId: "hp", name: "EliteDesk Desktop Mini" },
    { id: "hp-prodesk-mini", manufacturerId: "hp", name: "ProDesk Desktop Mini" },
    { id: "netgear-unmanaged", manufacturerId: "netgear", name: "Unmanaged Switches" },
    { id: "netgear-plus", manufacturerId: "netgear", name: "Plus / Easy Smart Switches" },
    { id: "netgear-s350", manufacturerId: "netgear", name: "S350 Smart Switches" },
    { id: "tp-link-easy-smart", manufacturerId: "tp-link", name: "Easy Smart Switches" },
    { id: "tp-link-unmanaged-poe", manufacturerId: "tp-link", name: "Unmanaged PoE Switches" },
  ];
  const upsertLine = db.prepare(`
    INSERT INTO product_lines (id, manufacturer_id, name) VALUES (@id, @manufacturerId, @name)
    ON CONFLICT(id) DO UPDATE SET manufacturer_id = excluded.manufacturer_id, name = excluded.name
  `);
  for (const line of productLines) upsertLine.run(line);

  // Devices are curated, so the seed is the source of truth for every
  // field: an existing row is updated in place (same id), which also
  // carries older databases forward as numbers or sources are corrected.
  const upsertDevice = db.prepare(`
    INSERT INTO devices
      (id, name, manufacturer_id, product_line_id, u_height, depth_mm, weight_kg, wattage, width_mm, height_mm, source_url, source, status, is_kit_item)
    VALUES (@id, @name, @manufacturerId, @productLineId, @uHeight, @depthMm, @weightKg, @wattage, @widthMm, @heightMm, @sourceUrl, @source, @status, @isKitItem)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name, manufacturer_id = excluded.manufacturer_id, product_line_id = excluded.product_line_id,
      u_height = excluded.u_height, depth_mm = excluded.depth_mm, weight_kg = excluded.weight_kg,
      wattage = excluded.wattage, width_mm = excluded.width_mm, height_mm = excluded.height_mm,
      source_url = excluded.source_url, is_kit_item = excluded.is_kit_item
  `);

  upsertDevice.run({
    id: KIT_SKU,
    name: "leftfootLabs 5U 10-inch Rack Kit",
    manufacturerId: "leftfootlabs",
    productLineId: null,
    uHeight: 5,
    depthMm: 254,
    weightKg: null, // frame not yet weighed — unpublished, not 0
    wattage: 0,
    widthMm: null,
    heightMm: null,
    sourceUrl: null,
    source: "curated",
    status: "approved",
    isKitItem: 1,
  });

  // Real devices, every number from the manufacturer's own published
  // spec (sourceUrl). The first four are the home lab this planner was
  // built around; the rest are common 1-litre PCs and small switches.
  //
  // Conventions:
  // - widthMm / heightMm are the FRONT face as the device sits flat on a
  //   shelf (the side with the ports). Lenovo and HP publish W × D × H in
  //   that orientation already. Dell publishes the Micro standing up
  //   (H 182 × W 36 × D 178), so lying flat it's 182 wide × 36 tall.
  // - uHeight is the rack units the device needs: everything here sits
  //   inside one 1U shelf.
  // - wattage: switches use the published maximum. The PCs use their 35W
  //   processor class (every model here ships with 35W "T" processors) —
  //   the adapter rating would overstate real draw several times over.
  //   Replace with a UPS-measured number when one exists.
  // - weightKg is null when the maker doesn't publish one (TP-Link).
  // - HP no longer hosts datasheets for these older Desktop Minis; their
  //   links go to copies of HP's own datasheet kept by resellers.
  // - Nothing wider than MAX_DEVICE_WIDTH_MM gets in (checked below).
  const realDevices = [
    // ── Lenovo ThinkCentre Tiny ──
    {
      // PSREF: 179 x 182.9 x 34.5mm (37mm on its rubber feet), 1.32kg.
      id: "lenovo-thinkcentre-m920q",
      name: "Lenovo ThinkCentre M920q Tiny",
      manufacturerId: "lenovo",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.32,
      wattage: 35,
      widthMm: 179,
      heightMm: 37, // on its rubber feet, as it sits on a shelf
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M920_Tiny/ThinkCentre_M920_Tiny_Spec.PDF",
    },
    {
      // PSREF: 179 x 183 x 34.5 / 37mm with rubber feet, around 1.32kg.
      id: "lenovo-thinkcentre-m720q",
      name: "Lenovo ThinkCentre M720q Tiny",
      manufacturerId: "lenovo",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 183,
      weightKg: 1.32,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M720_Tiny/ThinkCentre_M720_Tiny_Spec.PDF",
    },
    {
      // PSREF: 179 x 183 x 34.5 / 37mm with rubber feet, around 1.25kg.
      id: "lenovo-thinkcentre-m70q",
      name: "Lenovo ThinkCentre M70q Tiny",
      manufacturerId: "lenovo",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 183,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M70q/ThinkCentre_M70q_Spec.PDF",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm with rubber feet, around 1.25kg.
      id: "lenovo-thinkcentre-m70q-gen5",
      name: "Lenovo ThinkCentre M70q Gen 5 Tiny",
      manufacturerId: "lenovo",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M70q_Gen_5/ThinkCentre_M70q_Gen_5_Spec.pdf",
    },
    // ── Dell OptiPlex Micro (published standing: H × W × D) ──
    {
      // Dell: H 18.2cm x W 3.6cm x D 17.8cm, 1.18kg.
      id: "dell-optiplex-3070-micro",
      name: "Dell OptiPlex 3070 Micro",
      manufacturerId: "dell",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.18,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://dell.com/en-us/shop/cty/pdp/spd/optiplex-3070-micro",
    },
    {
      // Dell: H 18.2cm x W 3.6cm x D 17.8cm, 1.18kg.
      id: "dell-optiplex-7070-micro",
      name: "Dell OptiPlex 7070 Micro",
      manufacturerId: "dell",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.18,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/hr/business/p/optiplex-7070-micro/pd",
    },
    {
      // Dell: H 183mm x W 36mm x D 178mm, starting weight 1.30kg.
      id: "dell-optiplex-7080-micro",
      name: "Dell OptiPlex 7080 Micro",
      manufacturerId: "dell",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.3,
      wattage: 35,
      widthMm: 183,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/hr/business/p/optiplex-7080-micro/pd",
    },
    // ── HP Desktop Mini (17.7 x 17.5 x 3.4cm, W × D × H) ──
    {
      // HP datasheet (35W model, reseller copy): 17.7 x 17.5 x 3.4cm, 0.96kg.
      id: "hp-elitedesk-800-g4-mini",
      name: "HP EliteDesk 800 G4 Desktop Mini (35W)",
      manufacturerId: "hp",
      productLineId: "hp-elitedesk-mini",
      depthMm: 175,
      weightKg: 0.96,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://cdn.blueally.com/itsmartbuys/datasheets/workstation/elitedesk-800-g4-desktop-mini.pdf",
    },
    {
      // HP product sheet (reseller copy): 17.7 x 17.5 x 3.4cm, 1.25kg.
      id: "hp-prodesk-600-g4-mini",
      name: "HP ProDesk 600 G4 Desktop Mini",
      manufacturerId: "hp",
      productLineId: "hp-prodesk-mini",
      depthMm: 175,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://content.etilize.com/Additional-pdf1/1079783071.pdf",
    },
    {
      // HP datasheet (reseller copy): 17.7 x 17.5 x 3.4cm, 1.25kg.
      id: "hp-prodesk-600-g5-mini",
      name: "HP ProDesk 600 G5 Desktop Mini",
      manufacturerId: "hp",
      productLineId: "hp-prodesk-mini",
      depthMm: 175,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://barcodesinc.com/media/pdf/HP/prodesk-600-g5-dm.pdf",
    },
    // ── NETGEAR ──
    {
      // NETGEAR GS308E (hardware v4): 158 x 101 x 29mm, 0.5kg, 3.7W max.
      id: "netgear-gs308e",
      name: "NETGEAR GS308E 8-Port Gigabit Easy Smart Switch",
      manufacturerId: "netgear",
      productLineId: "netgear-plus",
      depthMm: 101,
      weightKg: 0.5,
      wattage: 3.7,
      widthMm: 158,
      heightMm: 29,
      sourceUrl: "https://www.netgear.com/au/business/wired/switches/easy-smart/gs308ev4/",
    },
    {
      // NETGEAR GS108E: 158 x 105 x 27mm, 0.55kg, 4.45W max.
      id: "netgear-gs108e",
      name: "NETGEAR GS108E 8-Port Gigabit Plus Switch",
      manufacturerId: "netgear",
      productLineId: "netgear-plus",
      depthMm: 105,
      weightKg: 0.55,
      wattage: 4.45,
      widthMm: 158,
      heightMm: 27,
      sourceUrl: "https://netgear.com/in/business/wired/switches/plus/gs108e",
    },
    {
      // NETGEAR GS308T (S350 series, smart managed): 158 x 101 x 30mm,
      // 0.41kg, 6.4W max. Not the plain unmanaged GS308 — same footprint,
      // different switch.
      id: "netgear-gs308t",
      name: "NETGEAR GS308T S350 8-Port Gigabit Smart Managed Switch",
      manufacturerId: "netgear",
      productLineId: "netgear-s350",
      depthMm: 101,
      weightKg: 0.41,
      wattage: 6.4,
      widthMm: 158,
      heightMm: 30,
      sourceUrl: "https://es.netgear.com/in/business/wired/switches/smart/gs308t/",
    },
    {
      // NETGEAR GS305 (v3): 101 x 94 x 29mm, 0.24kg, 2.34W max.
      id: "netgear-gs305",
      name: "NETGEAR GS305 5-Port Gigabit Unmanaged Switch",
      manufacturerId: "netgear",
      productLineId: "netgear-unmanaged",
      depthMm: 94,
      weightKg: 0.24,
      wattage: 2.34,
      widthMm: 101,
      heightMm: 29,
      sourceUrl: "https://www.netgear.com/in/business/wired/switches/unmanaged/gs305/",
    },
    {
      // NETGEAR GS308 (v3): 158 x 101 x 29mm, 0.39kg, 3.04W max.
      // Id carries "v3": a plain "netgear-gs308" row was once seeded by
      // mistake in place of the GS308T, and older databases have it
      // deleted below — keeping the ids apart means that cleanup can never
      // remove this real switch.
      id: "netgear-gs308v3",
      name: "NETGEAR GS308 8-Port Gigabit Unmanaged Switch",
      manufacturerId: "netgear",
      productLineId: "netgear-unmanaged",
      depthMm: 101,
      weightKg: 0.39,
      wattage: 3.04,
      widthMm: 158,
      heightMm: 29,
      sourceUrl: "https://www.netgear.com/ae/business/wired/switches/unmanaged/gs308/",
    },
    // ── TP-Link (TP-Link doesn't publish switch weights) ──
    {
      // TP-Link: 99.8 x 98 x 25mm. 4.29W for the switch itself with
      // nothing powered over PoE; up to ~74W with its full 65W PoE budget
      // in use — that goes to whatever is plugged in, so it isn't counted
      // against the switch here.
      id: "tp-link-tl-sg1005p",
      name: "TP-Link TL-SG1005P 5-Port Gigabit PoE+ Switch",
      manufacturerId: "tp-link",
      productLineId: "tp-link-unmanaged-poe",
      depthMm: 98,
      weightKg: null,
      wattage: 4.29,
      widthMm: 99.8,
      heightMm: 25,
      sourceUrl: "https://www.omadanetworks.com/au/business-networking/soho-switch-unmanaged/tl-sg1005p/v2/",
    },
    {
      // TP-Link datasheet: 100 x 98 x 25mm, 2.658W max.
      id: "tp-link-tl-sg105e",
      name: "TP-Link TL-SG105E 5-Port Gigabit Easy Smart Switch",
      manufacturerId: "tp-link",
      productLineId: "tp-link-easy-smart",
      depthMm: 98,
      weightKg: null,
      wattage: 2.658,
      widthMm: 100,
      heightMm: 25,
      sourceUrl: "https://static.tp-link.com/2018/201804/20180417/Unmanaged%20Pro%20Switches%20Datasheet.pdf",
    },
    {
      // TP-Link datasheet: 158 x 101 x 25mm, 3.552W max.
      id: "tp-link-tl-sg108e",
      name: "TP-Link TL-SG108E 8-Port Gigabit Easy Smart Switch",
      manufacturerId: "tp-link",
      productLineId: "tp-link-easy-smart",
      depthMm: 101,
      weightKg: null,
      wattage: 3.552,
      widthMm: 158,
      heightMm: 25,
      sourceUrl: "https://static.tp-link.com/2018/201804/20180417/Unmanaged%20Pro%20Switches%20Datasheet.pdf",
    },
  ];

  for (const device of realDevices) {
    assertFitsTheFace(device.id, device.widthMm);
    upsertDevice.run({ ...device, uHeight: 1, source: "curated", status: "approved", isKitItem: 0 });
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
