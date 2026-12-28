// Shared domain types — backend is the source of truth for these shapes.
//
// frontend/src/lib/api.ts declares its own matching camelCase `Device`
// interface rather than importing this file directly — a real
// cross-package import would mean the frontend's Docker build needs to
// see backend/src at image-build time, but each service's Docker build
// context is scoped to its own folder, so that isn't viable. Instead,
// the backend's Express routes (routes/devices.ts, via db/devices.ts)
// serialize responses in this exact camelCase shape, so the wire
// contract and both type declarations agree without a build-time
// dependency between the two packages.

export type DeviceSource = "curated" | "community";
export type DeviceStatus = "approved" | "pending";

// What the Catalog groups devices by, ahead of manufacturer. Network gear
// is split in two: switches, and routers & firewalls (gateways, security
// appliances and the other boxes that route). Components are bare drives.
export type DeviceCategory = "pc" | "switch" | "router" | "sbc" | "component" | "misc";

export interface Device {
  id: string;
  name: string;
  manufacturer: string | null;   // the manufacturer's exact name (from the manufacturers table)
  productLine: string | null;    // e.g. "ThinkCentre Tiny"; null when the maker goes straight to products
  uHeight: number;      // rack units
  depthMm: number;
  weightKg: number | null;  // null: the maker doesn't publish one — unpublished, never a 0 placeholder
  wattage: number;       // typical draw, watts
  widthMm: number | null;   // front-face width as the device sits on a shelf; null when unmeasured — needed for faceplate cutouts, not the rack-width standard (that's Shelf.widthMm)
  heightMm: number | null;  // front-face height as the device sits on a shelf (feet included); null when unmeasured — sets the faceplate cutout's height
  source: DeviceSource;   // unused for filtering until v2 (community submissions)
  status: DeviceStatus;   // unused for filtering until v2
  isKitItem: boolean;     // true for leftfootLabs kit parts/accessories
  sourceUrl: string | null; // the spec sheet every number came from; null only for the kit item
  category: DeviceCategory;
  board: BoardMount | null;  // set for a bare board on a carrier plate; null for anything that sits on the tray itself
}

// The side of a board, seen from the front, that its side-facing ports
// are on (a Pi's USB-C and HDMI): the side that gets the cable allowance.
export type CableSide = "left" | "right" | "none";

// How a bare board sits in the rack: on a carrier plate made for its
// layout, ports to the front. The layout's geometry (holes, outline)
// lives with the plate generator in frontend/src/lib/boardLayouts.ts;
// the catalog only names it.
export interface BoardMount {
  layoutId: string;              // one of BOARD_LAYOUT_IDS (db/seed.ts)
  cableSide: CableSide;
  partsAboveMm: number | null;   // tallest part above the board's top surface; null when unmeasured
  partsBelowMm: number | null;   // deepest part below its underside; null when unmeasured
  ports: BoardPorts | null;      // its port cluster, for the faceplate opening; null when unmeasured (no opening)
}

// The connectors on a board's front edge, where they meet the faceplate:
// across the face from the board's centre (right of centre positive, as
// seen from the front), and up from the board's underside. The bare
// extent: the faceplate adds its own clearance.
export interface BoardPorts {
  fromMm: number;
  toMm: number;
  bottomMm: number;
  topMm: number;
}

// A shelf sits between the rack and its devices — the thing that
// physically clips into a 10-inch rack's rails (checked against
// RackProfile below) and carries real depth/weight capacity for
// whatever's placed on it. Not a variant of Device: a shelf doesn't draw
// power or get "organized," it's what other things get organized on.
// widthMm means different things depending on the shelf's real design:
// for a one-piece shelf (the part that mounts and the part that holds
// the device are the same piece), it's that whole part's width. For a
// two-piece design (a separate internal tray plus a distinct faceplate),
// it's specifically the faceplate's width — the faceplate is what
// actually clips into the rails, the tray is an internal fixture that
// doesn't need to be rack-width compliant on its own.
export interface Shelf {
  id: string;
  name: string;
  manufacturer: string | null;
  widthMm: number;
  uHeight: number;
  maxDepthMm: number;
  maxWeightKg: number | null;   // null: several real seed shelves have this unmeasured, not guessed
  usableWidthMm: number | null;   // null: unmeasured for every real seeded shelf so far — the real space for placing devices, bounded by the shelf's "ears," always less than widthMm but not a fixed fraction of it
  isStandard: boolean;   // the leftfootLabs trays: what the Build page offers until someone picks shelves in the Catalog
  isRetired: boolean;    // kept so saved and shared layouts that use it still load, but no longer offered in the Catalog or the Build page
  source: DeviceSource;
  status: DeviceStatus;
}

// Deliberately not a Device with nulled-out fields that don't apply — a
// keystone jack has no depth, weight, or wattage in any way comparable
// to a mini PC or switch. The only thing it shares with a device for
// placement purposes is real width and a need for spacing from whatever
// sits next to it on a shelf's face.
// widthMm/heightMm are the keystone's footprint on the faceplate: the
// whole cage cavity the jack needs (opening, latch room, rear lip), not
// just the 14.5 × 16 jack. A single jack stands upright (15.0 wide ×
// 22.2 tall); a stacked pair is two jacks turned sideways, one above the
// other (22.2 wide × 34.7 tall). The cage's walls are not included —
// they come from the gaps in RackProfile, which differ by neighbour.
// stackCount is how many openings sit in that column (1 or 2).
export interface Keystone {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  stackCount: number;
}

// The universal 10-inch rack standard — one row today, structured as a
// table rather than a constant to future-proof multi-profile support
// even though only 10-inch is in scope for now.
//
// Gaps between items on a shelf's face depend on what sits on each side,
// because they're really the walls of plastic left between openings in
// the printed faceplate (all verified by test prints):
//   device–device      minSpacingMm         4mm   (each device opening has 0.5mm clearance → 3mm wall)
//   device–keystone    deviceKeystoneGapMm  3mm   (2mm cage wall + 0.5mm extra wall + the device's 0.5mm clearance)
//   keystone–keystone  keystoneGapMm        2mm   (2mm cage wall)
//   device–edge        edgeMarginMm         2.5mm
//   keystone–edge      keystoneEdgeMarginMm 1.3mm  (a 1.15mm printed wall — the plate body sits 0.15mm
//                                                   inside the face edge for fit play; the tray's side wall backs it)
export interface RackProfile {
  widthMm: number;
  toleranceMm: number;
  uHeightMm: number;
  minSpacingMm: number;
  edgeMarginMm: number;
  deviceKeystoneGapMm: number;
  keystoneGapMm: number;
  keystoneEdgeMarginMm: number;
  faceplateHeightMm: number;
  faceplateThicknessMm: number;
}

// A device no longer carries its own rack position — it's nested under
// whichever shelf it's placed on, and inherits that shelf's position.
// xPositionMm is unused by anything in this file today: it's added now,
// optional, ahead of a future feature that would need to know exactly
// where on a shelf's face a device sits (for generating a matching
// faceplate cutout) — adding it now avoids a second breaking change to
// this same type later, for the cost of one unused optional field today.
export interface PlacedDeviceOnShelf {
  deviceId: string;
  xPositionMm?: number;
}

// Same unused-for-now treatment as PlacedDeviceOnShelf.xPositionMm above,
// but xPositionMm is required here rather than optional — a keystone has
// no meaning without a real position; there's no equivalent to "a device
// nested under a shelf with an unspecified spot" for something that only
// ever exists to occupy a specific point on the face.
export interface PlacedKeystone {
  keystoneId: string;
  xPositionMm: number;
}

export interface PlacedShelf {
  shelfId: string;
  startU: number;          // bottom rack unit position, 1-indexed
  placedDevices: PlacedDeviceOnShelf[];
  placedKeystones?: PlacedKeystone[];   // optional, unused for now — same reasoning as xPositionMm above, avoids a second breaking change to PlacedShelf once horizontal placement UI exists
}

export interface Layout {
  id: string;             // snapshot link id (nanoid or similar)
  name: string;
  rackSizeU: number;      // total rack units available (5, 8, 10 for now)
  placedShelves: PlacedShelf[];
  createdAt: string;       // ISO timestamp
}

// Result of validating a layout against physical + logical constraints.
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ValidationError {
  deviceId: string;
  kind: "collision" | "exceeds_rack_height" | "exceeds_rack_width" | "depth_exceeds_shelf" | "weight_exceeds_shelf" | "exceeds_shelf_face_width" | "insufficient_ear_clearance" | "insufficient_spacing" | "needs_mounting_grid" | "needs_panel";
  message: string;
}

// Runtime estimate confidence — reflects how the number was actually
// produced, not just whether one exists:
//   "measured"              — load matches one of the three real tested
//                              levels (15%, ~25%, 47%) almost exactly
//   "interpolated"          — load falls between two real tested levels
//   "extrapolated-by-load"  — load falls outside the 15-47% tested range,
//                              using the nearest real curve directly
export type RuntimeEstimateConfidence = "measured" | "interpolated" | "extrapolated-by-load";

// GET /api/power/runtime: how long the measured UPS would hold `watts`.
export interface UpsRuntime {
  watts: number;
  upsWatts: number; // what that UPS is rated for
  seconds: number; // from full down to floorChargePct
  floorChargePct: number; // the lowest charge the tests reached, not empty
  confidence: "measured" | "interpolated" | "extrapolated-by-load";
  // "below" and "above": the draw is outside the tested loads, so `seconds`
  // is the least (below) or the most (above) it would last.
  testedRange: "below" | "inside" | "above";
}

export interface PowerBudget {
  totalWattage: number;
  deviceCount: number;
  // Built from three real discharge tests run against the live UPS
  // (September 2026) rather than a spec-sheet linear estimate — see the
  // discharge curve data and estimator module for the real numbers this
  // is built from. False only for a layout with no real wattage draw
  // (empty, or all-zero-wattage devices), where a runtime estimate isn't
  // a meaningful question to ask in the first place.
  runtimeEstimateAvailable: boolean;
  // Seconds from full charge (100%) down to the lowest charge% actually
  // observed during testing at this (possibly interpolated) load — not a
  // guess at full depletion. Undefined when runtimeEstimateAvailable is
  // false.
  estimatedRuntimeSeconds?: number;
  // What charge% that estimate actually stops at — varies by load, since
  // the three real tests didn't all run down to the same floor (Level 3
  // in particular only reached 68% before being stopped deliberately).
  runtimeEstimateFloorChargePct?: number;
  runtimeEstimateConfidence?: RuntimeEstimateConfidence;
}
