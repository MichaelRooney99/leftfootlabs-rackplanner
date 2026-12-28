import type { Device } from "./api";
import { boardAbovePlateMm, type BoardLayout } from "./boardLayouts";
import { DRIVE_FOOTPRINT, driveDepthOnTray, driveMountOf } from "./drives";
import { DEVICE_LIFT, trayDepthOf } from "./trayFit";

// How much of a tray a bare board takes. A board sits on a carrier plate,
// its port edge just behind the faceplate, and its cables need room
// beside and behind it inside the tray:
// - CABLE_ALLOWANCE_MM on its cable side (power and HDMI plugs and the
//   bend in their cables), the side it names; none when it has no
//   side-facing ports.
// - REAR_ALLOWANCE_MM behind it, checked only against the tray's depth.
//   What someone does with the rest of the tray behind a board is theirs
//   to decide; the planner doesn't guess.
// The allowance is part of the board's footprint: nothing else goes in
// it, another board's allowance included.
//
// The same numbers as backend/src/lib/boardFootprint.ts, which the
// server's own layout check uses. Keep the two in step (each side's test
// pins them).
export const CABLE_ALLOWANCE_MM = 25;
export const REAR_ALLOWANCE_MM = 10;
// The board's port edge sits this far behind the faceplate's back face,
// so its connectors reach forward into the faceplate's opening.
export const BOARD_FACEPLATE_GAP_MM = 0.5;

// The stack under a board: the carrier plate rests on the grid bosses,
// and the board on the plate's standoffs, which its layout sets at 5mm
// or 10mm: tall enough to clear what hangs under the board and the M3
// button heads in the plate's slots. (scripts/carrierPlate.ts builds the
// plate from these.)
export const PLATE_THICKNESS = 3;
// The board's underside, measured up from the bottom edge of the
// faceplate (which stands on the tray floor): the bosses' lift, the
// plate, the standoffs (or heatsink). 11mm on 5mm standoffs, 16mm on 10mm.
export function boardUndersideOnFaceplate(layout: BoardLayout): number {
  return DEVICE_LIFT + PLATE_THICKNESS + boardAbovePlateMm(layout);
}

export function isBoard(device: Device): boolean {
  return device.board !== null;
}

// The width a device takes along the shelf's face: the device itself,
// a board plus its cable allowance, or a drive on its plate. Null when
// unmeasured.
export function faceWidthOf(device: Device): number | null {
  const drive = driveMountOf(device.id);
  if (drive) return DRIVE_FOOTPRINT[drive.size].widthMm;
  if (device.widthMm === null) return null;
  if (!device.board || device.board.cableSide === "none") return device.widthMm;
  return device.widthMm + CABLE_ALLOWANCE_MM;
}

// How far into the tray a device reaches behind the faceplate: a board's
// gap, board and rear allowance; a drive's plate and plug; anything else,
// its own depth.
export function depthOnTrayOf(device: Device): number {
  const drive = driveMountOf(device.id);
  if (drive) return driveDepthOnTray(drive.size);
  if (!device.board) return device.depthMm;
  return BOARD_FACEPLATE_GAP_MM + device.depthMm + REAR_ALLOWANCE_MM;
}

// Where the board itself starts along the face, given where its
// footprint starts: past the allowance when the cables go left.
export function boardOffsetInFootprint(device: Device): number {
  return device.board?.cableSide === "left" ? CABLE_ALLOWANCE_MM : 0;
}

// A board's or drive's plate bolts to the grid of footholds that only the
// leftfootLabs trays have.
export const needsMountingGrid = (device: Device | undefined) => !!device && (device.board !== null || driveMountOf(device.id) !== null);
export function shelfHasMountingGrid(shelfId: string): boolean {
  return trayDepthOf(shelfId) !== null;
}

export const NEEDS_GRID_REASON = "Boards and drives mount on a leftfootLabs tray's grid";
