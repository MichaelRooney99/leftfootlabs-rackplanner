import type { Keystone, PlacedShelf } from "./api";

// The cable clip: a ring for a bundle of cables that snaps into a keystone
// opening from behind. The plate is cut exactly as it is for a jack, so in
// the catalog it's a keystone with its own name, in the same two sizes: one
// upright opening, or a stacked pair's two sideways ones. A jack can take
// its place later without reprinting the plate.
export const CABLE_CLIP_ID = "keystone-cable-clip";
export const CABLE_CLIP_PAIR_ID = "keystone-cable-clip-pair";
export const isCableClip = (keystoneId: string) => keystoneId === CABLE_CLIP_ID || keystoneId === CABLE_CLIP_PAIR_ID;

export const CABLE_CLIP_DOWNLOAD_PATH = "/downloads/leftfootlabs-keystone-cable-clip.stl";

// The gap a cable is pressed through, picked from test prints of 2.5, 2.8,
// 3.0 and 3.2mm: 2.5 was too tight to load, and 3.2 loose enough that bent
// cables might push back out.
export const CABLE_CLIP_OPENING = 3;
export const CABLE_CLIP_WIDTH = 14.6; // 0.2mm clear of the opening on each side

// Clips to print for one shelf: a pair is two of the same part.
export function cableClipCount(placement: PlacedShelf, keystonesById: Map<string, Keystone>): number {
  return (placement.placedKeystones ?? [])
    .filter((k) => isCableClip(k.keystoneId))
    .reduce((sum, k) => sum + (keystonesById.get(k.keystoneId)?.stackCount ?? 0), 0);
}

// One opening in a plate, in the plate's print coordinates: its centre, the
// axis its latch runs along, and which way along it the latch points.
export interface KeystoneOpening {
  cx: number;
  cy: number;
  axis: "x" | "y";
  latchDir: 1 | -1;
}

// How far along the latch axis a clip sits from the opening's centre, toward
// its latch: its middle, given the room it has.
export const CABLE_CLIP_SEAT = 3.3;

// Where a clip sits in an opening, as a rotation and a move from the clip's
// own file (latch axis, depth, width) to the plate's print coordinates. Row
// by row, ready for a 4×4 matrix. Always a turn, never a mirror image, so
// the foot on its face stays a left foot.
export function clipPose({ cx, cy, axis, latchDir }: KeystoneOpening): number[] {
  const s = latchDir;
  const seat = s * CABLE_CLIP_SEAT;
  const half = CABLE_CLIP_WIDTH / 2;
  return axis === "x"
    ? [s, 0, 0, cx + seat, 0, 0, -s, cy + s * half, 0, 1, 0, 0, 0, 0, 0, 1]
    : [0, 0, s, cx - s * half, s, 0, 0, cy + seat, 0, 1, 0, 0, 0, 0, 0, 1];
}
