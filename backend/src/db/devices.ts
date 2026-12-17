import { db } from "./index.js";
import type { Device } from "../types/index.js";

// Single place raw SQLite rows (snake_case) become the shared Device type
// (camelCase). Both routes/devices.ts and validate.ts go through this now
// instead of each doing their own row -> Device mapping — validate.ts
// used to have its own private getDevice() that duplicated this exact
// logic, and routes/devices.ts used to skip the mapping entirely and
// return raw rows straight off the DB. One mapping, two real consumers.
function rowToDevice(row: any): Device {
  return {
    id: row.id,
    name: row.name,
    manufacturer: row.manufacturer_name ?? null,
    productLine: row.product_line_name ?? null,
    uHeight: row.u_height,
    depthMm: row.depth_mm,
    weightKg: row.weight_kg,
    wattage: row.wattage,
    widthMm: row.width_mm,
    heightMm: row.height_mm,
    source: row.source,
    status: row.status,
    isKitItem: !!row.is_kit_item,
    sourceUrl: row.source_url ?? null,
    category: row.category,
    board: row.board_layout_id
      ? {
          layoutId: row.board_layout_id,
          cableSide: row.cable_side,
          partsAboveMm: row.parts_above_mm,
          partsBelowMm: row.parts_below_mm,
          ports:
            row.ports_from_mm === null
              ? null
              : { fromMm: row.ports_from_mm, toMm: row.ports_to_mm, bottomMm: row.ports_bottom_mm, topMm: row.ports_top_mm },
        }
      : null,
  };
}

// Devices with their manufacturer's and product line's names joined in —
// the API keeps returning `manufacturer` as a name, the same as before the
// hierarchy existed, so nothing downstream needs to know about the tables.
const SELECT_DEVICES = `
  SELECT d.*, m.name AS manufacturer_name, pl.name AS product_line_name
  FROM devices d
  LEFT JOIN manufacturers m ON m.id = d.manufacturer_id
  LEFT JOIN product_lines pl ON pl.id = d.product_line_id
`;

export function getDevice(deviceId: string): Device | undefined {
  const row = db.prepare(`${SELECT_DEVICES} WHERE d.id = ?`).get(deviceId) as any;
  if (!row) return undefined;
  return rowToDevice(row);
}

// v0.5: only approved/curated devices are ever returned — source/status
// filtering is unused for now, but the columns already exist so v2's
// community-submission moderation queue doesn't need a migration.
export function getAllApprovedDevices(): Device[] {
  const rows = db
    .prepare(`${SELECT_DEVICES} WHERE d.status = 'approved' ORDER BY d.name`)
    .all() as any[];
  return rows.map(rowToDevice);
}

// Bare boards are seeded as pending until the planner can place them and
// cut their faceplate openings. A local copy can show them anyway, to
// build and try that work, by starting the server with
// RACKPLANNER_SHOW_PENDING_BOARDS=1. Never set on the live site.
export function showPendingBoards(): boolean {
  return process.env.RACKPLANNER_SHOW_PENDING_BOARDS === "1";
}

// What the Catalog offers: approved devices, plus the pending boards when
// a local copy has asked for them.
export function getCatalogDevices(): Device[] {
  if (!showPendingBoards()) return getAllApprovedDevices();
  const rows = db
    .prepare(
      `${SELECT_DEVICES} WHERE d.status = 'approved' OR (d.status = 'pending' AND d.board_layout_id IS NOT NULL) ORDER BY d.name`
    )
    .all() as any[];
  return rows.map(rowToDevice);
}

// A device a layout may use: anything the Catalog would offer. A pending
// board is "not in the library" on the live site, even by its id.
export function getPlaceableDevice(deviceId: string): Device | undefined {
  const device = getDevice(deviceId);
  if (!device) return undefined;
  if (device.status === "approved") return device;
  return device.board && showPendingBoards() ? device : undefined;
}
