// Cable windows: openings in a faceplate or panel for cables running front
// to back. All three are the same size and differ in what's inside:
//
//   empty   nothing, for cables or plugs too big for the other two
//   clip    a ring for a bundle of thin cables, with a slot for two thick
//           ones on each side
//   comb    a slot for each cable or two, thin along the top, thick along
//           the bottom
//
// The sizes come from test prints with real cables: 3.8mm patch cables, and
// 5.3 and 5.5mm Ethernet. In both, the middle stays open so a cable can go
// through plug first and then drop into its place.
//
// Everything is flat, 5mm deep and flush with the plate's back, so it prints
// face down with no supports. The shapes here are the AIR, drawn as seen from
// the front, x right and y up from the window's bottom left corner.

export type CableWindowKind = "empty" | "clip" | "comb";
export type Point = [number, number];

const KIND_BY_ID: Record<string, CableWindowKind> = {
  "cable-window-empty": "empty",
  "cable-window-clip": "clip",
  "cable-window-comb": "comb",
};
export const CABLE_WINDOW_IDS = Object.keys(KIND_BY_ID);
export const cableWindowKind = (id: string): CableWindowKind | null => KIND_BY_ID[id] ?? null;
export const isCableWindow = (id: string) => cableWindowKind(id) !== null;

export const WINDOW_WIDTH = 37; // five thick slots
export const WINDOW_HEIGHT = 34.7; // leaves 3.5mm above and below on a faceplate
// In the catalog a window is 0.5mm wider on each side than its opening. With
// the 2mm gap every cabling part keeps, that leaves 3mm between two windows.
export const WINDOW_SIDE_MARGIN = 0.5;
export const WINDOW_FOOTPRINT = WINDOW_WIDTH + 2 * WINDOW_SIDE_MARGIN;

// A slot holds two cables, one behind the other, each in a round seat. The
// neck is what a cable is pressed through: 3.0mm holds a 3.8mm cable and
// 4.75mm holds 5.3 and 5.5mm ones (4.5 and 5.0 were tried beside it).
interface Slot {
  seat: number; // diameter
  neck: number;
  pitch: number; // from one slot to the next
}
export const THIN_SLOT: Slot = { seat: 4, neck: 3, pitch: 5 };
export const THICK_SLOT: Slot = { seat: 5.8, neck: 4.75, pitch: 7.2 };
const MOUTH = 0.9; // the teeth run this far past the outer seat's narrowest point
const TOOTH_ROUND = 0.3;

// The ring: the snap-in cable clip's 3mm opening, on a smaller ring that
// leaves room for the slots. Its wall is thicker than the clip's 2mm because
// it's 5mm deep, not 14.6.
export const RING_RADIUS = 8; // inside
export const RING_WALL = 2.25;
export const RING_OPENING = 3;
const RING_BASE = 3.2; // solid up to here between the slots and the ring
const LIP_REACH = 2.5;
const SIDE_TOOTH = 1.4; // the tooth between a side slot and the ring

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;

function arc(cx: number, cy: number, r: number, from: number, to: number): Point[] {
  const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 10));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = rad(from + ((to - from) * i) / steps);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

const half = ({ seat, neck }: Slot) => Math.sqrt((seat / 2) ** 2 - (neck / 2) ** 2); // a seat's centre to its neck
export const slotDepth = (slot: Slot) => 1.5 * slot.seat + half(slot) + MOUTH;

// Down into a slot and back out, left to right, with y up from its floor.
function slotPath(cx: number, slot: Slot): Point[] {
  const r = slot.seat / 2;
  const top = slotDepth(slot);
  const pinch = deg(Math.acos(slot.neck / slot.seat));
  const [left, right] = [cx - slot.neck / 2, cx + slot.neck / 2];
  return [
    ...arc(left - TOOTH_ROUND, top - TOOTH_ROUND, TOOTH_ROUND, 90, 0),
    ...arc(cx, 3 * r, r, 180 - pinch, 180 + pinch),
    ...arc(cx, r, r, 180 - pinch, 360 + pinch),
    ...arc(cx, 3 * r, r, -pinch, pinch),
    ...arc(right + TOOTH_ROUND, top - TOOTH_ROUND, TOOTH_ROUND, 180, 90),
  ];
}

const slotRow = (slot: Slot): Point[] => {
  const count = Math.floor(WINDOW_WIDTH / slot.pitch);
  return Array.from({ length: count }, (_, i) => WINDOW_WIDTH / 2 + slot.pitch * (i - (count - 1) / 2)).flatMap((x) => slotPath(x, slot));
};

function combAir(): Point[] {
  const bottom: Point[] = [[0, slotDepth(THICK_SLOT)], ...slotRow(THICK_SLOT), [WINDOW_WIDTH, slotDepth(THICK_SLOT)]];
  const top: Point[] = [[0, slotDepth(THIN_SLOT)], ...slotRow(THIN_SLOT), [WINDOW_WIDTH, slotDepth(THIN_SLOT)]];
  return [...bottom, ...top.reverse().map(([x, y]): Point => [x, WINDOW_HEIGHT - y])];
}

function clipAir(): Point[] {
  const cx = WINDOW_WIDTH / 2;
  const cy = RING_RADIUS;
  const outer = RING_RADIUS + RING_WALL;
  const top = slotDepth(THICK_SLOT);
  const toothEdge = THICK_SLOT.seat + SIDE_TOOTH;
  const angleOf = ([x, y]: Point) => deg(Math.atan2(y - cy, x - cx));

  // A lip: a rounded bar running up and out at 45° from the ring's end.
  // (px, py) is its lower end's centre, on the middle of the ring's wall.
  const r = RING_WALL / 2;
  const px = cx - RING_OPENING / 2 - r;
  const py = cy + Math.sqrt((RING_RADIUS + r) ** 2 - (px - cx) ** 2);
  // Where one of the lip's two sides leaves the ring's outside.
  const leaves = (side: 1 | -1): Point => {
    const [x, y] = [px + (side * r) / Math.SQRT2 - cx, py + (side * r) / Math.SQRT2 - cy];
    const b = (y - x) / Math.SQRT2;
    const t = -b + Math.sqrt(b * b - (x * x + y * y - outer * outer));
    return [cx + x - t / Math.SQRT2, cy + y + t / Math.SQRT2];
  };
  const [under, over] = [leaves(-1), leaves(1)];
  const base = 180 + deg(Math.asin((cy - RING_BASE) / outer));

  const left: Point[] = [
    [0, top],
    ...slotPath(THICK_SLOT.seat / 2, THICK_SLOT),
    ...arc(toothEdge - TOOTH_ROUND, top - TOOTH_ROUND, TOOTH_ROUND, 90, 0),
    [toothEdge, RING_BASE],
    ...arc(cx, cy, outer, base, angleOf(under)),
    ...arc(px - LIP_REACH, py + LIP_REACH, r, 225, 45),
    ...arc(cx, cy, outer, angleOf(over), 90 + deg(Math.asin(RING_OPENING / 2 / outer))),
    ...arc(cx, cy, RING_RADIUS, 90 + deg(Math.asin(RING_OPENING / 2 / RING_RADIUS)), 270),
  ];
  const right = left.slice(0, -1).reverse().map(([x, y]): Point => [WINDOW_WIDTH - x, y]);
  return [...left, ...right, [WINDOW_WIDTH, WINDOW_HEIGHT], [0, WINDOW_HEIGHT]];
}

// The opening's outline, counterclockwise.
export function windowAir(kind: CableWindowKind): Point[] {
  if (kind === "comb") return combAir();
  if (kind === "clip") return clipAir();
  return [[0, 0], [WINDOW_WIDTH, 0], [WINDOW_WIDTH, WINDOW_HEIGHT], [0, WINDOW_HEIGHT]];
}
