import { canPlaceHorizontally, snapToGrid } from "./horizontalPlacement";

// One function answers "if I let go right here, what happens?" — used by
// BOTH the live drag highlight (onDragOver) and the real drop handler, so
// the ghost the user sees is guaranteed to be exactly where the item
// lands. Two copies of the snapping math would drift apart eventually.
//
// Three outcomes, matching the two layers that already exist:
//   blocked — the mechanical guard (canPlaceHorizontally) or the
//             past-the-face check would reject the drop outright.
//   warning — the drop is accepted, but validateLayoutClient would flag
//             it in the Issues panel (ear clearance, spacing, overflow).
//   ok      — accepted, and no issue would be raised.
// The warning checks mirror validate.ts's width-fit rules, including its
// "unmeasured width means skip the check, don't guess" stance.
export type DropStatus = "ok" | "warning" | "blocked";

export interface DropPreview {
  xPositionMm: number;
  status: DropStatus;
  reason: string | null;
}

export interface DropPreviewInput {
  rawMm: number;
  gridMm: number;
  faceWidthMm: number; // what's rendered — usable width, or the shelf width as an approximate stand-in
  usableWidthMm: number | null; // the real measured figure, null when unknown
  minSpacingMm: number; // between items
  edgeMarginMm: number; // from either end of the face
  widthMm: number | null; // the item being dragged
  existingItems: { xPositionMm: number; widthMm: number | null }[];
}

export function previewDrop(input: DropPreviewInput): DropPreview {
  const { rawMm, gridMm, faceWidthMm, usableWidthMm, minSpacingMm, edgeMarginMm, widthMm, existingItems } = input;
  const x = snapToGrid(rawMm, gridMm);

  if (x > faceWidthMm) {
    return { xPositionMm: x, status: "blocked", reason: "Past the end of the shelf" };
  }
  if (!canPlaceHorizontally(widthMm, x, existingItems)) {
    return { xPositionMm: x, status: "blocked", reason: "Overlaps an item already here" };
  }

  const endX = widthMm === null ? null : x + widthMm;

  if (usableWidthMm !== null && endX !== null && endX > usableWidthMm) {
    return {
      xPositionMm: x,
      status: "warning",
      reason: `Won't fit — ends at ${endX}mm, past the ${usableWidthMm}mm usable width`,
    };
  }

  // Left-ear clearance only applies to whichever item ends up leftmost.
  const wouldBeLeftmost = existingItems.every((item) => item.xPositionMm > x);
  if (wouldBeLeftmost && x < edgeMarginMm) {
    return { xPositionMm: x, status: "warning", reason: `Needs ${edgeMarginMm}mm from the left edge` };
  }

  if (usableWidthMm !== null && endX !== null && endX > usableWidthMm - edgeMarginMm) {
    return { xPositionMm: x, status: "warning", reason: `Needs ${edgeMarginMm}mm from the right edge` };
  }

  for (const item of existingItems) {
    // Neighbor on the left: needs ITS width to know where it ends.
    if (item.xPositionMm <= x && item.widthMm !== null && item.xPositionMm + item.widthMm + minSpacingMm > x) {
      return { xPositionMm: x, status: "warning", reason: `Needs ${minSpacingMm}mm from the item to its left` };
    }
    // Neighbor on the right: needs OUR width to know where we end.
    if (item.xPositionMm > x && endX !== null && endX + minSpacingMm > item.xPositionMm) {
      return { xPositionMm: x, status: "warning", reason: `Needs ${minSpacingMm}mm from the item to its right` };
    }
  }

  return { xPositionMm: x, status: "ok", reason: null };
}
