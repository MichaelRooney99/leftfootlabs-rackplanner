import Module, { type Manifold as ManifoldT, type ManifoldToplevel } from "manifold-3d";
import {
  FACE_WIDTH,
  FLOOR_THICKNESS,
  SLOT_BOTTOM_Z,
  SLOT_FRONT_Y,
  SLOT_OUTER_X,
  SLOT_WIDTH,
  TRAY_HEIGHT,
  type TrayDepth,
  TRAY_WIDTH,
} from "../src/lib/trayFit";
import { footprintPolygons } from "./footprint";

// The leftfootLabs 10-inch tray: a 1U shelf with a honeycomb floor and a
// slot at the front of each side wall that a faceplate drops into from
// above. Built offline once per depth (scripts/generate-tray.ts) and shipped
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
const RETAINING_LIP = 2.8; // solid behind each slot, holding the tab in
const LIP_BACK_Y = SLOT_FRONT_Y + SLOT_WIDTH + RETAINING_LIP; // 7.95

// Rack ears: three slotted holes each at the EIA 1U hole centres (6.35,
// 22.225 and 38.1mm up from the bottom of the U). Slotted rather than
// round because 10-inch racks don't share one published horizontal hole
// spacing — the slot absorbs the difference between frames. M6 clearance.
export const EAR_HOLE_Z = [6.35, 22.225, 38.1];
export const EAR_HOLE_CENTER_X = TRAY_WIDTH / 2 - 15.875 / 2; // mid-rail: 10-inch rails are 15.875mm wide
const EAR_SLOT_LENGTH = 9;
const EAR_HOLE_DIAMETER = 6.6;

// Honeycomb floor — matched to the leftfootLabs frame's foot panel
// (measured from its STL): 3.5mm cells, corner pointing front to back,
// ~2.5mm between cells.
export const HEX_RADIUS = 3.5; // centre to corner
const HEX_WALL = 2.5; // solid between neighbouring cells
const HONEYCOMB_MARGIN = 8; // solid border inside the walls, the front lip and the back edge

// The footprint mark, traced through the honeycomb as a solid outline;
// cells it crosses are clipped, the way the frame panel's cells are
// clipped at the foot's edge. 4mm wide — a 2.5mm outline (the same as the
// walls between cells) blended into the honeycomb and barely read.
// Heel to toe along the tray's depth: 150mm on the 200mm tray, and the
// same 50mm shorter than the tray on the others (75/100/125), so it
// keeps the same proportion on every depth.
export const footLength = (depth: TrayDepth) => depth - 50;
const FOOT_OUTLINE_WIDTH = 4;
// Clipping leaves some slivers too small to print cleanly as holes; any
// hole piece smaller than this (a full cell is ~31.8mm²) stays solid.
const MIN_HOLE_AREA = 4;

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
export function footCenter(depth: TrayDepth): [number, number] {
  const area = areaFor(depth);
  return [0, (area.yMin + area.yMax) / 2];
}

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

// Wall vents: centre Y, and how far up the vent reaches there.
export function ventPositions(depth: TrayDepth): { y: number; top: number }[] {
  const vents: { y: number; top: number }[] = [];
  for (let y = LIP_BACK_Y + 15; y + VENT_WIDTH / 2 <= depth - 12; y += VENT_PITCH) {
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

// Every hole through the floor, in 2D: the honeycomb cells, minus a solid
// band tracing the footprint mark, minus any piece too small to print.
export async function floorHoles(depth: TrayDepth) {
  const { CrossSection } = await loadManifold();
  // Circle with 6 segments = a hexagon with a corner on +X; turning it 30°
  // puts the corner front to back, matching the frame panel.
  const cells = CrossSection.union(
    honeycombCenters(depth).map(([x, y]) => CrossSection.circle(HEX_RADIUS, 6).rotate(30).translate([x, y]))
  );
  const foot = CrossSection.union(
    footprintPolygons(footLength(depth), ...footCenter(depth)).map((poly) => new CrossSection([poly]))
  );
  const half = FOOT_OUTLINE_WIDTH / 2;
  const outline = foot.offset(half, "Round").subtract(foot.offset(-half, "Round"));
  const pieces = cells.subtract(outline).decompose().filter((piece) => piece.area() >= MIN_HOLE_AREA);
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

  const body = Manifold.union([floor, wall, mirrored(wall), cornerBlock, mirrored(cornerBlock), ear, mirrored(ear)]);

  // Faceplate slots: open at the top and toward the face, so the plate's
  // tabs drop straight down into them.
  const slot = box(FACE_WIDTH / 2 - OVERCUT, SLOT_OUTER_X, SLOT_FRONT_Y, SLOT_FRONT_Y + SLOT_WIDTH, SLOT_BOTTOM_Z, H + OVERCUT);

  // Ear slots: a stadium drawn in the X–Z plane, extruded through the ear
  // (rotating the extrusion so it runs along Y).
  const r = EAR_HOLE_DIAMETER / 2;
  const reach = (EAR_SLOT_LENGTH - EAR_HOLE_DIAMETER) / 2;
  const stadium = CrossSection.hull([
    CrossSection.circle(r, 32).translate([-reach, 0]),
    CrossSection.circle(r, 32).translate([reach, 0]),
  ]);
  const earCutDepth = EAR_THICKNESS + 2 * OVERCUT;
  const earSlots = EAR_HOLE_Z.flatMap((z) => {
    const cut = Manifold.extrude(stadium.translate([EAR_HOLE_CENTER_X, z]), earCutDepth)
      .rotate([90, 0, 0]) // extrusion now runs from y = 0 to y = −depth; 2D y became Z
      .translate([0, EAR_THICKNESS + OVERCUT, 0]);
    return [cut, mirrored(cut)];
  });

  const vents = ventPositions(depth).flatMap(({ y, top }) => {
    const vent = box(WALL_INNER_X - OVERCUT, WALL_OUTER_X + OVERCUT, y - VENT_WIDTH / 2, y + VENT_WIDTH / 2, VENT_BOTTOM_Z, top);
    return [vent, mirrored(vent)];
  });

  const tray = body.subtract(Manifold.union([slot, mirrored(slot), ...earSlots, ...vents]));
  if (tray.status() !== "NoError") throw new Error(`Tray geometry is invalid: ${tray.status()}`);
  return tray;
}

// Binary STL from a manifold mesh. Vertices are shared by index in the
// mesh, so every triangle edge lands on exactly the same coordinates as
// its neighbour's — the file re-imports watertight.
export function toBinarySTL(tray: ManifoldT, depth?: TrayDepth): Uint8Array {
  const mesh = tray.getMesh();
  const { vertProperties: p, triVerts, numProp } = mesh;
  const triangles = triVerts.length / 3;
  const out = new DataView(new ArrayBuffer(84 + triangles * 50));
  const header = depth ? `leftfootLabs 10-inch tray, ${depth}mm` : "leftfootLabs 10-inch tray";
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
