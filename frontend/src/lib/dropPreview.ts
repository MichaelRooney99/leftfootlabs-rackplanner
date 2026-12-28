import { canPlaceHorizontally, snapToGrid } from "./horizontalPlacement";
import { edgeMarginFor, gapBetween, type FaceGaps, type ItemKind } from "./faceGaps";
import { NEEDS_GRID_REASON } from "./boardFootprint";
import { NEEDS_PANEL_REASON } from "./fan";

// One function answers "if I let go right here, what happens?" — used by
// BOTH the live drag highlight (onDragOver) and the real drop handler, so
// the ghost the user sees is guaranteed to be exactly where the item
// lands. Two copies of the snapping math would drift apart eventually.
//
// Three outcomes, matching the two layers that already exist:
//   blocked — the mechanical guard (canPlaceHorizontally) or the
//             past-the-face check would reject the drop outright.
//   warning — the drop is accepted, but validateLayoutClient would flag
//             it in the Issues panel (edge clearance, gaps, overflow).
//   ok      — accepted, and no issue would be raised.
// The warning checks mirror validate.ts's width-fit rules, including its
// "unmeasured width means skip the check, don't guess" stance.
export type DropStatus = "ok" | "warning" | "blocked";

export interface DropPreview {
  xPositionMm: number;
  status: DropStatus;
  reason: string | null;
}

export interface DropPreviewItem {
  kind: ItemKind;
  xPositionMm: number;
  widthMm: number | null;
}

export interface DropPreviewInput {
  rawMm: number;
  gridMm: number;
  faceWidthMm: number; // what's rendered — usable width, or the shelf width as an approximate stand-in
  usableWidthMm: number | null; // the real measured figure, null when unknown
  gaps: FaceGaps; // between items, and from either end — depends on what's on each side
  kind: ItemKind; // the item being dragged
  widthMm: number | null; // the item being dragged — a board's includes its cable allowance
  existingItems: DropPreviewItem[];
  // A bare board or drive over a shelf without the leftfootLabs grid: its plate
  // has nothing to bolt to, so it can't go there at all.
  needsMountingGrid?: boolean;
  // A device over a panel, which has nothing behind it to stand on.
  needsTray?: boolean;
  // A fan over a tray, whose front is in the way behind the faceplate.
  needsPanel?: boolean;
}

// Exact positions where the item just clears something: the left edge,
// the right edge, or a neighbour on either side, each at its own gap.
// A layout that fits with no slack — a stacked keystone pair 1.3mm from
// the edge, then an M920q 3mm after it, ending 2.5mm from the far edge —
// only fits at these exact spots, and they're rarely on the snap grid.
export function clearanceAnchors(input: Omit<DropPreviewInput, "rawMm" | "gridMm" | "faceWidthMm">): number[] {
  const { usableWidthMm, gaps, kind, widthMm, existingItems } = input;
  const anchors = [edgeMarginFor(kind, gaps)];
  if (usableWidthMm !== null && widthMm !== null) anchors.push(usableWidthMm - edgeMarginFor(kind, gaps) - widthMm);
  for (const item of existingItems) {
    const gap = gapBetween(item.kind, kind, gaps);
    if (item.widthMm !== null) anchors.push(item.xPositionMm + item.widthMm + gap); // just right of it
    if (widthMm !== null) anchors.push(item.xPositionMm - gap - widthMm); // just left of it
  }
  // Rounded to 0.01mm so float noise (26.349999…) doesn't leak into saved positions.
  return anchors.filter((a) => a >= 0).map((a) => Math.round(a * 100) / 100).sort((a, b) => a - b);
}

// Grid snapping, except that within half a grid step of an exact
// clearance spot, the spot wins — so a drop near "just clears the
// neighbour" lands exactly there instead of the nearest grid line, which
// can be a fraction of a millimetre too close.
function snapWithAnchors(rawMm: number, gridMm: number, anchors: number[]): number {
  let best: number | null = null;
  for (const a of anchors) {
    if (Math.abs(a - rawMm) <= gridMm / 2 && (best === null || Math.abs(a - rawMm) < Math.abs(best - rawMm))) best = a;
  }
  return best ?? snapToGrid(rawMm, gridMm);
}

export function previewDrop(input: DropPreviewInput): DropPreview {
  const { rawMm, gridMm, faceWidthMm, usableWidthMm, gaps, kind, widthMm, existingItems } = input;
  const x = snapWithAnchors(rawMm, gridMm, clearanceAnchors(input));

  if (input.needsTray) {
    return { xPositionMm: x, status: "blocked", reason: "Needs a tray — a panel has nothing behind it" };
  }
  if (input.needsPanel) {
    return { xPositionMm: x, status: "blocked", reason: NEEDS_PANEL_REASON };
  }
  if (input.needsMountingGrid) {
    return { xPositionMm: x, status: "blocked", reason: NEEDS_GRID_REASON };
  }
  if (x > faceWidthMm) {
    return { xPositionMm: x, status: "blocked", reason: "Past the end of the shelf" };
  }
  if (!canPlaceHorizontally(widthMm, x, existingItems)) {
    return { xPositionMm: x, status: "blocked", reason: "Overlaps an item already here" };
  }

  const endX = widthMm === null ? null : x + widthMm;
  const edgeMargin = edgeMarginFor(kind, gaps);
  // Compared with a 0.001mm allowance: positions are rounded to 0.01mm,
  // and 26.35 + 179 must count as ending exactly at 205.35, not a hair past.
  const EPS = 0.001;

  if (usableWidthMm !== null && endX !== null && endX > usableWidthMm + EPS) {
    return {
      xPositionMm: x,
      status: "blocked", // nothing can make this fit, unlike a gap that's a little tight
      reason: `Won't fit — ends at ${endX}mm, past the ${usableWidthMm}mm usable width`,
    };
  }

  // Left-edge clearance only applies to whichever item ends up leftmost.
  const wouldBeLeftmost = existingItems.every((item) => item.xPositionMm > x);
  if (wouldBeLeftmost && x < edgeMargin - EPS) {
    return { xPositionMm: x, status: "warning", reason: `Needs ${edgeMargin}mm from the left edge` };
  }

  if (usableWidthMm !== null && endX !== null && endX > usableWidthMm - edgeMargin + EPS) {
    return { xPositionMm: x, status: "warning", reason: `Needs ${edgeMargin}mm from the right edge` };
  }

  for (const item of existingItems) {
    const gap = gapBetween(item.kind, kind, gaps);
    // Neighbor on the left: needs ITS width to know where it ends.
    if (item.xPositionMm <= x && item.widthMm !== null && item.xPositionMm + item.widthMm + gap > x + EPS) {
      return { xPositionMm: x, status: "warning", reason: `Needs ${gap}mm from the item to its left` };
    }
    // Neighbor on the right: needs OUR width to know where we end.
    if (item.xPositionMm > x && endX !== null && endX + gap > item.xPositionMm + EPS) {
      return { xPositionMm: x, status: "warning", reason: `Needs ${gap}mm from the item to its right` };
    }
  }

  return { xPositionMm: x, status: "ok", reason: null };
}

// The leftmost spot where the item fits with every gap it needs, or null
// when there isn't one. Exact clearance spots first (just clearing the
// edge or a neighbour), so a tight layout lands where it fits with no
// slack; then the grid. Never a flagged spot: someone may choose to put a
// thing too close, but the planner doesn't choose it for them.
export function firstCleanSpot(input: Omit<DropPreviewInput, "rawMm">): number | null {
  const isClean = (x: number) => previewDrop({ ...input, rawMm: x }).status === "ok";
  const anchor = clearanceAnchors(input).find(isClean);
  if (anchor !== undefined) return anchor;
  for (let x = 0; x <= input.faceWidthMm; x += input.gridMm) if (isClean(x)) return x;
  return null;
}
