// Bare drives: how much of a tray each takes on its printed plate, screw
// heads, plug and cable included. The same numbers as
// frontend/src/lib/drives.ts, which explains them and builds the plates.
// Keep the two in step (each side's test pins them).
const SSD_ROOM = { faceWidthMm: 80, depthOnTrayMm: 154.35 };

const ROOM_BY_ID: Record<string, { faceWidthMm: number; depthOnTrayMm: number }> = {
  "drive-2-5in": SSD_ROOM,
  "drive-2-5in-x2": SSD_ROOM, // stacked, so no wider
  "drive-2-5in-x3": SSD_ROOM,
  "drive-2-5in-x4": SSD_ROOM,
  "drive-3-5in": { faceWidthMm: 112, depthOnTrayMm: 191 },
};

export const driveRoomOf = (deviceId: string) => ROOM_BY_ID[deviceId] ?? null;
