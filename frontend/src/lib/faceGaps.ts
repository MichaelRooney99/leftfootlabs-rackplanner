import type { RackProfile } from "./api";

// The gap two neighbours need on a shelf's face is the wall of plastic
// left between their openings in the printed faceplate, so it depends on
// what sits on each side. The numbers live in the rack profile (fetched,
// same source the backend validates against):
//   device–device      minSpacingMm         (each device opening has 0.5mm clearance)
//   device–keystone    deviceKeystoneGapMm  (2mm cage wall + the device's clearance)
//   keystone–keystone  keystoneGapMm        (2mm cage wall)
//   from either end    edgeMarginMm for a device, keystoneEdgeMarginMm for a keystone
// Used by both validateLayoutClient and previewDrop, so the Issues panel
// and the drop highlight can't disagree about a gap.

export type ItemKind = "device" | "keystone";

export type FaceGaps = Pick<
  RackProfile,
  "minSpacingMm" | "edgeMarginMm" | "deviceKeystoneGapMm" | "keystoneGapMm" | "keystoneEdgeMarginMm"
>;

export function gapBetween(a: ItemKind, b: ItemKind, gaps: FaceGaps): number {
  if (a === "device" && b === "device") return gaps.minSpacingMm;
  if (a === "keystone" && b === "keystone") return gaps.keystoneGapMm;
  return gaps.deviceKeystoneGapMm;
}

export function edgeMarginFor(kind: ItemKind, gaps: FaceGaps): number {
  return kind === "keystone" ? gaps.keystoneEdgeMarginMm : gaps.edgeMarginMm;
}
