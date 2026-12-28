import type { Device } from "../types/index.js";
import { driveRoomOf } from "./drives.js";

// How much of a tray a bare board takes: the board, CABLE_ALLOWANCE_MM on
// its cable side, and REAR_ALLOWANCE_MM behind it (checked against the
// tray's depth only). The same numbers and rules as
// frontend/src/lib/boardFootprint.ts, which the planner uses while a
// layout is built. Keep the two in step (each side's test pins them).
export const CABLE_ALLOWANCE_MM = 25;
export const REAR_ALLOWANCE_MM = 10;
export const BOARD_FACEPLATE_GAP_MM = 0.5;

// Along the shelf's face: the device, a board plus its cable allowance, or
// a drive on its plate.
export function faceWidthOf(device: Device): number | null {
  const drive = driveRoomOf(device.id);
  if (drive) return drive.faceWidthMm;
  if (device.widthMm === null) return null;
  if (!device.board || device.board.cableSide === "none") return device.widthMm;
  return device.widthMm + CABLE_ALLOWANCE_MM;
}

// Into the tray behind the faceplate.
export function depthOnTrayOf(device: Device): number {
  const drive = driveRoomOf(device.id);
  if (drive) return drive.depthOnTrayMm;
  if (!device.board) return device.depthMm;
  return BOARD_FACEPLATE_GAP_MM + device.depthMm + REAR_ALLOWANCE_MM;
}
