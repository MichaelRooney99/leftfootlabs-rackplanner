import { primitives, booleans, extrusions, geometries, hulls, transforms } from "@jscad/modeling";
import { serialize } from "@jscad/stl-serializer";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import type { Device, Keystone, PlacedShelf, Shelf } from "./api";
import { boardOffsetInFootprint, boardUndersideOnFaceplate } from "./boardFootprint";
import { type KeystoneOpening } from "./cableClip";
import { cableWindowKind, WINDOW_HEIGHT, WINDOW_SIDE_MARGIN, WINDOW_WIDTH, windowAir, type CableWindowKind } from "./cableWindow";
import { boardLayoutById } from "./boardLayouts";
import { driveMountOf } from "./drives";
import { FAN_FOOTPRINT, FAN_GUARD_BAR, FAN_GUARD_RING, FAN_GUARD_THICKNESS, FAN_HOLE_DIAMETER, FAN_HOLE_SPACING, FAN_OPENING, isFan } from "./fan";
import { DEVICE_LIFT, FACE_WIDTH, FACEPLATE_HEIGHT, FACEPLATE_KEY_HEIGHT, FACEPLATE_KEY_REACH, FACEPLATE_TAB_BACK_FILL, FACEPLATE_THICKNESS, FIT_CLEARANCE, KEY_CLEARANCE, TAB_REACH, TAB_THICKNESS } from "./trayFit";

// The faceplate: a 5mm plate that drops into the slots at the front of the
// leftfootLabs tray. Every fit number comes from trayFit.ts, the same
// file the tray's slots are cut from, so the two can't drift apart.
//
// Cutouts: every keystone and cable window, every device with a measured front face
// (width and height), and every bare board with a measured port cluster.
// A device or board with those unmeasured gets no cutout — guessing one
// would ship a confident-looking part cut to invented numbers.
//
// Keystones sit in a CAGE: a 10mm-deep block behind the plate, only
// around them. A keystone jack is held at two depths — its latch hooks
// behind a 1.7mm front panel and its back end rests behind a rear lip at
// 10mm — so it can't rock. The profile was settled over ten test prints
// against real CAT6A jacks:
// the bare opening rocked, a square rear lip snapped, a 45° ramp alone
// let jacks pop out, and a ramp ending in a 0.4mm flat land held.
//
// Printed FRONT FACE DOWN, so every cavity grows upward and nothing
// bridges. The output is in that print orientation: z = 0 is the front
// face (on the bed), z grows toward the back, and the plate is upside
// down (y = 0 is its top edge) — a 180° turn about X, a proper rotation,
// so the part isn't mirrored. The tabs at the back of the plate then sit
// 3mm above the bed and need supports ("on build plate only").
//
// Top view, one end (front at the bottom):
//            ┌──┐ cage, 10mm deep — keystones only
//   tab ▬▬▬▬▬┤  │
//       ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬ 5mm plate
//   front face (on the bed)

// ── Keystone opening, by depth from the front face ──────────────────
// The two ends differ. The front opening is square at one and slopes at the
// other, and the jack's flexible latch goes in the SLOPED end. The other way
// round a jack sits too low, and the plate covers part of its port. (Tried in
// print, 2026-12-25, with an HDMI coupler.) So the sloped end goes on top.
//
// The latch axis is the jack's long direction: vertical for an upright
// single, horizontal for a stacked pair turned sideways.
export const FRONT_CHAMFER = 0.5; // the front face's top and bottom edges
export const KEYSTONE_OPENING_LATCH = 16.4; // front opening along the latch axis
export const KEYSTONE_OPENING_SHORT = 15.0; // across it — straight the full cage depth, guiding the jack
export const KEYSTONE_PANEL = 1.7; // front panel the jack hooks behind
export const KEYSTONE_SLOPE = 2.95; // the sloped end widens this much across the panel, so the jack can rotate in
export const KEYSTONE_CAVITY_SLOPED = 1.7; // cavity behind the panel, sloped end
export const KEYSTONE_CAVITY_SQUARE = 1.15; // cavity behind the panel, square end — room for the fixed hook
export const KEYSTONE_CAGE_DEPTH = 10; // back face of the rear lips; the jack catches here — 11 left it 1mm recessed
export const KEYSTONE_REAR_LIP_START = 8.55; // square-end rear lip starts ramping in here
export const KEYSTONE_REAR_LIP_LAND = 0.4; // flat land at the back of the square-end lip — what actually holds the jack
export const KEYSTONE_STACK_GAP = 4.7; // between the two openings of a stacked pair
export const KEYSTONE_CAGE_WALL = 2; // cage wall around the cavities (shared between neighbouring keystones)
// Along the latch axis, the cavity spans 2.95 + 1.7 + 16.4 + 1.15 = 22.2mm
// — the keystone's footprint, as seeded in the catalog.
const SLOPED_END_SPAN = KEYSTONE_SLOPE + KEYSTONE_CAVITY_SLOPED; // footprint edge → front opening, sloped end
const SLOPED_STEP = KEYSTONE_CAVITY_SLOPED; // sloped-end rear lip: steps in by the cavity's extra width, 45°
const SQUARE_STEP = KEYSTONE_CAVITY_SQUARE; // square-end rear lip: back to the front opening's edge

// A device's opening is its front face plus this all round. It started at
// 1mm, copied from a real M920q mount (a 181mm opening for the 179mm PC),
// but a printed faceplate showed that's more play than needed — a dime
// (1.35mm) slid into the gap beside the PC. 0.5mm leaves 1mm of total
// play; the freed space went into thicker walls between openings rather
// than tighter gaps.
export const DEVICE_CUTOUT_CLEARANCE = 0.5;
// Solid plate kept below and above every device opening, so the faceplate
// stays one closed frame instead of splitting into an open-bottomed U.
// The device rests on the tray's grid bosses, 3mm above the floor the
// plate stands on, so the bottom strip sits below the device entirely.
export const DEVICE_CUTOUT_BOTTOM_STRIP = 2;
// 3mm at the top: with devices lifted onto the bosses, a 1-litre PC's
// opening reaches this strip, and the 2mm strip left a visible gap above
// a real M920q's face (its front sits a little lower than Lenovo's 37mm
// overall height). An opening now ends at most 38.7mm up the plate.
export const DEVICE_CUTOUT_TOP_STRIP = 3;

// Boxes are given in "design" coordinates — x along the face from its left
// edge (as seen from the front), y up from the plate's bottom edge, d the
// depth behind the front face — and placed straight into print
// coordinates (y flipped, d → z). Hulls of these boxes keep their slopes.
export function makeBox(height: number) {
  return (x0: number, x1: number, y0: number, y1: number, d0: number, d1: number): Geom3 =>
    primitives.cuboid({
      size: [x1 - x0, y1 - y0, d1 - d0],
      center: [(x0 + x1) / 2, height - (y0 + y1) / 2, (d0 + d1) / 2],
    });
}

type Box = ReturnType<typeof makeBox>;

// A 45° wedge the full height of the plate: a right-triangle prism with
// its square corner at (edgeX, depth), its slope running from the front
// face at edgeX to `depth` behind it and `depth` outward along X (dir −1
// for the left end, +1 for the right). Y here is the model's, 0 to height.
function wedge(edgeX: number, dir: 1 | -1, depth: number, height: number): Geom3 {
  const tip = edgeX + dir * depth;
  const points: [number, number, number][] = [
    [edgeX, 0, 0], [edgeX, 0, depth], [tip, 0, depth],
    [edgeX, height, 0], [edgeX, height, depth], [tip, height, depth],
  ];
  // Wound outward for the left end; mirrored, the right end reverses them.
  const faces = [[0, 1, 2], [3, 5, 4], [0, 3, 4, 1], [1, 4, 5, 2], [2, 5, 3, 0]];
  return primitives.polyhedron({ points, faces: dir === -1 ? faces : faces.map((f) => [...f].reverse()) });
}

// One keystone opening's full cut, cage cavity included. (cx, cy) is the
// centre of the front opening. The latch axis runs along x ("x") or y
// ("y"); latchDir says which way along it the latch, so the sloped
// end, points.
function keystoneCut(box: Box, cx: number, cy: number, axis: "x" | "y", latchDir: 1 | -1): Geom3 {
  const s = KEYSTONE_OPENING_SHORT / 2;
  // a0..a1 run along the latch axis from the opening's centre, + toward
  // the square end; sHalf is the half-width across it.
  const r = (a0: number, a1: number, d0: number, d1: number, sHalf = s): Geom3 => {
    const [lo, hi] = latchDir < 0 ? [a0, a1] : [-a1, -a0];
    return axis === "x" ? box(cx + lo, cx + hi, cy - sHalf, cy + sHalf, d0, d1) : box(cx - sHalf, cx + sHalf, cy + lo, cy + hi, d0, d1);
  };
  const h = KEYSTONE_OPENING_LATCH / 2;
  const slopedEdge = -h - SLOPED_END_SPAN;
  const squareEdge = h + KEYSTONE_CAVITY_SQUARE;
  const cage = KEYSTONE_CAGE_DEPTH;
  const panel = KEYSTONE_PANEL;
  return booleans.union(
    // Front panel: square at the square end; the sloped end ramps out across
    // it. The slope runs from 1mm in front of the face (the cutter's
    // overcut) to the back of the panel, exactly as on the coupons that
    // printed and passed — which makes the sloped end 1.09mm wider at the
    // face itself (17.5mm along the latch axis there, not 16.4).
    hulls.hull(r(-h, h, -1, 0), r(-h - KEYSTONE_SLOPE, h, panel - 0.001, panel)),
    // Cavity behind the panel, full width up to where the sloped-end ramp starts…
    r(slopedEdge, squareEdge, panel, cage - SLOPED_STEP),
    // …and on the square side up to its own ramp.
    r(0, squareEdge, panel, KEYSTONE_REAR_LIP_START - 0.3),
    // Sloped-end rear lip: a 45° ramp ending at the back face. Widened by
    // 0.002mm across the latch axis so its side walls don't share a plane
    // with the square-side cuts (coplanar cut walls leave open edges).
    hulls.hull(
      r(slopedEdge, 0, cage - SLOPED_STEP - 0.001, cage - SLOPED_STEP, s + 0.002),
      r(slopedEdge + SLOPED_STEP, 0, cage, cage + 1, s + 0.002)
    ),
    // Square-end rear lip: a steeper ramp, then a flat land to the back face.
    hulls.hull(
      r(0, squareEdge, KEYSTONE_REAR_LIP_START - 0.5, KEYSTONE_REAR_LIP_START),
      r(0, squareEdge - SQUARE_STEP, cage - KEYSTONE_REAR_LIP_LAND - 0.001, cage - KEYSTONE_REAR_LIP_LAND)
    ),
    r(0, squareEdge - SQUARE_STEP, cage - KEYSTONE_REAR_LIP_LAND - 0.01, cage + 1)
  );
}

// Each opening a placed keystone gets, in print coordinates (y runs down
// from the plate's top edge). The cuts are made from these, and so is
// where the preview shows whatever snaps into them.
export function keystoneOpenings(x0: number, keystone: Keystone, height: number, face: number): KeystoneOpening[] {
  if (keystone.stackCount > 1) {
    // Jacks turned sideways, stacked in one column. The latches
    // point toward the middle of the plate.
    const latchLeft = x0 + keystone.widthMm / 2 > face / 2;
    const reach = SLOPED_END_SPAN + KEYSTONE_OPENING_LATCH / 2;
    const cx = latchLeft ? x0 + reach : x0 + keystone.widthMm - reach;
    const n = keystone.stackCount;
    const column = n * KEYSTONE_OPENING_SHORT + (n - 1) * KEYSTONE_STACK_GAP;
    return Array.from({ length: n }, (_, k) => ({
      cx,
      cy: height - ((height - column) / 2 + KEYSTONE_OPENING_SHORT / 2 + k * (KEYSTONE_OPENING_SHORT + KEYSTONE_STACK_GAP)),
      axis: "x" as const,
      latchDir: latchLeft ? (-1 as const) : (1 as const),
    }));
  }
  // A single jack stands upright, latch at the top, footprint centred
  // on the plate's height.
  const fromBottom = (height - keystone.heightMm) / 2 + KEYSTONE_CAVITY_SQUARE + KEYSTONE_OPENING_LATCH / 2;
  return [{ cx: x0 + keystone.widthMm / 2, cy: height - fromBottom, axis: "y", latchDir: -1 }];
}

// A cable window, ready to go in a plate: the rectangle to cut out, and the
// block that fills it, with the window's shape already through its middle.
//
// Its curves aren't cut from the plate directly. That slices every curved
// wall along the planes of everything else on the plate, and the rounding
// left unclosed slivers. The block is drawn whole instead and stitched in.
interface WindowBlock {
  x: [number, number];
  y: [number, number]; // print coordinates
  hole: Geom3;
  block: Geom3;
}

// The block reaches a little past the window on every side, so its outside
// is four plain walls that match the hole's.
const BLOCK_SIDE = WINDOW_SIDE_MARGIN / 2;
const BLOCK_END = 0.5;

function windowBlock(kind: CableWindowKind, x0: number, height: number): WindowBlock {
  const left = x0 + WINDOW_SIDE_MARGIN;
  const bottom = (height - WINDOW_HEIGHT) / 2;
  const x: [number, number] = [left - BLOCK_SIDE, left + WINDOW_WIDTH + BLOCK_SIDE];
  const y: [number, number] = [bottom - BLOCK_END, bottom + WINDOW_HEIGHT + BLOCK_END]; // the same from either edge: it's centred
  type P = [number, number];
  // The outside runs counterclockwise and the opening clockwise. The shape is
  // drawn y up; flipping it into print coordinates also turns it clockwise.
  const outside: P[] = [[x[0], y[0]], [x[1], y[0]], [x[1], y[1]], [x[0], y[1]]];
  const opening = windowAir(kind).map(([px, py]): P => [left + px, height - bottom - py]);
  const sides = [outside, opening].flatMap((outline) => outline.map((point, i): [P, P] => [point, outline[(i + 1) % outline.length]]));
  return {
    x,
    y,
    hole: primitives.cuboid({ size: [x[1] - x[0], y[1] - y[0], KEYSTONE_CAGE_DEPTH + 2], center: [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, KEYSTONE_CAGE_DEPTH / 2] }),
    block: extrusions.extrudeLinear({ height: FACEPLATE_THICKNESS }, geometries.geom2.create(sides)),
  };
}

// A fan's opening, as a block of its own for the same reason: the guard
// across the front 3mm, a plain round hole behind it, and the fan's four
// screw holes. The two layers are drawn from the same points, so they join
// without a boolean, whose rounding left slivers here too.
type XY = [number, number];
const arc = (r: number, from: number, to: number, steps: number): XY[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return [r * Math.cos(a), r * Math.sin(a)];
  });

function fanBlock(x0: number, height: number): WindowBlock {
  const [cx, cy] = [x0 + FAN_FOOTPRINT / 2, height / 2];
  const half = FAN_FOOTPRINT / 2 - WINDOW_SIDE_MARGIN + BLOCK_SIDE;
  const thickness = FACEPLATE_THICKNESS;
  const quarter = Math.PI / 2;
  // Where a 45° bar's edge meets a circle, measured from the quarter's middle.
  const edge = (r: number) => Math.PI / 4 - Math.asin(FAN_GUARD_BAR / 2 / r);
  const [opening, outer, inner] = [FAN_OPENING / 2, (FAN_GUARD_RING + FAN_GUARD_BAR) / 2, (FAN_GUARD_RING - FAN_GUARD_BAR) / 2];

  const rim = arc(opening, -edge(opening), edge(opening), 20);
  const ringSide = arc(outer, edge(outer), -edge(outer), 14);
  const barEnd = arc(opening, edge(opening), quarter - edge(opening), 2).slice(1, -1);
  const core: XY[] = [[(FAN_GUARD_BAR / 2) * Math.SQRT2, 0], ...arc(inner, -edge(inner), edge(inner), 12)];

  // Four of each, a quarter turn apart, with exact turns so shared points match.
  const turned = (points: XY[], turns: number): XY[] => points.map(([x, y]) => ([[x, y], [-y, x], [-x, -y], [y, -x]] as XY[])[turns]);
  const quarters = [0, 1, 2, 3];
  const outerGaps = quarters.map((q) => turned([...rim, ...ringSide], q));
  const innerGaps = quarters.map((q) => turned(core, q));
  const circle = quarters.flatMap((q) => turned([...rim, ...barEnd], q));
  // Round the guard's outside: in along one side of a gap, along the ring,
  // out the other, then across the end of the next bar.
  const guard = quarters.flatMap((q) => turned([rim[0], ...[...ringSide].reverse(), rim[rim.length - 1], ...barEnd], q));
  const hole = arc(FAN_HOLE_DIAMETER / 2, 0, 2 * Math.PI, 32).slice(0, -1);
  const reach = FAN_HOLE_SPACING / 2;
  const holes = [[reach, reach], [-reach, reach], [-reach, -reach], [reach, -reach]].map(([dx, dy]) => hole.map(([x, y]): XY => [x + dx, y + dy]));
  const square: XY[] = [[-half, -half], [half, -half], [half, half], [-half, half]];

  // Extruded from one outline and the holes in it, then only some of its
  // faces kept.
  const layer = (outline: XY[], cut: XY[][], z0: number, z1: number) => {
    const sides = [outline, ...cut.map((points) => [...points].reverse())].flatMap((loop) => {
      const at = loop.map(([x, y]): XY => [cx + x, cy + y]);
      return at.map((point, i): [XY, XY] => [point, at[(i + 1) % at.length]]);
    });
    return geometries.geom3.toPolygons(transforms.translate([0, 0, z0], extrusions.extrudeLinear({ height: z1 - z0 }, geometries.geom2.create(sides))));
  };
  type Face = ReturnType<typeof layer>[number];
  const lies = (z: number) => (face: Face) => (face.vertices as number[][]).every((v) => Math.abs(v[2] - z) < 1e-6);
  const joint = FAN_GUARD_THICKNESS;
  const faces = [
    ...layer(square, [...outerGaps, ...innerGaps, ...holes], 0, joint).filter((f) => !lies(joint)(f)),
    ...layer(square, [circle, ...holes], joint, thickness).filter((f) => !lies(joint)(f)),
    ...layer(guard, innerGaps, 0, joint).filter(lies(joint)), // the guard's back
  ];
  return {
    x: [cx - half, cx + half],
    y: [cy - half, cy + half],
    hole: primitives.cuboid({ size: [2 * half, 2 * half, KEYSTONE_CAGE_DEPTH + 2], center: [cx, cy, KEYSTONE_CAGE_DEPTH / 2] }),
    block: geometries.geom3.create(faces),
  };
}

// Puts each window's block in the hole cut for it. The hole's walls and the
// block's outside press together all the way round, so both are dropped,
// which leaves one closed skin.
export function withWindows(plate: Geom3, windows: WindowBlock[]): Geom3 {
  if (windows.length === 0) return plate;
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  const pressed = (vertices: number[][]) =>
    windows.some(({ x, y }) => {
      const within = vertices.every((v) => v[0] > x[0] - 1e-4 && v[0] < x[1] + 1e-4 && v[1] > y[0] - 1e-4 && v[1] < y[1] + 1e-4);
      return within && (x.some((wall) => vertices.every((v) => near(v[0], wall))) || y.some((wall) => vertices.every((v) => near(v[1], wall))));
    });
  const skin = [plate, ...windows.map((w) => w.block)].flatMap((part) => geometries.geom3.toPolygons(part));
  return geometries.geom3.create(skin.filter((p) => !pressed(p.vertices as number[][])));
}

// The openings that hold one kind of printed part (cable clips, say, or
// blanks), for the preview.
export function openingsOf(
  isPart: (keystoneId: string) => boolean,
  placement: PlacedShelf,
  keystonesById: Map<string, Keystone>,
  height: number,
  face: number
): KeystoneOpening[] {
  return (placement.placedKeystones ?? []).flatMap((placed) => {
    const keystone = keystonesById.get(placed.keystoneId);
    return keystone && isPart(keystone.id) ? keystoneOpenings(placed.xPositionMm, keystone, height, face) : [];
  });
}

export interface KeystoneFace {
  height: number; // of the plate the jacks are centred on
  minX: number; // the cage never reaches past these
  maxX: number;
  face: number; // width positions are measured along
  cage: [bottom: number, top: number]; // how far up and down the cage block runs
}

// Every placed keystone's cage and opening, and every cable window, in print coordinates. Shared by
// the tray's faceplate and the panel, so a jack that holds in one holds in
// the other.
export function keystoneParts(
  placement: PlacedShelf,
  keystonesById: Map<string, Keystone>,
  { height, minX, maxX, face, cage }: KeystoneFace
): { solids: Geom3[]; cutters: Geom3[]; windows: WindowBlock[] } {
  const box = makeBox(height);
  const solids: Geom3[] = [];
  const cutters: Geom3[] = [];
  const windows: WindowBlock[] = []; // for withWindows, once everything else is cut
  for (const placedKeystone of placement.placedKeystones ?? []) {
    const keystone = keystonesById.get(placedKeystone.keystoneId);
    if (!keystone) continue; // already reported by validation; generation just skips what it can't resolve

    const x0 = placedKeystone.xPositionMm;
    const x1 = x0 + keystone.widthMm;
    const windowKind = cableWindowKind(keystone.id);
    if (windowKind || isFan(keystone.id)) {
      // Straight through the plate, with no cage behind it.
      const window = windowKind ? windowBlock(windowKind, x0, height) : fanBlock(x0, height);
      windows.push(window);
      cutters.push(window.hole);
      continue;
    }
    // The cage: the keystone's footprint plus a wall on each side, from the
    // plate's back to the cage depth. Clamped to the plate body so it
    // never reaches a tab or a rail. Neighbouring keystones' cages
    // overlap and merge into one block with a shared wall.
    solids.push(
      box(Math.max(x0 - KEYSTONE_CAGE_WALL, minX), Math.min(x1 + KEYSTONE_CAGE_WALL, maxX), cage[0], cage[1], FACEPLATE_THICKNESS - 0.01, KEYSTONE_CAGE_DEPTH)
    );

    for (const { cx, cy, axis, latchDir } of keystoneOpenings(x0, keystone, height, face)) {
      // keystoneCut works in design coordinates (y up); an opening's are print ones.
      cutters.push(keystoneCut(box, cx, height - cy, axis, axis === "y" ? ((-latchDir) as 1 | -1) : latchDir));
    }
  }
  return { solids, cutters, windows };
}

export function generateFaceplateGeometry(
  shelf: Shelf,
  placement: PlacedShelf,
  keystonesById: Map<string, Keystone>,
  devicesById: Map<string, Device> = new Map()
): Geom3 {
  if (shelf.usableWidthMm === null) {
    throw new Error(`${shelf.name} has no real measured usable width — can't generate a faceplate for it.`);
  }

  // X runs along the face with 0 at its left edge — the same
  // left-edge-at-zero convention placement and validation use for
  // xPositionMm, so a keystone at 20mm is cut 20mm from the edge.
  const face = shelf.usableWidthMm;
  const height = FACEPLATE_HEIGHT;
  const thickness = FACEPLATE_THICKNESS;
  const box = makeBox(height);
  // The body sits between the tray's front flanges with a little play;
  // the tabs reach past it into the slots, at the back of the plate.
  const play = FIT_CLEARANCE / 2;
  const tabReach = TAB_REACH - FACE_WIDTH / 2; // 4.5mm past each edge of the face
  const tabFront = thickness - TAB_THICKNESS;
  const keyReach = FACEPLATE_KEY_REACH - FACE_WIDTH / 2; // 3mm past each edge of the face
  const tabBack = thickness + FACEPLATE_TAB_BACK_FILL; // tabs stand FACEPLATE_TAB_BACK_FILL proud of the plate's back, into the slot

  const solids: Geom3[] = [
    box(play, face - play, 0, height, 0, thickness),
    box(-tabReach, play, 0, height, tabFront, tabBack),
    box(face - play, face + tabReach, 0, height, tabFront, tabBack),
    // Keys: the top of each end, in front of the tab, sitting in the tray's
    // key cut so the plate only goes in top up (FACEPLATE_KEY_HEIGHT). They
    // reach 3mm past the face and keep KEY_CLEARANCE below and beyond.
    box(-keyReach, play, height - FACEPLATE_KEY_HEIGHT + KEY_CLEARANCE, height, 0, tabFront),
    box(face - play, face + keyReach, height - FACEPLATE_KEY_HEIGHT + KEY_CLEARANCE, height, 0, tabFront),
    // Wedges: a 45° fill under each tab, from the front face's edge to the
    // tab, the full height. Printed front face down, the tab otherwise
    // hangs 4.5mm over air and needs supports (whose rough side left a
    // tab 2.2mm thick); with the wedge only its last 1.5mm overhangs. The
    // tray's flanges are cut to match. Each is an exact triangular prism;
    // built as the hull of two thin boxes, its near-duplicate corners came
    // out of the booleans as unclosed slivers at some tab depths.
    wedge(play, -1, tabFront, height),
    wedge(face - play, 1, tabFront, height),
  ];

  // Cutters run 1mm past the faces they cut, so no two faces sit exactly
  // on the same plane — that's what produces broken booleans.
  const overcut = 1;
  const cutters: Geom3[] = [];

  // Front-edge chamfers: FRONT_CHAMFER at 45° along the front face's top
  // and bottom edges. The plate prints front face down, and these edges
  // carry the first layer's flare; trimmed, the plate stands and finishes
  // flush. (Each cutter is the hull of two boxes whose corners meet on the
  // slope exactly, so it removes a c × c / 2 triangle along the edge.)
  // Both run the plate's full width, past its ends: the one along the
  // body's edge used to stop exactly where the wedges meet the body, and
  // at some tab depths (0.4mm of back fill did it) that left an unclosed
  // sliver triangle. Running on, it also trims each wedge's front corner,
  // c³/6 at each end.
  const c = FRONT_CHAMFER;
  const e = 0.001;
  cutters.push(
    hulls.hull(box(-keyReach - overcut, face + keyReach + overcut, -e, c, -e, 0), box(-keyReach - overcut, face + keyReach + overcut, -e, 0, -e, c)),
    hulls.hull(box(-keyReach - overcut, face + keyReach + overcut, height - c, height + e, -e, 0), box(-keyReach - overcut, face + keyReach + overcut, height, height + e, -e, c))
  );

  const keystones = keystoneParts(placement, keystonesById, { height, minX: play, maxX: face - play, face, cage: [0, height] });
  solids.push(...keystones.solids);
  cutters.push(...keystones.cutters);

  for (const placedDevice of placement.placedDevices) {
    const device = devicesById.get(placedDevice.deviceId);
    if (device?.board) {
      const opening = boardOpening(device, placedDevice.xPositionMm ?? 0, height);
      if (opening) cutters.push(box(opening.x0, opening.x1, opening.bottom, opening.top, -overcut, KEYSTONE_CAGE_DEPTH + overcut));
      continue;
    }
    if (driveMountOf(placedDevice.deviceId)) continue; // nobody needs to reach a drive, so the plate stays solid
    if (!device || device.widthMm === null || device.heightMm === null) continue; // unmeasured: no cutout rather than a guessed one
    const x0 = (placedDevice.xPositionMm ?? 0) - DEVICE_CUTOUT_CLEARANCE;
    const x1 = (placedDevice.xPositionMm ?? 0) + device.widthMm + DEVICE_CUTOUT_CLEARANCE;
    // The device rests on the grid bosses, DEVICE_LIFT above the floor the
    // plate stands on, so its face starts that far up the plate.
    const bottom = Math.max(DEVICE_CUTOUT_BOTTOM_STRIP, DEVICE_LIFT - DEVICE_CUTOUT_CLEARANCE);
    const top = Math.min(DEVICE_LIFT + device.heightMm + DEVICE_CUTOUT_CLEARANCE, height - DEVICE_CUTOUT_TOP_STRIP);
    cutters.push(box(x0, x1, bottom, top, -overcut, KEYSTONE_CAGE_DEPTH + overcut));
  }

  const body = booleans.union(...solids);
  return withWindows(booleans.subtract(body, booleans.union(...cutters)), keystones.windows);
}

// Above a board's ports, more room than a device gets: a board goes in
// after its faceplate, tilted ports-first into the opening and then
// nudged until its holes line up with the plate's inserts. With 0.5mm
// over the ports, the test fit (a printed stand-in carrying a Pi 5's
// port block) pressed against the top of the opening the whole time,
// which a real board's connectors shouldn't have to take.
export const BOARD_OPENING_TOP_CLEARANCE = 2;

// A bare board's opening: its port cluster plus DEVICE_CUTOUT_CLEARANCE
// on the sides and bottom, the same play a device gets, and
// BOARD_OPENING_TOP_CLEARANCE above it. Across the face it sits where
// the board does inside its footprint (after the cable room, when the
// cables go left); up the plate it starts from the board's underside,
// which stands on the plate and its layout's standoffs above the grid
// bosses. Null for a board whose ports aren't measured.
export function boardOpening(
  device: Device,
  xPositionMm: number,
  plateHeight: number
): { x0: number; x1: number; bottom: number; top: number } | null {
  const ports = device.board?.ports;
  const layout = device.board ? boardLayoutById(device.board.layoutId) : undefined;
  if (!ports || !layout || device.widthMm === null) return null;
  const underside = boardUndersideOnFaceplate(layout);
  const centre = xPositionMm + boardOffsetInFootprint(device) + device.widthMm / 2;
  return {
    x0: centre + ports.fromMm - DEVICE_CUTOUT_CLEARANCE,
    x1: centre + ports.toMm + DEVICE_CUTOUT_CLEARANCE,
    bottom: underside + ports.bottomMm - DEVICE_CUTOUT_CLEARANCE,
    top: Math.min(underside + ports.topMm + BOARD_OPENING_TOP_CLEARANCE, plateHeight - DEVICE_CUTOUT_TOP_STRIP),
  };
}

// Real STL export — @jscad/stl-serializer returns an array of real
// ArrayBuffer chunks (a binary STL's header, triangle count, and
// triangle data arrive as separate chunks), concatenated here into one
// real buffer since a download needs a single real Blob, not three.
export function exportFaceplateSTL(geometry: Geom3): ArrayBuffer {
  const chunks = serialize({ binary: true }, geometry);
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(new Uint8Array(chunk), offset);
    offset += chunk.byteLength;
  }
  return combined.buffer;
}
