import type { PlacedShelf } from "./api";

// The keystone blank: a cover that snaps into an opening nothing uses yet.
// It's the cable clip without its ring, so the plate is cut exactly as it is
// for a jack, and a jack can take its place without reprinting the plate.
// Drawn in scripts/keystoneClip.ts, beside the clip.
export const KEYSTONE_BLANK_ID = "keystone-blank";
export const isKeystoneBlank = (keystoneId: string) => keystoneId === KEYSTONE_BLANK_ID;

export const KEYSTONE_BLANK_DOWNLOAD_PATH = "/downloads/leftfootlabs-keystone-blank.stl";

// Blanks to print for one shelf.
export const keystoneBlankCount = (placement: PlacedShelf): number =>
  (placement.placedKeystones ?? []).filter((k) => isKeystoneBlank(k.keystoneId)).length;
