// Thin fetch wrapper — no facade/adapter layer needed here the way the
// capstone's services/ does, because there's only ever one backend
// (the Rack Planner's own Express API), not several heterogeneous
// monitoring sources to normalize between. That's the whole reason the
// capstone needed a facade pattern and this doesn't — different problem
// shape, not a dropped convention.

const API_BASE = import.meta.env.VITE_API_BASE ?? "/api";

// Matches backend/src/types/index.ts's Device shape field-for-field.
// Deliberately a separate declaration, not a cross-package import — the
// frontend's Docker build context is scoped to its own folder, so it
// can't see backend/src at build time. What actually matters is that the
// backend serializes its responses in this exact shape, so this stays in
// sync with the real wire format even though it's a plain duplicate —
// a small, visible surface to keep in sync by hand, not a hidden one.
export interface Device {
  id: string;
  name: string;
  manufacturer: string | null; // exact manufacturer name
  productLine: string | null; // e.g. "ThinkCentre Tiny"; null when the maker goes straight to products
  uHeight: number;
  depthMm: number;
  weightKg: number | null; // null: the maker doesn't publish one
  wattage: number;
  widthMm: number | null;
  heightMm: number | null; // front-face height as it sits (feet included) — sets the faceplate cutout
  source: "curated" | "community";
  status: "approved" | "pending";
  isKitItem: boolean;
  sourceUrl: string | null; // the spec sheet every number came from; null only for the kit item
  category: DeviceCategory; // what the Catalog groups by, ahead of manufacturer
  board: BoardMount | null; // set for a bare board that sits on a carrier plate; null for anything that sits on the tray itself
}

export type DeviceCategory = "pc" | "switch" | "router" | "sbc" | "component" | "misc";

// How a bare board sits in the rack. Matches backend/src/types/index.ts.
export interface BoardMount {
  layoutId: string; // a layout in lib/boardLayouts.ts: the plate it screws to
  cableSide: "left" | "right" | "none"; // the side, seen from the front, with its side-facing ports (a Pi's USB-C and HDMI); gets the cable allowance
  partsAboveMm: number | null; // tallest part above the board's top surface; null when unmeasured
  partsBelowMm: number | null; // deepest part below its underside; null when unmeasured
  ports: BoardPorts | null; // its port cluster, for the faceplate opening; null when unmeasured (no opening)
}

// The connectors on a board's front edge: across the face from the
// board's centre (right of centre positive, seen from the front), and up
// from the board's underside. The faceplate adds its own clearance.
export interface BoardPorts {
  fromMm: number;
  toMm: number;
  bottomMm: number;
  topMm: number;
}

export async function fetchDevices(): Promise<Device[]> {
  const res = await fetch(`${API_BASE}/devices`);
  if (!res.ok) throw new Error(`Failed to fetch devices: ${res.status}`);
  return res.json();
}

// Matches backend/src/types/index.ts's Shelf shape field-for-field — same
// deliberate-duplicate reasoning as Device above.
export interface Shelf {
  id: string;
  name: string;
  manufacturer: string | null;
  widthMm: number;
  uHeight: number;
  maxDepthMm: number;
  maxWeightKg: number | null;
  usableWidthMm: number | null;
  isStandard: boolean; // the leftfootLabs trays: offered on the Build page until shelves are picked in the Catalog
  isRetired: boolean; // still returned so layouts that use it load, but not offered anywhere
  source: "curated" | "community";
  status: "approved" | "pending";
}

export async function fetchShelves(): Promise<Shelf[]> {
  const res = await fetch(`${API_BASE}/shelves`);
  if (!res.ok) throw new Error(`Failed to fetch shelves: ${res.status}`);
  return res.json();
}

// Matches backend/src/types/index.ts's Keystone shape. Not a Device with
// nulled-out fields — a keystone jack has no depth, weight, or wattage
// in any way comparable to a mini PC or switch, only a real width and
// height, both required (never null) since the standard itself
// guarantees the value regardless of connector type.
// widthMm/heightMm are the keystone's footprint on the faceplate — the
// cage cavity the jack needs, not the bare 14.5 × 16 jack: a single jack
// stands upright (15.0 × 22.2); a stacked pair is two jacks sideways, one
// above the other (22.2 × 34.7). stackCount is how many (1 or 2).
export interface Keystone {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  stackCount: number;
}

export async function fetchKeystones(): Promise<Keystone[]> {
  const res = await fetch(`${API_BASE}/keystones`);
  if (!res.ok) throw new Error(`Failed to fetch keystones: ${res.status}`);
  return res.json();
}

// Matches backend/src/types/index.ts's RackProfile shape field-for-field.
// Fetched (not hardcoded) specifically so a future real-time client-side
// validation pre-check reads the same source of truth the backend's
// validateLayout does, rather than a second copy of 254/2/44.45 that
// could silently drift from the real seeded value.
export interface RackProfile {
  widthMm: number;
  toleranceMm: number;
  uHeightMm: number;
  minSpacingMm: number; // between two devices
  edgeMarginMm: number; // between a device and either end of the face
  deviceKeystoneGapMm: number; // between a device and a keystone
  keystoneGapMm: number; // between two keystones
  keystoneEdgeMarginMm: number; // between a keystone and either end of the face
  faceplateHeightMm: number;
  faceplateThicknessMm: number;
}

export async function fetchRackProfile(): Promise<RackProfile> {
  const res = await fetch(`${API_BASE}/rack-profile`);
  if (!res.ok) throw new Error(`Failed to fetch rack profile: ${res.status}`);
  return res.json();
}

// Matches backend/src/types/index.ts's shape field-for-field. This is the
// elevation's own state shape, not just a save-time payload — a layout
// being built client-side literally is a PlacedShelf[] under construction.
export interface PlacedDeviceOnShelf {
  deviceId: string;
  xPositionMm?: number;
}

// Required here, unlike PlacedDeviceOnShelf.xPositionMm — a keystone has
// no meaning without a real position, there's no equivalent "nested
// under a shelf with an unspecified spot" state for it.
export interface PlacedKeystone {
  keystoneId: string;
  xPositionMm: number;
}

export interface PlacedShelf {
  shelfId: string;
  startU: number;
  placedDevices: PlacedDeviceOnShelf[];
  placedKeystones?: PlacedKeystone[];
}

// Matches backend/src/types/index.ts's ValidationError/ValidationResult
// exactly, including the same awkward-but-documented overload: deviceId
// sometimes holds a shelf id (collision/height/width checks are shelf-
// level), and only genuinely holds a device id for the two capacity
// checks. Kept identical to the server's shape on purpose — the client
// pre-check and the server's real 422 response need to be directly
// comparable, not two different error shapes reconciled ad hoc.
export interface ValidationError {
  deviceId: string;
  kind: "collision" | "exceeds_rack_height" | "exceeds_rack_width" | "depth_exceeds_shelf" | "weight_exceeds_shelf" | "exceeds_shelf_face_width" | "insufficient_ear_clearance" | "insufficient_spacing" | "needs_mounting_grid" | "needs_panel";
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

// Matches backend/src/types/index.ts's Layout shape field-for-field.
export interface Layout {
  id: string;
  name: string;
  rackSizeU: number;
  placedShelves: PlacedShelf[];
  createdAt: string;
}

// A real, typed failure for the one case that isn't just "the network
// failed" — the server rejected the layout on its own validation, and
// the caller needs the real ValidationResult it returned, not just a
// generic error message. This is the "server as final authority" half
// of the save flow: the client-side pre-check in lib/validate.ts is UX
// only, this is what actually happens when someone clicks save anyway
// despite a pre-check warning, or in the (should be impossible, per the
// parity check) case the two ever disagreed.
export class LayoutValidationError extends Error {
  constructor(public validation: ValidationResult) {
    super("Layout failed server-side validation");
  }
}

export async function createLayout(name: string, rackSizeU: number, placedShelves: PlacedShelf[]): Promise<{ id: string }> {
  const res = await fetch(`${API_BASE}/layouts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, rackSizeU, placedShelves }),
  });

  if (res.status === 422) {
    const body = await res.json();
    throw new LayoutValidationError(body.validation);
  }
  if (!res.ok) throw new Error(`Failed to save layout: ${res.status}`);
  return res.json();
}

export async function fetchLayout(id: string): Promise<Layout> {
  const res = await fetch(`${API_BASE}/layouts/${id}`);
  if (res.status === 404) throw new Error("Layout not found — the link may be wrong, or the layout may no longer exist.");
  if (!res.ok) throw new Error(`Failed to fetch layout: ${res.status}`);
  return res.json();
}

// Matches backend/src/types/index.ts's UpsRuntime.
export interface UpsRuntime {
  watts: number;
  upsWatts: number; // what the measured UPS is rated for
  seconds: number; // from full down to floorChargePct
  floorChargePct: number; // the lowest charge the tests reached, not empty
  confidence: "measured" | "interpolated" | "extrapolated-by-load";
  testedRange: "below" | "inside" | "above"; // outside it, `seconds` is a limit
}

export async function fetchUpsRuntime(watts: number, signal?: AbortSignal): Promise<UpsRuntime> {
  const res = await fetch(`${API_BASE}/power/runtime?watts=${watts}`, { signal });
  if (!res.ok) throw new Error(`Failed to fetch UPS runtime: ${res.status}`);
  return res.json();
}
