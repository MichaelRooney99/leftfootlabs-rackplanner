import type { Device, PlacedShelf } from "./api";
import { FACE_WIDTH, FACEPLATE_THICKNESS, GRID_FIRST_ROW_Y, GRID_PITCH_X } from "./trayFit";

// Bare drives on a tray. They aren't brand models: every 2.5-inch drive has
// its holes in the same places (SFF-8201), and so does every 3.5-inch one
// (SFF-8301). Each screws to a printed plate by the holes in its sides, and
// the plate bolts to the tray's front row of footholds.
//
// 2.5-inch drives stack: one plate each, the same file every time. The tabs
// line a plate up with the one below, and standoffs hold them together.
//
// The faceplate stays solid in front of a drive: nobody needs to reach it.
//
// scripts/driveMounts.ts builds the plates from these numbers. The room a
// drive takes is also in backend/src/lib/drives.ts, for the server's own
// check. Keep the two in step (each side's test pins them).

export interface DriveMount {
  size: "2.5" | "3.5";
  count: number; // drives in the stack
}

const MOUNT_BY_ID: Record<string, DriveMount> = {
  "drive-2-5in": { size: "2.5", count: 1 },
  "drive-2-5in-x2": { size: "2.5", count: 2 },
  "drive-2-5in-x3": { size: "2.5", count: 3 },
  "drive-2-5in-x4": { size: "2.5", count: 4 },
  "drive-3-5in": { size: "3.5", count: 1 },
};
export const DRIVE_IDS = Object.keys(MOUNT_BY_ID);
export const driveMountOf = (deviceId: string): DriveMount | null => MOUNT_BY_ID[deviceId] ?? null;

// Both drives start this far behind the tray's front, past the screws that
// hold the plate down.
export const DRIVE_FRONT_Y = 24;
// The first M3 and 6-32 screw heads stick out of the plate's sides, so what
// a mount takes along the face is wider than the plate.
export const DRIVE_FOOTPRINT = {
  "2.5": { widthMm: 80, driveDepthMm: 100.35, plugRoomMm: 35 },
  "3.5": { widthMm: 112, driveDepthMm: 147, plugRoomMm: 25 },
} as const;

// How far behind the faceplate a drive reaches, its plug and the bend in its
// cable included.
export function driveDepthOnTray(size: DriveMount["size"]): number {
  const { driveDepthMm, plugRoomMm } = DRIVE_FOOTPRINT[size];
  return DRIVE_FRONT_Y - FACEPLATE_THICKNESS + driveDepthMm + plugRoomMm; // 154.35 and 191
}

// One 2.5-inch plate to the next: the plate's 3mm front and a 5.9mm standoff.
export const STACK_PITCH = 8.9;
export const DRIVE_PLATE_FRONT_THICKNESS = 3;
// Where the slot's round ends are centred, from the plate's middle.
export const DRIVE_SLOT_HALF_TRAVEL = { "2.5": 34.425, "3.5": 49.95 } as const;

export const drivePlateDownloadPath = (size: DriveMount["size"]) => `/downloads/leftfootlabs-drive-plate-${size.replace(".", "-")}in.stl`;

// The two footholds a plate is screwed to, as far apart as its slot reaches,
// for a mount centred at trayX. In tray coordinates.
export function driveFootholds(size: DriveMount["size"], trayX: number): [number, number][] {
  const travel = DRIVE_SLOT_HALF_TRAVEL[size];
  const first = Math.ceil((trayX - travel) / GRID_PITCH_X - 1e-9);
  const last = Math.floor((trayX + travel) / GRID_PITCH_X + 1e-9);
  return [first, last].map((k) => [k * GRID_PITCH_X, GRID_FIRST_ROW_Y]);
}

export interface PlacedDrivePlates extends DriveMount {
  trayX: number; // the mount's centre, from the tray's middle
  footholds: [number, number][];
}

export function placedDrivePlates(placement: PlacedShelf, devicesById: Map<string, Device>): PlacedDrivePlates[] {
  return placement.placedDevices.flatMap(({ deviceId, xPositionMm = 0 }) => {
    const mount = driveMountOf(deviceId);
    if (!mount || !devicesById.has(deviceId)) return [];
    const trayX = xPositionMm + DRIVE_FOOTPRINT[mount.size].widthMm / 2 - FACE_WIDTH / 2;
    return [{ ...mount, trayX, footholds: driveFootholds(mount.size, trayX) }];
  });
}
