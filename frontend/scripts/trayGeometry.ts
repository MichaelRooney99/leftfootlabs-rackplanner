import Module, { type Manifold as ManifoldT, type ManifoldToplevel } from "manifold-3d";
import {
  FACE_WIDTH,
  FACEPLATE_KEY_HEIGHT,
  KEY_CUT_OUTER_X,
  WEDGE_CLEARANCE,
  FIT_CLEARANCE,
  RETAINING_LIP,
  FLOOR_THICKNESS,
  GRID_BOSS_RISE,
  SLOT_BOTTOM_Z,
  SLOT_FRONT_Y,
  SLOT_OUTER_X,
  SLOT_WIDTH,
  TRAY_HEIGHT,
  type TrayDepth,
  TRAY_WIDTH,
} from "../src/lib/trayFit";
import { footprintPolygons } from "./footprint";

// The leftfootLabs 10-inch tray: a 1U shelf with a honeycomb floor, a
// grid of bosses for heat-set inserts, and a slot at the front of each
// side wall that a faceplate drops into from above. Built offline once per depth (scripts/generate-tray.ts) and shipped
// as static STLs — the tray never changes, the faceplate in front of it
// does. Every function here takes the tray's depth (125/150/175/200mm);
// only things running front to back change with it.
// Original geometry; the slot dimensions come from src/lib/trayFit.ts.
//
// Built with manifold-3d rather than JSCAD (which the in-browser faceplate
// uses): JSCAD's booleans left ~0.003mm gaps around the 200-odd honeycomb
// cells, so the STL wasn't watertight. Manifold guarantees watertight
// output. It's a dev dependency for this script only — the app never
// imports it, so it adds nothing to the site's bundle.
//
// Axes: X across the rack (centred on 0), Y front to back (front face at
// y = 0), Z up (floor underside at z = 0) — the tray prints floor-down in
// exactly this orientation.

const WALL_THICKNESS = 4;
const WALL_INNER_X = 107;
const WALL_OUTER_X = WALL_INNER_X + WALL_THICKNESS; // 111
const EAR_THICKNESS = 3;
const LIP_BACK_Y = SLOT_FRONT_Y + SLOT_WIDTH + RETAINING_LIP; // 7.95

// Rack ears: three slotted holes each at the EIA 1U hole centres (6.35,
// 22.225 and 38.1mm up from the bottom of the U). Slotted rather than
// round because 10-inch racks don't share one published horizontal hole
// spacing — the slot absorbs the difference between frames. M6 clearance.
export const EAR_HOLE_Z = [6.35, 22.225, 38.1];
export const EAR_HOLE_CENTER_X = TRAY_WIDTH / 2 - 15.875 / 2; // mid-rail: 10-inch rails are 15.875mm wide
const EAR_SLOT_LENGTH = 9;
const EAR_HOLE_DIAMETER = 6.6;
// Print-quality shaping (2026-12-22):
// - each ear slot gets a 45° roof over its round top, capped EAR_ROOF_CAP
//   above it (a short flat bridge) so the top slot stays 1.3mm below the
//   tray's top edge — the ears print standing, and the round tops sagged;
// - the outer bottom edges are chamfered BOTTOM_CHAMFER at 45°, taking out
//   the first layer's flare (and easing the tray into a rack);
// - a 45° fillet WALL_FILLET tall runs along the foot of each side wall,
//   inside, where the wall meets the floor.
export const EAR_ROOF_CAP = 1.5;
export const BOTTOM_CHAMFER = 0.5;
export const WALL_FILLET = 1.5;

// Honeycomb floor — matched to the leftfootLabs frame's foot panel
// (measured from its STL): 3.5mm cells, corner pointing front to back,
// ~2.5mm between cells.
export const HEX_RADIUS = 3.5; // centre to corner
const HEX_WALL = 2.5; // solid between neighbouring cells
const HONEYCOMB_MARGIN = 8; // solid border inside the walls, the front lip and the back edge

// Clipping cells around the grid bosses can leave slivers too small to
// print cleanly as holes; any hole piece smaller than this (a full cell is
// ~31.8mm²) stays solid.
const MIN_HOLE_AREA = 4;

// Mounting grid: a boss for an M3 × 5mm OD × 4mm heat-set insert at every
// 3rd honeycomb cell across (25.7mm) and every 4th row deep (29.7mm),
// standing where a cell would have been. The pilot hole started from a
// test coupon of five sizes (4.2mm pushed plastic up out of the hole,
// 4.4mm sat well, 4.3mm split them), then went to 4.5mm after pressing
// inserts into a full grid tray: at 4.3mm the melted plastic gathered
// unevenly round some inserts. The boss stays 9mm across, leaving a
// 2.25mm wall. The hole runs 0.8mm deeper than the insert so the plastic
// it displaces has somewhere to go.
// Bosses are printed on every tray; inserts only go where something
// bolts down.
const GRID_EVERY_CELLS = 3;
const GRID_EVERY_ROWS = 4; // even, so every grid row is an unshifted honeycomb row
export const GRID_BOSS_DIAMETER = 9;
export const GRID_PILOT_DIAMETER = 4.5;
export const GRID_PILOT_DEPTH = 4.8;
// A shallow lead-in at the top of each pilot hole, 0.1mm wider all round
// and 0.25mm deep: it starts the insert straight and takes the plastic
// it pushes up, so the inserts don't stand proud by different amounts.
// The boss keeps its 9mm.
export const GRID_PILOT_LEAD_IN_DIAMETER = GRID_PILOT_DIAMETER + 0.4;
export const GRID_PILOT_LEAD_IN_DEPTH = 0.4;
// Solid floor kept around each boss before the honeycomb starts again.
const GRID_BOSS_MARGIN = 1.5;

// The footprint mark, debossed 0.8mm into both faces of each side wall
// (2.4mm of wall left between them): heel to toe along the wall with the
// toes toward the front, walking out of the rack — a left foot outside, a
// right foot inside. The same size on every depth — 45mm, a little under the 48.5mm
// the 125mm tray's quicker wall slope leaves room for.
export const FOOT_LENGTH = 45;
export const FOOT_DEBOSS = 0.8;
export const FOOT_HEEL_Y = 65; // toes at y = 20, heel at 65
export const FOOT_CENTER_Z = 20;

// Side walls: full height at the front, where the faceplate slots and the
// ears need the stiffness, then sloping down to the back to save filament
// — the walls only need to keep a device from sliding off sideways.
export const WALL_TAPER_START_Y = LIP_BACK_Y + 10; // full height until just behind the slots
export const WALL_BACK_HEIGHT = 15;
export const wallHeightAt = (y: number, depth: TrayDepth) =>
  y <= WALL_TAPER_START_Y
    ? TRAY_HEIGHT
    : TRAY_HEIGHT - ((TRAY_HEIGHT - WALL_BACK_HEIGHT) * (y - WALL_TAPER_START_Y)) / (depth - WALL_TAPER_START_Y);

// Side wall vents — as tall as the sloping wall allows at each spot,
// leaving solid wall above them; skipped where there isn't room.
const VENT_WIDTH = 3;
const VENT_PITCH = 12;
const VENT_BOTTOM_Z = 6;
const VENT_TOP_MARGIN = 5; // solid wall kept above every vent
const VENT_MIN_HEIGHT = 5;
const VENT_MAX_TOP_Z = 34;

const OVERCUT = 1; // cutters run past the faces they cut through

// The honeycomb area: inside the walls, behind the slot lip, short of the
// back edge, less a solid margin all round.
const areaFor = (depth: TrayDepth) => ({
  xMax: WALL_INNER_X - HONEYCOMB_MARGIN,
  yMin: LIP_BACK_Y + HONEYCOMB_MARGIN,
  yMax: depth - HONEYCOMB_MARGIN,
});

// Centres of every whole cell inside the honeycomb area. Cells with a
// corner pointing along Y tile in rows: row pitch (across-flats + wall)·√3/2,
// cell pitch across-flats + wall along the row, odd rows shifted half a cell.
export function honeycombCenters(depth: TrayDepth): [number, number][] {
  const AREA = areaFor(depth);
  const acrossFlats = HEX_RADIUS * Math.sqrt(3);
  const dx = acrossFlats + HEX_WALL;
  const dy = (dx * Math.sqrt(3)) / 2;
  const halfWidth = acrossFlats / 2;
  const centers: [number, number][] = [];
  const perRow = Math.floor((2 * AREA.xMax - acrossFlats) / dx);
  for (let row = 0, y = AREA.yMin + HEX_RADIUS; y + HEX_RADIUS <= AREA.yMax; row++, y += dy) {
    const x0 = -(perRow * dx) / 2 + (row % 2 === 0 ? 0 : dx / 2);
    for (let c = 0; c <= perRow; c++) {
      const x = x0 + c * dx;
      if (Math.abs(x) + halfWidth <= AREA.xMax) centers.push([x, y]);
    }
  }
  return centers;
}

// Wall vents: centre Y, and how far up the vent reaches there. None where
// the footprint mark is debossed (3mm of solid wall kept around it).
export function ventPositions(depth: TrayDepth): { y: number; top: number }[] {
  const vents: { y: number; top: number }[] = [];
  const [footFront, footBack] = [FOOT_HEEL_Y - FOOT_LENGTH - 3, FOOT_HEEL_Y + 3];
  for (let y = LIP_BACK_Y + 15; y + VENT_WIDTH / 2 <= depth - 12; y += VENT_PITCH) {
    if (y + VENT_WIDTH / 2 > footFront && y - VENT_WIDTH / 2 < footBack) continue;
    // The wall slopes down toward the back, so the lower edge of the vent's
    // back side is what limits it.
    const top = Math.min(VENT_MAX_TOP_Z, wallHeightAt(y + VENT_WIDTH / 2, depth) - VENT_TOP_MARGIN);
    if (top - VENT_BOTTOM_Z >= VENT_MIN_HEIGHT) vents.push({ y, top });
  }
  return vents;
}

// One WASM instance, shared. Each Module() call creates a separate
// instance, and shapes from two instances can't be combined — so anything
// that works with the tray (the tests, for one) gets it from here.
let instance: Promise<ManifoldToplevel> | null = null;
export function loadManifold(): Promise<ManifoldToplevel> {
  instance ??= Module().then((wasm) => {
    wasm.setup();
    return wasm;
  });
  return instance;
}

// Grid boss centres: honeycomb cell centres on every GRID_EVERY_ROWS-th row
// and every GRID_EVERY_CELLS-th cell, counted out from the centre cell.
export function gridPoints(depth: TrayDepth): [number, number][] {
  const area = areaFor(depth);
  const dx = HEX_RADIUS * Math.sqrt(3) + HEX_WALL;
  const dy = (dx * Math.sqrt(3)) / 2;
  const r = GRID_BOSS_DIAMETER / 2;
  const points: [number, number][] = [];
  for (let y = area.yMin + HEX_RADIUS; y + HEX_RADIUS <= area.yMax; y += GRID_EVERY_ROWS * dy) {
    const reach = Math.floor((area.xMax - r) / (GRID_EVERY_CELLS * dx));
    for (let k = -reach; k <= reach; k++) points.push([k * GRID_EVERY_CELLS * dx, y]);
  }
  return points;
}

// The footprint as it's cut into a wall, in the wall's own Y–Z plane:
// toes toward the front. The right wall's mark is drawn so it reads as a
// left foot from outside; the left wall's is turned upside down, because
// mirroring it across the tray would otherwise make it a right foot.
export function wallFootprint(side: 1 | -1): [number, number][][] {
  const centerY = FOOT_HEEL_Y - FOOT_LENGTH / 2;
  return footprintPolygons(FOOT_LENGTH, 0, 0).map((poly) => {
    const placed = poly.map(([x, y]) => [centerY - y, FOOT_CENTER_Z + side * x] as [number, number]);
    return side === -1 ? placed.reverse() : placed; // the left wall's flip turns the winding; keep it counter-clockwise
  });
}

// Every hole through the floor, in 2D: the honeycomb cells, minus solid
// floor under and around each grid boss, minus any piece too small to print.
export async function floorHoles(depth: TrayDepth) {
  const { CrossSection } = await loadManifold();
  // Circle with 6 segments = a hexagon with a corner on +X; turning it 30°
  // puts the corner front to back, matching the frame panel.
  const cells = CrossSection.union(
    honeycombCenters(depth).map(([x, y]) => CrossSection.circle(HEX_RADIUS, 6).rotate(30).translate([x, y]))
  );
  const bosses = CrossSection.union(
    gridPoints(depth).map(([x, y]) => CrossSection.circle(GRID_BOSS_DIAMETER / 2 + GRID_BOSS_MARGIN, 48).translate([x, y]))
  );
  const pieces = cells.subtract(bosses).decompose().filter((piece) => piece.area() >= MIN_HOLE_AREA);
  return CrossSection.union(pieces);
}

export async function generateTray(depth: TrayDepth): Promise<ManifoldT> {
  const { Manifold, CrossSection } = await loadManifold();

  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]);
  const mirrored = (m: ManifoldT) => m.mirror([1, 0, 0]);
  const H = TRAY_HEIGHT;

  // Floor: the holes are worked out in 2D (floorHoles), then the floor
  // outline minus the holes is extruded once.
  const holes = await floorHoles(depth);
  const floorOutline = CrossSection.square([2 * WALL_INNER_X, depth]).translate([-WALL_INNER_X, 0]).subtract(holes);
  const floor = Manifold.extrude(floorOutline, FLOOR_THICKNESS);

  // Side wall: its profile drawn in the Y–Z plane (full height at the
  // front, sloping to WALL_BACK_HEIGHT at the back), extruded through the
  // wall's thickness. Drawn with X standing in for Y and Y for Z, then
  // rotated (about X, then Z) so it stands upright along the tray's side.
  const wallProfile = new CrossSection([
    [
      [0, 0],
      [depth, 0],
      [depth, WALL_BACK_HEIGHT],
      [WALL_TAPER_START_Y, H],
      [0, H],
    ],
  ]);
  const wall = Manifold.extrude(wallProfile, WALL_THICKNESS).rotate([90, 0, 90]).translate([WALL_INNER_X, 0, 0]);
  // Front corner block between the face edge and the wall: the flange in
  // front of the slot, the slot, and the retaining lip behind it.
  const cornerBlock = box(FACE_WIDTH / 2, WALL_INNER_X, 0, LIP_BACK_Y, 0, H);
  const ear = box(WALL_OUTER_X, TRAY_WIDTH / 2, 0, EAR_THICKNESS, 0, H);

  // Grid bosses, standing on the floor, each with an insert's pilot hole.
  const bossHeight = FLOOR_THICKNESS + GRID_BOSS_RISE;
  const bosses = gridPoints(depth).map(([x, y]) =>
    Manifold.cylinder(bossHeight, GRID_BOSS_DIAMETER / 2, GRID_BOSS_DIAMETER / 2, 64).translate([x, y, 0])
  );
  const pilots = gridPoints(depth).map(([x, y]) =>
    Manifold.cylinder(GRID_PILOT_DEPTH + OVERCUT, GRID_PILOT_DIAMETER / 2, GRID_PILOT_DIAMETER / 2, 48).translate([
      x,
      y,
      bossHeight - GRID_PILOT_DEPTH,
    ])
  );
  const leadIns = gridPoints(depth).map(([x, y]) =>
    Manifold.cylinder(GRID_PILOT_LEAD_IN_DEPTH + OVERCUT, GRID_PILOT_LEAD_IN_DIAMETER / 2, GRID_PILOT_LEAD_IN_DIAMETER / 2, 48).translate([
      x,
      y,
      bossHeight - GRID_PILOT_LEAD_IN_DEPTH,
    ])
  );

  // Wall fillets: a 45° strip along the inside foot of each side wall,
  // from the retaining lip to the back.
  const prism = (pts: [number, number, number][]) => Manifold.hull(pts);
  const fillet = prism(
    [LIP_BACK_Y, depth].flatMap((y) =>
      ([[WALL_INNER_X + OVERCUT, FLOOR_THICKNESS - OVERCUT], [WALL_INNER_X - WALL_FILLET - OVERCUT, FLOOR_THICKNESS - OVERCUT], [WALL_INNER_X + OVERCUT, FLOOR_THICKNESS + WALL_FILLET + OVERCUT]] as [number, number][]).map(
        ([x, z]) => [x, y, z] as [number, number, number]
      )
    )
  );

  const body = Manifold.union([floor, wall, mirrored(wall), cornerBlock, mirrored(cornerBlock), ear, mirrored(ear), fillet, mirrored(fillet), ...bosses]);

  // Bottom chamfers: a 45° triangle removed along each outer bottom edge.
  // An edge runs along X (at y, solid on the side `inward` points to) or
  // along Y (at x). The cut's slope meets the bottom face BOTTOM_CHAMFER in
  // from the edge and the side face BOTTOM_CHAMFER up.
  const e = OVERCUT;
  const c = BOTTOM_CHAMFER;
  const tri = (inward: number): [number, number][] => [[-inward * e, -e], [inward * (c + e), -e], [-inward * e, c + e]];
  const alongX = (x0: number, x1: number, y: number, inward: number) =>
    prism([x0, x1].flatMap((x) => tri(inward).map(([d, z]) => [x, y + d, z] as [number, number, number])));
  const alongY = (y0: number, y1: number, x: number, inward: number) =>
    prism([y0, y1].flatMap((y) => tri(inward).map(([d, z]) => [x + d, y, z] as [number, number, number])));
  const half = TRAY_WIDTH / 2;
  const chamfers = [
    alongX(-half - e, half + e, 0, 1), // front, ears included
    alongX(-WALL_OUTER_X - e, WALL_OUTER_X + e, depth, -1), // back
    ...[1, -1].flatMap((side) => [
      alongY(EAR_THICKNESS - e, depth + e, side * WALL_OUTER_X, -side), // side wall
      alongY(-e, EAR_THICKNESS + e, side * half, -side), // ear's outer edge
      side === 1 ? alongX(WALL_OUTER_X - e, half + e, EAR_THICKNESS, -1) : alongX(-half - e, -WALL_OUTER_X + e, EAR_THICKNESS, -1), // ear's back edge
    ]),
  ];

  // Faceplate slots: open at the top and toward the face, so the plate's
  // tabs drop straight down into them.
  const slot = box(FACE_WIDTH / 2 - OVERCUT, SLOT_OUTER_X, SLOT_FRONT_Y, SLOT_FRONT_Y + SLOT_WIDTH, SLOT_BOTTOM_Z, H + OVERCUT);
  // Key cuts: the top of the flange in front of each slot, from the face
  // edge to 0.5mm past the key's tip, where the faceplate's keys sit. The
  // flange beyond them, in front of the slot's outer end, stays.
  const keyCut = box(FACE_WIDTH / 2 - OVERCUT, KEY_CUT_OUTER_X, -OVERCUT, SLOT_FRONT_Y + OVERCUT, H - FACEPLATE_KEY_HEIGHT, H + OVERCUT);

  // Wedge cuts: the back of each flange, at 45°, clear of the faceplate's
  // wedge. The wedge's slope runs from the body's edge (the face's edge
  // less the fit play) at the front to the tab, at x = edge + y; the cut
  // runs parallel to it, WEDGE_CLEARANCE away, from the floor up.
  const slopeAt = FACE_WIDTH / 2 - FIT_CLEARANCE / 2 + WEDGE_CLEARANCE * Math.SQRT2; // x where the cut meets y = 0
  const x0 = FACE_WIDTH / 2 - OVERCUT;
  const yTop = SLOT_FRONT_Y + OVERCUT;
  const wedgeCut = Manifold.hull(
    [SLOT_BOTTOM_Z, H + OVERCUT].flatMap((z) =>
      ([[x0, x0 - slopeAt], [x0, yTop], [slopeAt + yTop, yTop]] as [number, number][]).map(([x, y]) => [x, y, z] as [number, number, number])
    )
  );

  // Ear slots: a stadium drawn in the X–Z plane, extruded through the ear
  // (rotating the extrusion so it runs along Y).
  const r = EAR_HOLE_DIAMETER / 2;
  const reach = (EAR_SLOT_LENGTH - EAR_HOLE_DIAMETER) / 2;
  // The roof's sides are tangent to the end circles at 45°; capped
  // EAR_ROOF_CAP above the round top.
  const capZ = r + EAR_ROOF_CAP;
  const capX = reach + r * Math.SQRT2 - capZ;
  const stadium = CrossSection.hull([
    CrossSection.circle(r, 32).translate([-reach, 0]),
    CrossSection.circle(r, 32).translate([reach, 0]),
    new CrossSection([[[-capX, capZ - 0.01], [capX, capZ - 0.01], [capX, capZ], [-capX, capZ]]]),
  ]);
  const earCutDepth = EAR_THICKNESS + 2 * OVERCUT;
  const earSlots = EAR_HOLE_Z.flatMap((z) => {
    const cut = Manifold.extrude(stadium.translate([EAR_HOLE_CENTER_X, z]), earCutDepth)
      .rotate([90, 0, 0]) // extrusion now runs from y = 0 to y = −depth; 2D y became Z
      .translate([0, EAR_THICKNESS + OVERCUT, 0]);
    return [cut, mirrored(cut)];
  });

  const vents = ventPositions(depth).flatMap(({ y, top }) => {
    // Pointed at both ends (45°), so the top prints without a bridge.
    const h = VENT_WIDTH / 2;
    const ring = [[y - h, VENT_BOTTOM_Z + h], [y, VENT_BOTTOM_Z], [y + h, VENT_BOTTOM_Z + h], [y + h, top - h], [y, top], [y - h, top - h]];
    const vent = Manifold.hull(
      [WALL_INNER_X - OVERCUT, WALL_OUTER_X + OVERCUT].flatMap((x) => ring.map(([vy, vz]) => [x, vy, vz] as [number, number, number]))
    );
    return [vent, mirrored(vent)];
  });

  // Footprint marks: drawn in the wall's Y–Z plane and extruded into the
  // wall, the same rotation the wall profile uses. A left foot on each
  // wall's outside face, and the same outline on its inside face — seen
  // from inside the tray it's mirrored, so it reads as a right foot, toes
  // still forward: a pair of footprints, one on each face.
  const markShape = (side: 1 | -1) => Manifold.extrude(new CrossSection(wallFootprint(side)), FOOT_DEBOSS + OVERCUT).rotate([90, 0, 90]);
  const outside = (side: 1 | -1) => markShape(side).translate([WALL_OUTER_X - FOOT_DEBOSS, 0, 0]);
  const inside = (side: 1 | -1) => markShape(side).translate([WALL_INNER_X - OVERCUT, 0, 0]);
  const marks = [outside(1), mirrored(outside(-1)), inside(1), mirrored(inside(-1))];

  const tray = body.subtract(Manifold.union([slot, mirrored(slot), keyCut, mirrored(keyCut), wedgeCut, mirrored(wedgeCut), ...earSlots, ...vents, ...pilots, ...leadIns, ...marks, ...chamfers]));
  if (tray.status() !== "NoError") throw new Error(`Tray geometry is invalid: ${tray.status()}`);
  return tray;
}

// Binary STL from a manifold mesh. Vertices are shared by index in the
// mesh, so every triangle edge lands on exactly the same coordinates as
// its neighbour's — the file re-imports watertight.
export function toBinarySTL(tray: ManifoldT, depth?: TrayDepth, title?: string): Uint8Array {
  const mesh = tray.getMesh();
  const { vertProperties: p, triVerts, numProp } = mesh;
  const triangles = triVerts.length / 3;
  const out = new DataView(new ArrayBuffer(84 + triangles * 50));
  const header = title ?? (depth ? `leftfootLabs 10-inch tray, ${depth}mm` : "leftfootLabs 10-inch tray");
  for (let i = 0; i < header.length; i++) out.setUint8(i, header.charCodeAt(i));
  out.setUint32(80, triangles, true);

  for (let t = 0; t < triangles; t++) {
    const v = [0, 1, 2].map((k) => {
      const i = triVerts[t * 3 + k] * numProp;
      return [p[i], p[i + 1], p[i + 2]];
    });
    const u = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]];
    const w = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    const base = 84 + t * 50;
    [n[0] / len, n[1] / len, n[2] / len, ...v.flat()].forEach((value, j) => out.setFloat32(base + j * 4, value, true));
    out.setUint16(base + 48, 0, true);
  }
  return new Uint8Array(out.buffer);
}
