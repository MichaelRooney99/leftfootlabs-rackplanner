import type { Device, PlacedShelf } from "./api";
import { BOARD_FACEPLATE_GAP_MM, boardOffsetInFootprint } from "./boardFootprint";
import { boardLayoutById, holeSupportRadiusMm, type BoardLayout } from "./boardLayouts";
import { FACE_WIDTH, FACEPLATE_THICKNESS, GRID_BOSS_DIAMETER, GRID_FIRST_ROW_Y, GRID_PITCH_X, GRID_PITCH_Y } from "./trayFit";

// Where a carrier plate sits on a tray and which footholds it bolts to.
// scripts/carrierPlate.ts builds the plates from these numbers and the
// preview draws them from the same ones. Plain math, no geometry library.
//
// Plate coordinates: x across the board (0 at its centre), y back from the
// port edge.

// M3 clearance through the plate.
export const PLATE_SLOT_WIDTH = 3.4;
// The shortest a slot can be: two neighbouring footholds edge to edge,
// from the left side of one boss to the right side of the next (25.7 + 9
// = 34.7mm), so a foothold lands in it wherever the board sits. A slot
// exactly one column long fitted the bosses on paper but was too tight in
// print once inserts were pressed in.
export const PLATE_SLOT_LENGTH = GRID_PITCH_X + GRID_BOSS_DIAMETER;
// The slots actually run to PLATE_FRAME from the plate's sides (50mm on a
// Pi). Their 45° insert channels (below) close round the slot's ends, so
// the longer the slot, the less of the plate's underside can land on a
// proud insert, and nowhere does the channel's roof go flat: a flat roof
// past the end of a shorter slot printed as spaghetti.
export function plateSlotHalfTravel(board: BoardLayout): number {
  const travel = board.widthMm / 2 - PLATE_FRAME - PLATE_SLOT_WIDTH / 2; // slot end-circle centres
  if (2 * travel + PLATE_SLOT_WIDTH < PLATE_SLOT_LENGTH) throw new Error(`${board.id} is too narrow for a ${PLATE_SLOT_LENGTH}mm slot.`);
  return travel;
}
// Plate kept solid round its edge (past the slots' ends, outside the
// honeycomb), and round every standoff and slot.
export const PLATE_FRAME = 3;
export const WINDOW_MARGIN = 2.5;

// The board's port edge sits this far behind the faceplate's back face,
// so its ports reach forward into the faceplate opening.
export const BOARD_FACEPLATE_GAP = BOARD_FACEPLATE_GAP_MM;
export const BOARD_FRONT_Y = FACEPLATE_THICKNESS + BOARD_FACEPLATE_GAP; // 5.5, in tray coordinates

export const holeCentres = (board: BoardLayout): [number, number][] => board.holes.map(([x, y]) => [x - board.widthMm / 2, y]);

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

// Where each slot runs, row by row: [from, to] are its end-circle
// centres, across the plate from its centre. A slot runs nearly the
// plate's width, unless a standoff or a notch stands in a row: then it
// takes the longest stretch between them, keeping WINDOW_MARGIN of plate
// round each standoff. That stretch still
// has to be PLATE_SLOT_LENGTH long, to be sure of a foothold; a row with
// no stretch that long gets no slot.
// For a board on its own heatsink, the strips its rails stand on: [from,
// to] across the plate from its centre, each running the plate's depth.
export function railStripRects(board: BoardLayout): [number, number][] {
  if (board.mount.kind !== "heatsink") return [];
  const { widthMm, insetMm } = board.mount.railStrips;
  const half = board.widthMm / 2;
  return [
    [-half + insetMm, -half + insetMm + widthMm],
    [half - insetMm - widthMm, half - insetMm],
  ];
}

export interface PlateSlot {
  y: number;
  from: number;
  to: number;
}
export function plateSlots(board: BoardLayout): PlateSlot[] {
  const r = PLATE_SLOT_WIDTH / 2;
  const travel = plateSlotHalfTravel(board);
  const keepOff = holeSupportRadiusMm(board) + WINDOW_MARGIN + r;
  const slots: PlateSlot[] = [];
  for (const y of plateSlotRows(board)) {
    const blocked: [number, number][] = [];
    for (const [x, hy] of holeCentres(board)) {
      const dy = Math.abs(hy - y);
      if (dy < keepOff) {
        const dx = Math.sqrt(keepOff ** 2 - dy ** 2);
        blocked.push([x - dx, x + dx]);
      }
    }
    // and no slot under the strips (they'd print over it)
    for (const [x0, x1] of railStripRects(board)) blocked.push([x0 - r - WINDOW_MARGIN, x1 + r + WINDOW_MARGIN]);
    let best: [number, number] | null = null;
    let from = -travel;
    for (const [lo, hi] of [...blocked.sort((a, b) => a[0] - b[0]), [travel, Infinity] as [number, number]]) {
      const to = Math.min(lo, travel);
      if (to > from && (!best || to - from > best[1] - best[0])) best = [from, to];
      from = Math.max(from, hi);
    }
    if (best && best[1] - best[0] + PLATE_SLOT_WIDTH >= PLATE_SLOT_LENGTH - 1e-9) slots.push({ y, from: best[0], to: best[1] });
  }
  return slots;
}

// The plate is screwed down at the first and last rows with a slot, as
// far apart as the board allows, so it can't turn.
export function plateScrewRows(board: BoardLayout): [number, number] {
  const rows = plateSlots(board).map((slot) => slot.y);
  if (rows.length < 2) throw new Error(`${board.id}'s plate has fewer than two rows with a slot.`);
  return [rows[0], rows[rows.length - 1]];
}

// For a board centred at trayX, the grid column nearest its centre:
// inside a full-width slot, which reaches more than a column either way.
// (A slot shortened round a standoff is still PLATE_SLOT_LENGTH long, so
// some foothold lands in it, if not always this one.)
export function footholdUnder(trayX: number): number {
  return Math.round(trayX / GRID_PITCH_X) * GRID_PITCH_X;
}

// The footholds a plate is screwed to, for a board centred at trayX: one in
// each screw row, the nearest to the board's centre that its slot reaches.
// In tray coordinates (x from the tray's middle, y back from its front).
export function plateFootholds(board: BoardLayout, trayX: number): [number, number][] {
  const screwRows = plateScrewRows(board);
  return plateSlots(board)
    .filter((slot) => screwRows.includes(slot.y))
    .map((slot) => {
      const columns: number[] = [];
      for (let k = Math.ceil((trayX + slot.from) / GRID_PITCH_X - 1e-9); k * GRID_PITCH_X <= trayX + slot.to + 1e-9; k++) columns.push(k * GRID_PITCH_X);
      columns.sort((a, b) => Math.abs(a - trayX) - Math.abs(b - trayX));
      return [columns[0], BOARD_FRONT_Y + slot.y];
    });
}

export interface PlacedCarrierPlate {
  layout: BoardLayout;
  deviceName: string;
  trayX: number; // the board's centre, from the tray's middle
  footholds: [number, number][];
}

// Every carrier plate a shelf needs, where it sits.
export function placedCarrierPlates(placement: PlacedShelf, devicesById: Map<string, Device>): PlacedCarrierPlate[] {
  return placement.placedDevices.flatMap((placed) => {
    const device = devicesById.get(placed.deviceId);
    const layout = device?.board ? boardLayoutById(device.board.layoutId) : undefined;
    if (!device || !layout || device.widthMm === null) return [];
    const trayX = (placed.xPositionMm ?? 0) + boardOffsetInFootprint(device) + device.widthMm / 2 - FACE_WIDTH / 2;
    return [{ layout, deviceName: device.name, trayX, footholds: plateFootholds(layout, trayX) }];
  });
}
