import type { Manifold as ManifoldT } from "manifold-3d";
import { GRID_BOSS_DIAMETER, loadManifold } from "./trayGeometry";
import { footprintPolygons } from "./footprint";
import { FACEPLATE_THICKNESS, GRID_FIRST_ROW_Y, GRID_PITCH_X, GRID_PITCH_Y, GRID_TOP_Z } from "../src/lib/trayFit";

// Carrier plates: how a bare board (a Raspberry Pi, a dev kit, a small
// motherboard) mounts on a tray. The plate bolts to the tray's grid of
// heat-set inserts (the footholds) with M3 screws, and the board screws
// to standoffs on the plate with M2.5 screws into M2.5 inserts.
//
// One plate per board model, the same wherever the board sits — so,
// like the trays, plates are generated once and served as files rather
// than built per layout:
// - Side to side, each M3 hole is a slot longer than a grid column, so
//   whatever the board's position, a foothold lands in it.
// - Front to back, the board's port edge sits just behind the
//   faceplate (its ports have to meet the opening), and the grid rows
//   start at the same place on every tray depth.
//
// Plate coordinates: x across the board (0 at its centre), y back from
// the port edge, z up from the plate's underside. Printed as modelled:
// flat on the bed, standoffs up.

export interface BoardMount {
  id: string;
  name: string;
  widthMm: number; // along the port edge
  depthMm: number; // port edge to back edge
  holes: [number, number][]; // from the port edge's left corner: across, back
  holeDiameterMm: number;
  pcbThicknessMm: number;
  cornerRadiusMm: number;
  sources: string[];
}

// Raspberry Pi Model B layout (3B, 3B+, 4B and 5 share it). From the Pi 5
// mechanical drawing: 85 × 56mm, holes Ø2.7 on 58 × 49mm, 3.5mm in from
// the edges at the end away from the ports. So, measured from the port
// edge, the holes sit 23.5 and 81.5mm back. A published 10-inch 2× Pi
// rack mount places its holes the same way.
// PCB thickness isn't on the drawing: 1.6mm (standard board stock) is a
// stand-in until Raspberry Pi's STEP model is measured.
export const RASPBERRY_PI_B: BoardMount = {
  id: "raspberry-pi-model-b",
  name: "Raspberry Pi 4 / 5 (Model B layout)",
  widthMm: 56,
  depthMm: 85,
  holes: [
    [3.5, 23.5],
    [52.5, 23.5],
    [3.5, 81.5],
    [52.5, 81.5],
  ],
  holeDiameterMm: 2.7,
  pcbThicknessMm: 1.6,
  cornerRadiusMm: 3,
  sources: ["https://datasheets.raspberrypi.com/rpi5/raspberry-pi-5-mechanical-drawing.pdf"],
};

export const BOARDS = [RASPBERRY_PI_B];
export const carrierPlateDownloadPath = (board: BoardMount) => `/downloads/leftfootlabs-carrier-plate-${board.id}.stl`;
export const standInDownloadPath = (board: BoardMount) => `/downloads/leftfootlabs-stand-in-${board.id}.stl`;

export const PLATE_THICKNESS = 3;
// Standoffs: tall enough to clear the solder joints under a board and
// the M3 screw heads in the plate's slots. 6.4mm across: a Pi's holes
// are 3.5mm from its edges, so a 7mm standoff would run exactly to the
// plate's edge; 6.4 stays 0.3mm inside it and leaves a 1.45mm wall round
// a 3.5mm insert.
export const STANDOFF_HEIGHT = 5;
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
// The board's port edge sits this far behind the faceplate's back face,
// so its ports reach forward into the faceplate opening.
export const BOARD_FACEPLATE_GAP = 0.5;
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
export function plateSlotRows(board: BoardMount): number[] {
  const rows: number[] = [];
  const edge = PLATE_SLOT_WIDTH / 2 + 1;
  for (let row = GRID_FIRST_ROW_Y; row - BOARD_FRONT_Y <= board.depthMm - edge; row += GRID_PITCH_Y) {
    if (row - BOARD_FRONT_Y >= edge) rows.push(row - BOARD_FRONT_Y);
  }
  return rows;
}

// The plate is screwed down at the first and last rows it covers, as far
// apart as the board allows, so it can't turn.
export function plateScrewRows(board: BoardMount): [number, number] {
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

const holeCentres = (board: BoardMount): [number, number][] => board.holes.map(([x, y]) => [x - board.widthMm / 2, y]);

async function outline(board: BoardMount, thickness: number): Promise<ManifoldT> {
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
export async function keepOuts(board: BoardMount) {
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
export async function fitFootprint(board: BoardMount): Promise<{ length: number; centerY: number }> {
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
export async function plateHoneycomb(board: BoardMount) {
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

export async function generateCarrierPlate(board: BoardMount): Promise<ManifoldT> {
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

  const { CrossSection } = await loadManifold();
  const { length, centerY } = await fitFootprint(board);
  const foot = new CrossSection(plateFootprint(length, centerY));
  const windows = Manifold.extrude(CrossSection.union([foot, await plateHoneycomb(board)]), PLATE_THICKNESS + 2 * OVERCUT).translate([
    0,
    0,
    -OVERCUT,
  ]);
  return body.subtract(Manifold.union([...pilots, ...slots, windows]));
}

// A printed stand-in for a board that isn't on hand: its outline, its
// holes, and a 1mm ridge along the port edge so the front is obvious.
// Enough to check the holes land on the standoffs and the port edge sits
// where the faceplate expects it.
// Its holes print 0.3mm over the board's real size: small printed holes
// come out undersized, and the first stand-in's Ø2.7mm holes took an M2
// screw only just and an M2.5 not at all, where a real (drilled) Pi takes
// M2.5. The board's own data keeps the true 2.7mm.
export const STAND_IN_HOLE_ALLOWANCE = 0.3;
export async function generateStandInBoard(board: BoardMount): Promise<ManifoldT> {
  const { Manifold } = await loadManifold();
  const t = board.pcbThicknessMm;
  const holeRadius = (board.holeDiameterMm + STAND_IN_HOLE_ALLOWANCE) / 2;
  const ridge = Manifold.cube([board.widthMm - 2 * board.cornerRadiusMm, 3, 1]).translate([-(board.widthMm / 2 - board.cornerRadiusMm), 0, t]);
  const holes = holeCentres(board).map(([x, y]) =>
    Manifold.cylinder(t + 1 + 2 * OVERCUT, holeRadius, holeRadius, SEGMENTS).translate([x, y, -OVERCUT])
  );
  return Manifold.union([await outline(board, t), ridge]).subtract(Manifold.union(holes));
}
