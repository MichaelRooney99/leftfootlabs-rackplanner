// Board layouts: where a bare board's mounting holes sit, measured from
// the edge its ports face out of. A carrier plate is made for a layout,
// not for a board, so every board that shares a layout shares one plate
// file (scripts/carrierPlate.ts builds them).
//
// A layout carries its own port-edge offset: "these holes, this far from
// the port edge". Two boards with the same hole pattern but a different
// distance from the port edge get two layouts, so one layout is always
// one plate.
//
// The catalog's boards name their layout by id (devices.board_layout_id
// in the backend). The backend can't import this file (each package
// builds on its own), so it keeps the same list of ids in
// BOARD_LAYOUT_IDS in backend/src/db/seed.ts, and the tests on both sides
// check the list. Keep the two in step.

export interface BoardLayout {
  id: string;
  name: string;
  widthMm: number; // along the port edge
  depthMm: number; // port edge to back edge
  holes: [number, number][]; // from the port edge's left corner: across, back
  holeDiameterMm: number;
  pcbThicknessMm: number;
  cornerRadiusMm: number;
  sources: string[];
  // The port cluster the printed stand-in carries, copied from one real
  // board on this layout, so a stand-in on its plate can be test-fitted
  // through a generated faceplate's opening for that board: across the
  // face from the board's centre (right positive, seen from the front),
  // its top above the board's underside, and how far it reaches past the
  // port edge. Its bottom is the board's top, like a real connector's.
  standInPorts: { boardName: string; fromMm: number; toMm: number; topMm: number; overhangMm: number };
}

// Raspberry Pi Model B layout. From the Pi 5 mechanical drawing: 85 × 56mm,
// holes Ø2.7 on 58 × 49mm, 3.5mm in from the edges at the end away from
// the ports. So, measured from the port edge, the holes sit 23.5 and
// 81.5mm back. Raspberry Pi's Pi 4 model has a 1.6mm board.
//
// Other makers' boards use it too, confirmed from their own models:
// Radxa ROCK 4C+, 5A and 5C; Banana Pi BPI-M5; Hardkernel ODROID-C4;
// Libre Computer Le Potato, Sweet Potato, Alta and Renegade. Le Potato's
// board is 84mm, 1mm short at the port edge, but its holes and connectors
// sit where every other board's do, so its ports still meet the faceplate.
export const RASPBERRY_PI_B: BoardLayout = {
  id: "raspberry-pi-model-b",
  name: "Raspberry Pi Model B layout",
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
  // From Raspberry Pi's own Pi 5 model, the same numbers the catalog's
  // Raspberry Pi 5 carries.
  standInPorts: { boardName: "Raspberry Pi 5", fromMm: -25.75, toMm: 26.45, topMm: 18.74, overhangMm: 3.89 },
};

export const BOARD_LAYOUTS: BoardLayout[] = [RASPBERRY_PI_B];

// Where each layout's printed parts are served from (public/downloads →
// site root); scripts/generate-carrier-plates.ts writes them there.
export const carrierPlateDownloadPath = (layout: BoardLayout) => `/downloads/leftfootlabs-carrier-plate-${layout.id}.stl`;
export const standInDownloadPath = (layout: BoardLayout) => `/downloads/leftfootlabs-stand-in-${layout.id}.stl`;

export function boardLayoutById(id: string): BoardLayout | undefined {
  return BOARD_LAYOUTS.find((layout) => layout.id === id);
}
