import type { Manifold as ManifoldT } from "manifold-3d";
import { loadManifold } from "./trayGeometry";
import { FACEPLATE_THICKNESS, GRID_FIRST_ROW_Y, GRID_PITCH_X, GRID_PITCH_Y, GRID_TOP_Z } from "../src/lib/trayFit";

// Carrier plates: how a bare board (a Raspberry Pi, a dev kit, a small
// motherboard) mounts on a tray. The plate bolts to the tray's grid of
// heat-set inserts (the footholds) with M3 screws, and the board screws
// to standoffs on the plate with M2.5 screws into M2.5 inserts.
//
// One plate per board model, the same wherever the board sits — so,
// like the trays, plates are generated once and served as files rather
// than built per layout:
// - Side to side, each M3 hole is a slot exactly one grid column long,
//   so whatever the board's position, a foothold lands in it.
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
// The board's port edge sits this far behind the faceplate's back face,
// so its ports reach forward into the faceplate opening.
export const BOARD_FACEPLATE_GAP = 0.5;
export const BOARD_FRONT_Y = FACEPLATE_THICKNESS + BOARD_FACEPLATE_GAP; // 5.5, in tray coordinates
const SEGMENTS = 48;
const OVERCUT = 1;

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
  const half = GRID_PITCH_X / 2;
  const slotEnd = (x: number, y: number) =>
    Manifold.cylinder(PLATE_THICKNESS + 2 * OVERCUT, PLATE_SLOT_WIDTH / 2, PLATE_SLOT_WIDTH / 2, SEGMENTS).translate([x, y, -OVERCUT]);
  const slots = plateScrewRows(board).map((y) => Manifold.hull([slotEnd(-half, y), slotEnd(half, y)]));
  return body.subtract(Manifold.union([...pilots, ...slots]));
}

// A printed stand-in for a board that isn't on hand: its outline, its
// holes, and a 1mm ridge along the port edge so the front is obvious.
// Enough to check the holes land on the standoffs and the port edge sits
// where the faceplate expects it.
export async function generateStandInBoard(board: BoardMount): Promise<ManifoldT> {
  const { Manifold } = await loadManifold();
  const t = board.pcbThicknessMm;
  const ridge = Manifold.cube([board.widthMm - 2 * board.cornerRadiusMm, 3, 1]).translate([-(board.widthMm / 2 - board.cornerRadiusMm), 0, t]);
  const holes = holeCentres(board).map(([x, y]) =>
    Manifold.cylinder(t + 1 + 2 * OVERCUT, board.holeDiameterMm / 2, board.holeDiameterMm / 2, SEGMENTS).translate([x, y, -OVERCUT])
  );
  return Manifold.union([await outline(board, t), ridge]).subtract(Manifold.union(holes));
}
