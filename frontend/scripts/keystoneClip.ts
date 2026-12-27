import type { CrossSection as CrossSectionT, Manifold as ManifoldT } from "manifold-3d";
import { CABLE_CLIP_OPENING, CABLE_CLIP_WIDTH } from "../src/lib/cableClip";
import {
  KEYSTONE_CAGE_DEPTH, KEYSTONE_CAVITY_SQUARE, KEYSTONE_CAVITY_SLOPED, KEYSTONE_SLOPE, KEYSTONE_OPENING_LATCH,
} from "../src/lib/faceplateGeneration";
import { footprintPolygons } from "./footprint";
import { loadManifold } from "./trayGeometry";

// The cable clip: a ring for a bundle of cables, on a base that snaps into
// a keystone opening from behind, the way a jack does.
//
// It's one flat outline pulled straight up, printed lying down, so the
// latch and the ring's arms bend along their layers instead of across them,
// where prints snap. In the outline, `a` runs along the opening's latch axis
// toward the latch, and `d` is depth behind the plate's front face — so a
// clip in place shares the plate's own depths.
//
// The latch goes in the opening's SLOPED end, like a jack's. The outline was
// first drawn around the opening the other way round (the wall positions
// below still read that way), but every test print was fitted latch-to-slope,
// and that's the fit that passed: the cavity behind the panel is close enough
// to the same at both ends. In that seat it sits CABLE_CLIP_SEAT along.
//
//      ╲  ╱      opening: cables press in one at a time
//     (    )     ring, 18mm inside
//  ┌───┴──┴──┐   base, resting on the back of the cage at both ends
//   ╲█████ │╱    lug under the square end's rear lip | latch
//    ╲█████╱     front face, with the leftfootLabs mark
//
// It goes in lug first and swings until the latch clicks.

type Pt = [number, number];

const HALF = KEYSTONE_OPENING_LATCH / 2; // 8.2
const LIP_WALL = -(HALF + KEYSTONE_SLOPE + KEYSTONE_CAVITY_SLOPED); // -12.85: where the lug's outline is measured from
const LATCH_WALL = HALF + KEYSTONE_CAVITY_SQUARE; // 9.35: and the latch's

const FRONT = 0.3; // the front face sits this far back from the plate's
const RING_RADIUS = 9;
const RING_WALL = 2;
const RING_CENTRE_A = -1;
const ARM = 1.5; // the latch
const BAR = 1.7; // the front bar it springs from
const BASE_FRONT = KEYSTONE_CAGE_DEPTH + 0.2;
const BASE_BACK = BASE_FRONT + 3;
// Two stacked pairs that meet in the middle of a plate have their latches
// facing across a 2mm gap; the base stops short enough for both.
const BASE_LATCH_SIDE = 10.2;
// The brace: the base's other end, resting on the cage beside the lug. The
// weight hangs off the back, so without it the front swung out at the
// bottom until the latch let go.
const BRACE_END = -13;
const BRACE_FRONT = KEYSTONE_CAGE_DEPTH + 0.1;

// The lug fills the space right up under the rear lip. The first version
// left 0.2mm there and swivelled around it.
const LUG = -12.55;
const LUG_SEAT = 0.05;
// ...at its tip. Toward the top it falls away by this much, or the brace
// would leave it no room to swing out.
const LUG_RELIEF = 0.5;
const rearLip = (a: number) => KEYSTONE_CAGE_DEPTH - KEYSTONE_CAVITY_SLOPED + (a - LIP_WALL) - LUG_SEAT * Math.SQRT2;

// The square side follows the arc it swings through, or its front corner
// catches on the opening on the way in.
const SWING_CENTRE: Pt = [-12, 7.6];
const SWING_RADIUS = 19;
const latchOuter = (d: number) => Math.min(8, SWING_CENTRE[0] + Math.sqrt(SWING_RADIUS ** 2 - (d - SWING_CENTRE[1]) ** 2));

// The mark on the front: 0.4mm deep, small enough to leave the bar strong.
const MARK_LENGTH = 13;
const MARK_DEPTH = 0.4;
const MARK_CENTRE_A = -1.9;

// Outlines have to run counter-clockwise; this says which way one runs.
const area = (points: Pt[]) =>
  points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % points.length][1] - points[(i + 1) % points.length][0] * y, 0);

const box = (a0: number, d0: number, a1: number, d1: number): Pt[] => [[a0, d0], [a1, d0], [a1, d1], [a0, d1]];

type Manifolds = Awaited<ReturnType<typeof loadManifold>>;
const polygon = ({ CrossSection }: Manifolds, points: Pt[]) => new CrossSection([area(points) < 0 ? [...points].reverse() : points]);

// Everything that holds a part in the opening: lug, latch, base and brace.
function snapOutline(wasm: Manifolds) {
  const poly = (points: Pt[]) => polygon(wasm, points);

  const seatEnd = LIP_WALL + (9.95 - (KEYSTONE_CAGE_DEPTH - KEYSTONE_CAVITY_SLOPED)) + LUG_SEAT * Math.SQRT2 + LUG_RELIEF;
  const body = poly([
    [-9.3, FRONT], [-7, FRONT], [-7, 3], [4.2, 3], [4.2, BASE_BACK], [-10.6, BASE_BACK], [-10.6, 10.1],
    [seatEnd, 9.95], [LUG, rearLip(LUG)], [LUG, 5.5], [-10.85, 3.8], [-10.85, 1.9],
  ]);
  const bar = poly(box(-7.1, FRONT, latchOuter(FRONT) - 0.01, FRONT + BAR));
  const outer: Pt[] = Array.from({ length: 12 }, (_, i) => FRONT + (i * (6 - FRONT)) / 11).map((d) => [latchOuter(d), d]);
  const catchAt = LATCH_WALL - 0.1;
  const latch = poly([
    ...outer, [catchAt, 7.25], [catchAt, 8.5], [8, 8.75], [8, 9.4], [8 - ARM, 9.4],
    ...outer.map(([a, d]) => [a - ARM, d] as Pt).reverse(),
  ]);
  const base = poly(box(-10.6, BASE_FRONT, BASE_LATCH_SIDE, BASE_BACK));

  const brace = poly([[-10, BRACE_FRONT], [-10, 17.5], [-11.6, 17.5], [BRACE_END, BASE_BACK], [BRACE_END, BRACE_FRONT]]);
  return wasm.CrossSection.union([body, bar, latch, base, brace]);
}

export async function generateCableClip(opening = CABLE_CLIP_OPENING): Promise<ManifoldT> {
  const wasm = await loadManifold();
  const { CrossSection } = wasm;
  const poly = (points: Pt[]) => polygon(wasm, points);

  const centreD = BASE_BACK + RING_RADIUS;
  const outside = RING_RADIUS + RING_WALL;
  const ring = CrossSection.circle(outside, 96)
    .translate([RING_CENTRE_A, centreD])
    .add(poly(box(RING_CENTRE_A - outside + 1, BASE_BACK - 1, RING_CENTRE_A + outside - 1, centreD - RING_RADIUS * 0.6)))
    .subtract(CrossSection.circle(RING_RADIUS, 96).translate([RING_CENTRE_A, centreD]))
    .subtract(poly(box(RING_CENTRE_A - opening / 2, centreD, RING_CENTRE_A + opening / 2, centreD + outside + 1)));
  // Lips that flare away from the opening, to guide a cable in.
  const lips = [-1, 1].map((side) => {
    const a = side * (opening / 2 + RING_WALL / 2);
    const d = centreD + Math.sqrt((RING_RADIUS + RING_WALL / 2) ** 2 - a * a);
    return CrossSection.hull([
      CrossSection.circle(RING_WALL / 2, 32).translate([RING_CENTRE_A + a, d]),
      CrossSection.circle(RING_WALL / 2, 32).translate([RING_CENTRE_A + a + side * 2.5, d + 3.5]),
    ]);
  });

  const outline = CrossSection.union([snapOutline(wasm), ring, ...lips]);
  return withMark(wasm, outline, MARK_LENGTH, MARK_CENTRE_A);
}

// Pulls an outline up to the part's width and cuts the footprint in its front.
function withMark(wasm: Manifolds, outline: CrossSectionT, length: number, centreA: number): ManifoldT {
  const { CrossSection, Manifold } = wasm;
  const part = Manifold.extrude(outline, CABLE_CLIP_WIDTH);

  // A left foot seen from the plate's front, toes toward the latch. Drawn
  // x right and y up, it lands with y along a, x running down the width,
  // and the extrusion coming out of the front face. (Column by column.)
  const mark = Manifold.extrude(new CrossSection(footprintPolygons(length, 0, 0)), MARK_DEPTH + 1).transform([
    0, 0, -1, 0,
    1, 0, 0, 0,
    0, -1, 0, 0,
    centreA, FRONT + MARK_DEPTH, CABLE_CLIP_WIDTH / 2, 1,
  ]);
  return part.subtract(mark);
}

// The blank: the clip without its ring, to close an opening nothing uses.
// Its front runs on past the clip's at the heel, so no gap shows there. It
// goes in and comes out the same way, and the latch bends no further.
const BLANK_FRONT_END = -11.2; // 0.3mm short of the opening's square end
const BLANK_MARK_LENGTH = 14;
const BLANK_MARK_CENTRE_A = -2.8;

export async function generateKeystoneBlank(): Promise<ManifoldT> {
  const wasm = await loadManifold();
  const front = polygon(wasm, box(BLANK_FRONT_END, FRONT, -7, 2.6));
  // Without the ring, the brace only needs to be as tall as the base.
  const back = polygon(wasm, box(-20, BASE_BACK, 20, 20));
  return withMark(wasm, snapOutline(wasm).subtract(back).add(front), BLANK_MARK_LENGTH, BLANK_MARK_CENTRE_A);
}
