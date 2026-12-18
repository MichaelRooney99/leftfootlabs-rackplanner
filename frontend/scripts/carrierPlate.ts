import type { Manifold as ManifoldT } from "manifold-3d";
import { GRID_BOSS_DIAMETER, loadManifold } from "./trayGeometry";
import { footprintPolygons } from "./footprint";
import { BOARD_LAYOUTS, RASPBERRY_PI_B, carrierPlateDownloadPath, standInDownloadPath, type BoardLayout } from "../src/lib/boardLayouts";
import { BOARD_FACEPLATE_GAP_MM, PLATE_THICKNESS, STANDOFF_HEIGHT } from "../src/lib/boardFootprint";
import { FACEPLATE_THICKNESS, GRID_FIRST_ROW_Y, GRID_PITCH_X, GRID_PITCH_Y, GRID_TOP_Z } from "../src/lib/trayFit";

// Carrier plates: how a bare board (a Raspberry Pi, a dev kit, a small
// motherboard) mounts on a tray. The plate bolts to the tray's grid of
// heat-set inserts (the footholds) with M3 screws, and the board screws
// to standoffs on the plate with M2.5 screws into M2.5 inserts.
//
// One plate per board layout, the same wherever the board sits — so,
// like the trays, plates are generated once and served as files rather
// than built for each rack someone plans:
// - Side to side, each M3 hole is a slot longer than a grid column, so
//   whatever the board's position, a foothold lands in it.
// - Front to back, the board's port edge sits just behind the
//   faceplate (its ports have to meet the opening), and the grid rows
//   start at the same place on every tray depth.
//
// Plate coordinates: x across the board (0 at its centre), y back from
// the port edge, z up from the plate's underside. Printed as modelled:
// flat on the bed, standoffs up.

// Every layout gets a plate. The layouts live with the planner
// (src/lib/boardLayouts.ts), so a plate and the board it's drawn for
// never disagree.
export const BOARDS = BOARD_LAYOUTS;
export { RASPBERRY_PI_B };
// Download paths, plate and standoff heights and the faceplate gap live
// with the planner (src/lib/boardLayouts.ts, src/lib/boardFootprint.ts),
// which needs them too without this file's geometry library.
export { carrierPlateDownloadPath, standInDownloadPath };
export { PLATE_THICKNESS, STANDOFF_HEIGHT };

// Standoffs are 6.4mm across: a Pi's holes are 3.5mm from its edges, so
// a 7mm standoff would run exactly to the plate's edge; 6.4 stays 0.3mm
// inside it and leaves a 1.45mm wall round a 3.5mm insert.
export const STANDOFF_DIAMETER = 6.4;
// For an M2.5 heat-set insert. Provisional: no M2.5 inserts are in hand
// yet — this is the M3 coupon's result scaled to a typical M2.5 insert
// (3.5mm OD), to be settled by a coupon of its own.
export const BOARD_PILOT_DIAMETER = 3.2;
export const BOARD_PILOT_DEPTH = 4.8;
// M3 clearance through the plate.
export const PLATE_SLOT_WIDTH = 3.4;
// Each slot spans two neighbouring footholds edge to edge: from the left
// side of one boss to the right side of the next (25.7 + 9 = 34.7mm). A
// slot exactly one column long, end to end, fitted the bosses on paper
// but was too tight in print once inserts were pressed in, when a board
// sat with a foothold at each end of its slots.
export const PLATE_SLOT_LENGTH = GRID_PITCH_X + GRID_BOSS_DIAMETER;
const SLOT_HALF_TRAVEL = (PLATE_SLOT_LENGTH - PLATE_SLOT_WIDTH) / 2; // slot end-circle centres
// A channel in the plate's underside along each slot, wider than an M3
// insert and narrower than the boss it's pressed into. Inserts pressed by
// hand stand a little proud of their bosses, by differing amounts, and a
// plate resting on them sat high and rocked (the stand-in fit test). With
// the channel the plate rests on the ring of boss plastic round each
// insert, and the screw still clamps the plate straight onto that ring.
// It's 6mm wide at the plate's underside, leaving a 1.5mm ring of a 9mm
// boss.
//
// There's one under every grid row the plate covers, not just the two it's
// screwed at, and each runs the plate's full width: a board can sit
// anywhere across the tray, so any boss in those rows, screwed or not,
// can end up under the plate, including half under its edge.
//
// Its roof slopes at 45° from that 6mm up to the slot's edge, 1.3mm up.
// The plate prints channel-side down, and a flat roof left a ledge either
// side of the slot printed over air, which frayed. At 45° every layer
// rests mostly on the one below. Over a 5mm insert the channel clears
// 0.5mm at its outer edge, more towards the screw.
export const INSERT_CHANNEL_WIDTH = 6;
export const INSERT_CHANNEL_ROOF = (INSERT_CHANNEL_WIDTH - PLATE_SLOT_WIDTH) / 2; // 1.3: the 45° roof's height
// The board's port edge sits this far behind the faceplate's back face,
// so its ports reach forward into the faceplate opening.
export const BOARD_FACEPLATE_GAP = BOARD_FACEPLATE_GAP_MM;
export const BOARD_FRONT_Y = FACEPLATE_THICKNESS + BOARD_FACEPLATE_GAP; // 5.5, in tray coordinates
const SEGMENTS = 48;
const OVERCUT = 1;

// Windows through the plate, to save filament and let air rise past the
// tray's honeycomb under the board: the leftfootLabs footprint in the
// middle, toes toward the ports, and the tray's own honeycomb (3.5mm
// cells, 2.5mm walls) everywhere else there's room. At least
// WINDOW_MARGIN of plate is kept round every standoff, slot and the
// footprint, and PLATE_FRAME along the plate's edges.
export const PLATE_FRAME = 3;
export const WINDOW_MARGIN = 2.5;
const HEX_RADIUS = 3.5;
const HEX_WALL = 2.5;
// Cells clipped smaller than this (a whole one is ~31.8mm²) stay solid.
const MIN_CELL_AREA = 4;

// The grid rows under a board, in plate y: every row the plate covers
// with room for a slot (half its width and 1mm of plate past it).
export function plateSlotRows(board: BoardLayout): number[] {
  const rows: number[] = [];
  const edge = PLATE_SLOT_WIDTH / 2 + 1;
  for (let row = GRID_FIRST_ROW_Y; row - BOARD_FRONT_Y <= board.depthMm - edge; row += GRID_PITCH_Y) {
    if (row - BOARD_FRONT_Y >= edge) rows.push(row - BOARD_FRONT_Y);
  }
  return rows;
}

// The plate is screwed down at the first and last rows it covers, as far
// apart as the board allows, so it can't turn.
export function plateScrewRows(board: BoardLayout): [number, number] {
  const rows = plateSlotRows(board);
  if (rows.length < 2) throw new Error(`${board.id} is too short to reach two grid rows.`);
  return [rows[0], rows[rows.length - 1]];
}

// For a board centred at trayX, the grid column its screws land in —
// the one inside the plate's centred, one-column-long slots.
export function footholdUnder(trayX: number): number {
  return Math.round(trayX / GRID_PITCH_X) * GRID_PITCH_X;
}

// Height of the board's underside above the tray's underside: boss tops,
// plate, standoffs.
export const boardBottomZ = () => GRID_TOP_Z + PLATE_THICKNESS + STANDOFF_HEIGHT; // 13.5

const holeCentres = (board: BoardLayout): [number, number][] => board.holes.map(([x, y]) => [x - board.widthMm / 2, y]);

async function outline(board: BoardLayout, thickness: number): Promise<ManifoldT> {
  const { CrossSection, Manifold } = await loadManifold();
  const r = board.cornerRadiusMm;
  const [hw, d] = [board.widthMm / 2, board.depthMm];
  const corners = [
    [-hw + r, r],
    [hw - r, r],
    [hw - r, d - r],
    [-hw + r, d - r],
  ].map(([x, y]) => CrossSection.circle(r, SEGMENTS).translate([x, y]));
  return Manifold.extrude(CrossSection.hull(corners), thickness);
}

type Pt = [number, number];

// The footprint as it's cut through a plate: centred across it, toes
// forward (toward the port edge) — turned 180° from how footprint.ts
// draws it, a rotation, so it still reads as a left foot from above.
export function plateFootprint(length: number, centerY: number): Pt[][] {
  return footprintPolygons(length, 0, 0).map((poly) => poly.map(([x, y]) => [-x, centerY - y] as Pt));
}

// Everything the windows have to stay clear of, as circles and
// rectangles grown by WINDOW_MARGIN: standoffs and slots.
export async function keepOuts(board: BoardLayout) {
  const { CrossSection } = await loadManifold();
  const half = SLOT_HALF_TRAVEL;
  const standoffs = holeCentres(board).map(([x, y]) => CrossSection.circle(STANDOFF_DIAMETER / 2, SEGMENTS).translate([x, y]));
  const slots = plateScrewRows(board).map((y) =>
    CrossSection.hull([
      CrossSection.circle(PLATE_SLOT_WIDTH / 2, SEGMENTS).translate([-half, y]),
      CrossSection.circle(PLATE_SLOT_WIDTH / 2, SEGMENTS).translate([half, y]),
    ])
  );
  return CrossSection.union([...standoffs, ...slots]).offset(WINDOW_MARGIN, "Round", 2, SEGMENTS);
}

// The largest footprint (to 0.5mm) that fits inside the plate's frame and
// clear of every keep-out, and where its centre sits.
export async function fitFootprint(board: BoardLayout): Promise<{ length: number; centerY: number }> {
  const { CrossSection } = await loadManifold();
  const inner = CrossSection.square([board.widthMm - 2 * PLATE_FRAME, board.depthMm - 2 * PLATE_FRAME]).translate([
    -board.widthMm / 2 + PLATE_FRAME,
    PLATE_FRAME,
  ]);
  const blocked = await keepOuts(board);
  let best = { length: 0, centerY: 0 };
  for (let length = 20; length <= board.depthMm; length += 0.5) {
    for (let centerY = PLATE_FRAME + length / 2; centerY <= board.depthMm - PLATE_FRAME - length / 2; centerY += 0.5) {
      const foot = new CrossSection(plateFootprint(length, centerY));
      const outside = foot.subtract(inner).area();
      if (outside < 1e-6 && foot.intersect(blocked).area() < 1e-6) best = { length, centerY };
    }
  }
  if (best.length === 0) throw new Error(`No room for a footprint on ${board.id}'s plate.`);
  return best;
}

// The honeycomb: cells on a lattice centred on the plate, clipped to the
// frame and kept WINDOW_MARGIN clear of the standoffs, slots and footprint.
export async function plateHoneycomb(board: BoardLayout) {
  const { CrossSection } = await loadManifold();
  const { length, centerY } = await fitFootprint(board);
  const inner = CrossSection.square([board.widthMm - 2 * PLATE_FRAME, board.depthMm - 2 * PLATE_FRAME]).translate([
    -board.widthMm / 2 + PLATE_FRAME,
    PLATE_FRAME,
  ]);
  const foot = new CrossSection(plateFootprint(length, centerY)).offset(WINDOW_MARGIN, "Round", 2, 48);
  const allowed = inner.subtract(await keepOuts(board)).subtract(foot);
  const dx = HEX_RADIUS * Math.sqrt(3) + HEX_WALL;
  const dy = (dx * Math.sqrt(3)) / 2;
  const cells = [];
  for (let row = -10; row <= 10; row++) {
    const y = board.depthMm / 2 + row * dy;
    for (let col = -6; col <= 6; col++) {
      const x = col * dx + (row % 2 ? dx / 2 : 0);
      cells.push(CrossSection.circle(HEX_RADIUS, 6).rotate(30).translate([x, y]));
    }
  }
  const pieces = CrossSection.union(cells).intersect(allowed).decompose().filter((piece) => piece.area() >= MIN_CELL_AREA);
  return CrossSection.union(pieces);
}

export async function generateCarrierPlate(board: BoardLayout): Promise<ManifoldT> {
  const { Manifold } = await loadManifold();
  const top = PLATE_THICKNESS + STANDOFF_HEIGHT;
  const standoffs = holeCentres(board).map(([x, y]) =>
    Manifold.cylinder(top, STANDOFF_DIAMETER / 2, STANDOFF_DIAMETER / 2, SEGMENTS).translate([x, y, 0])
  );
  const body = Manifold.union([await outline(board, PLATE_THICKNESS), ...standoffs]);

  const pilots = holeCentres(board).map(([x, y]) =>
    Manifold.cylinder(BOARD_PILOT_DEPTH + OVERCUT, BOARD_PILOT_DIAMETER / 2, BOARD_PILOT_DIAMETER / 2, SEGMENTS).translate([x, y, top - BOARD_PILOT_DEPTH])
  );
  const half = SLOT_HALF_TRAVEL;
  const slotEnd = (x: number, y: number) =>
    Manifold.cylinder(PLATE_THICKNESS + 2 * OVERCUT, PLATE_SLOT_WIDTH / 2, PLATE_SLOT_WIDTH / 2, SEGMENTS).translate([x, y, -OVERCUT]);
  const slots = plateScrewRows(board).map((y) => Manifold.hull([slotEnd(-half, y), slotEnd(half, y)]));
  // A cone per slot end, 45° sides: OVERCUT below the plate it's wider by
  // OVERCUT, so the slope passes exactly through 6mm at the underside.
  const channelEnd = (x: number, y: number) =>
    Manifold.cylinder(INSERT_CHANNEL_ROOF + OVERCUT, INSERT_CHANNEL_WIDTH / 2 + OVERCUT, PLATE_SLOT_WIDTH / 2, SEGMENTS).translate([x, y, -OVERCUT]);
  const across = board.widthMm / 2 + INSERT_CHANNEL_WIDTH; // past the plate's sides
  const channels = plateSlotRows(board).map((y) => Manifold.hull([channelEnd(-across, y), channelEnd(across, y)]));

  const { CrossSection } = await loadManifold();
  const { length, centerY } = await fitFootprint(board);
  const foot = new CrossSection(plateFootprint(length, centerY));
  const windows = Manifold.extrude(CrossSection.union([foot, await plateHoneycomb(board)]), PLATE_THICKNESS + 2 * OVERCUT).translate([
    0,
    0,
    -OVERCUT,
  ]);
  return body.subtract(Manifold.union([...pilots, ...slots, ...channels, windows]));
}

// A printed stand-in for a board that isn't on hand: its outline, its
// holes, and a block where one real board's connectors are (the layout's
// standInPorts), which also shows which edge is the front. On its plate
// in a tray, the block should pass through that board's opening in a
// generated faceplate with about 0.5mm of play all round. That checks
// the whole height stack (bosses, plate, standoffs, board) and the
// opening together, without the real board.
//
// The block is a shell, open at the back, to save filament. The part of
// it past the port edge hangs 1.6mm over the bed: print with supports on,
// build plate only, as for the faceplate.
// Its holes print 0.3mm over the board's real size: small printed holes
// come out undersized, and the first stand-in's Ø2.7mm holes took an M2
// screw only just and an M2.5 not at all, where a real (drilled) Pi takes
// M2.5. The board's own data keeps the true 2.7mm.
export const STAND_IN_HOLE_ALLOWANCE = 0.3;
export const STAND_IN_PORT_DEPTH = 12; // how far the port block reaches back onto the board
export const STAND_IN_PORT_WALL = 1.6;
export async function generateStandInBoard(board: BoardLayout): Promise<ManifoldT> {
  const { Manifold } = await loadManifold();
  const t = board.pcbThicknessMm;
  const holeRadius = (board.holeDiameterMm + STAND_IN_HOLE_ALLOWANCE) / 2;
  const holes = holeCentres(board).map(([x, y]) =>
    Manifold.cylinder(t + 1 + 2 * OVERCUT, holeRadius, holeRadius, SEGMENTS).translate([x, y, -OVERCUT])
  );
  // Plate x runs left to right as seen from the front, so the ports'
  // "right of centre" is +x; y runs back from the port edge.
  const p = board.standInPorts;
  const [w, d, h] = [p.toMm - p.fromMm, p.overhangMm + STAND_IN_PORT_DEPTH, p.topMm - t];
  const wall = STAND_IN_PORT_WALL;
  const outer = Manifold.cube([w, d, h]).translate([p.fromMm, -p.overhangMm, t]);
  // Hollow: open underneath (onto the board, and over the bed past its
  // edge, so only the walls hang there) and at the back.
  const inner = Manifold.cube([w - 2 * wall, d + OVERCUT, h - wall + OVERCUT]).translate([p.fromMm + wall, -p.overhangMm + wall, t - OVERCUT]);
  const block = outer.subtract(inner);
  return Manifold.union([await outline(board, t), block]).subtract(Manifold.union(holes));
}
