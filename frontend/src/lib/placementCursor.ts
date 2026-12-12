// The non-drag way to place and move items: pick an item up with a click
// or Enter, aim a cursor along the shelves, put it down with a click or
// Enter. This file is only the cursor's movement rules — pure, so they're
// tested directly. Whether a spot is allowed is still previewDrop's job;
// the cursor just says where you're aiming, the same way the mouse does
// during a drag.
//
// Why one pattern for both clicks and keys: WCAG 2.2 asks for two
// separate things here. 2.5.7 (Dragging Movements) wants a single-click
// alternative to every drag; 2.1.1 (Keyboard) wants everything operable
// from a keyboard. Keyboard support alone wouldn't satisfy 2.5.7, and
// click-to-place alone wouldn't satisfy 2.1.1. A pick-up/put-down mode
// that accepts either input covers both with one piece of state.

export const FINE_STEP_MM = 2; // matches the drag snap grid
export const COARSE_STEP_MM = 10;

export interface PlacementCursor {
  startU: number;
  xMm: number;
}

export interface CursorShelf {
  startU: number;
  faceWidthMm: number;
}

export type CursorKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";

// Furthest a cursor may go: the face's last grid step. Beyond it every
// drop would be refused anyway, so there's nothing useful to aim at.
function maxXFor(shelf: CursorShelf): number {
  return Math.floor(shelf.faceWidthMm / FINE_STEP_MM) * FINE_STEP_MM;
}

function clampTo(shelf: CursorShelf, xMm: number): number {
  return Math.min(Math.max(xMm, 0), maxXFor(shelf));
}

// Where the cursor starts when something is picked up:
// - moving an item already placed → exactly where it sits now, so the
//   first arrow press nudges it rather than teleporting it;
// - a new part → the topmost shelf (the first one you see), at the
//   rack's minimum ear clearance, the leftmost spot that won't be
//   flagged for crowding the ear.
// Returns null when no shelf is placed yet — there's nowhere to aim.
export function initialCursor(
  shelves: CursorShelf[],
  from: { startU: number; xPositionMm: number } | null,
  startXMm: number
): PlacementCursor | null {
  if (shelves.length === 0) return null;

  const source = from ? shelves.find((s) => s.startU === from.startU) : undefined;
  if (from && source) return { startU: source.startU, xMm: clampTo(source, from.xPositionMm) };

  const topmost = shelves.reduce((top, s) => (s.startU > top.startU ? s : top));
  return { startU: topmost.startU, xMm: clampTo(topmost, startXMm) };
}

// ←/→ move along the current shelf; ↑/↓ jump to the next shelf above or
// below, keeping the same position (clamped if that shelf is narrower).
// "Above" means a higher U — U1 is the bottom of a physical rack. At the
// top or bottom shelf, ↑/↓ simply do nothing rather than wrapping, since
// wrapping from the top shelf to the bottom one would be disorienting
// when you can't see the jump.
export function moveCursor(
  cursor: PlacementCursor,
  key: CursorKey,
  coarse: boolean,
  shelves: CursorShelf[]
): PlacementCursor {
  const current = shelves.find((s) => s.startU === cursor.startU);
  if (!current) return cursor;

  const step = coarse ? COARSE_STEP_MM : FINE_STEP_MM;

  if (key === "ArrowLeft" || key === "ArrowRight") {
    const delta = key === "ArrowLeft" ? -step : step;
    return { startU: current.startU, xMm: clampTo(current, cursor.xMm + delta) };
  }

  const ordered = [...shelves].sort((a, b) => a.startU - b.startU);
  const index = ordered.findIndex((s) => s.startU === current.startU);
  const next = key === "ArrowUp" ? ordered[index + 1] : ordered[index - 1];
  if (!next) return cursor;
  return { startU: next.startU, xMm: clampTo(next, cursor.xMm) };
}
