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

export const STANDOFF_HEIGHTS = [5, 10] as const;
export type StandoffHeight = (typeof STANDOFF_HEIGHTS)[number];

export interface BoardLayout {
  id: string;
  name: string;
  widthMm: number; // along the port edge
  depthMm: number; // port edge to back edge
  holes: [number, number][]; // from the port edge's left corner: across, back
  holeDiameterMm: number;
  pcbThicknessMm: number;
  cornerRadiusMm: number;
  // Cut out of the board's outline at its edges, as rectangles from the
  // same corner: [across from, back from, across to, back to]. The
  // printed stand-in follows them; the plate doesn't need to, a
  // standoff's height below the board.
  notches: [number, number, number, number][];
  // How high the plate's standoffs hold the board above it: 5mm, or 10mm
  // when a board's underside needs more (STANDOFF_HEIGHTS). Only two
  // heights, so a stack is one of two sizes whatever the board.
  standoffHeightMm: StandoffHeight;
  // Across, at the top: wide enough for a wall round an M2.5 insert,
  // small enough to stay clear of the board's edge and the parts under
  // it near each hole.
  standoffDiameterMm: number;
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
  notches: [],
  standoffHeightMm: 5,
  // 6.4mm: a 7mm standoff would run exactly to the board's edge (holes
  // 3.5mm in); 6.4 stays 0.3mm inside it.
  standoffDiameterMm: 6.4,
  sources: ["https://datasheets.raspberrypi.com/rpi5/raspberry-pi-5-mechanical-drawing.pdf"],
  // From Raspberry Pi's own Pi 5 model, the same numbers the catalog's
  // Raspberry Pi 5 carries.
  standInPorts: { boardName: "Raspberry Pi 5", fromMm: -25.75, toMm: 26.45, topMm: 18.74, overhangMm: 3.89 },
};

// Hardkernel ODROID-M1S. From Hardkernel's mechanical drawing and 3D model
// (M1S_MAIN_REV1.0_20230906): a 90 × 65mm board, 1.22mm thick, with Ø3.3
// holes that don't make a rectangle, and a notch in the port edge under
// the Ethernet jack, which drops 1.7mm below the board through it (well
// clear of the plate). Its ports face out of the long edge with the
// notch; seen from the front, the microSD and USB OTG are on the
// right-hand side.
//
// 10mm standoffs: the M.2 socket hangs 5.5mm under the board, past 5mm
// ones. An NVMe drive sits in it about 3.8–4.6mm below the board (between
// the socket's contact rows), its chips to about 6mm, right over the
// plate's second row of slots: about 4mm above the plate, 2.3mm over a
// button head. 6.0mm across: a part under the
// board sits 3.19mm from the centre of the hole at (22.8, 9.9).
export const ODROID_M1S: BoardLayout = {
  id: "odroid-m1s",
  name: "ODROID-M1S layout",
  widthMm: 90,
  depthMm: 65,
  holes: [
    [22.8, 9.9],
    [73.4, 13],
    [3.5, 61.5],
    [86.5, 61.5],
  ],
  holeDiameterMm: 3.3,
  pcbThicknessMm: 1.22,
  cornerRadiusMm: 2,
  notches: [[3.2, 0, 16.8, 7.9]],
  standoffHeightMm: 10,
  standoffDiameterMm: 6,
  sources: ["https://wiki.odroid.com/odroid-m1s/hardware/start"],
  // The whole port edge, Ethernet to USB 3.0, from Hardkernel's model.
  standInPorts: { boardName: "Hardkernel ODROID-M1S", fromMm: -44.07, toMm: 44.85, topMm: 9.86, overhangMm: 3.92 },
};

// Libre Computer La Frite (AML-S805X-AC), a 56 × 65mm board with its
// Ethernet, HDMI and micro-USB on a short edge, which faces out; its two
// USB-A ports come out the back edge, inside the tray's standard rear
// allowance, and nothing comes out the sides.
//
// The holes follow Libre's product page, "58mm x 49mm, the same as the
// Raspberry Pi 3 Model A+": 3.5mm in from every edge. Libre's own 3D model
// (PCB V03, 2019-12-28) puts them 3.2mm in, Ø2.5, too tight for an M2.5
// screw; the page's spacing is the one Libre promises fits A+ cases. The
// board's two middle holes (meant for add-on boards) aren't used.
//
// The rest is from the 3D model: 1.2mm board, corners r1, and a cutout in
// the port edge the Ethernet jack sinks into, 3mm below the board (2mm
// above the plate on 5mm standoffs). Standoffs are 5.6mm across: a
// capacitor under the board sits about 3mm from the centre of the back
// right hole (seen from the front).
export const LIBRE_LA_FRITE: BoardLayout = {
  id: "libre-la-frite",
  name: "La Frite layout",
  widthMm: 56,
  depthMm: 65,
  holes: [
    [3.5, 3.5],
    [52.5, 3.5],
    [3.5, 61.5],
    [52.5, 61.5],
  ],
  holeDiameterMm: 2.7,
  pcbThicknessMm: 1.2,
  cornerRadiusMm: 1,
  notches: [
    [15.47, 0, 32.25, 3.5],
    [16.71, 3.5, 31.04, 10.54],
  ],
  standoffHeightMm: 5,
  standoffDiameterMm: 5.6,
  sources: ["https://libre.computer/products/aml-s805x-ac/"],
  // micro-USB, Ethernet and HDMI, from Libre's model.
  standInPorts: { boardName: "Libre Computer La Frite", fromMm: -21.33, toMm: 20.88, topMm: 8.07, overhangMm: 1.89 },
};

export const BOARD_LAYOUTS: BoardLayout[] = [RASPBERRY_PI_B, ODROID_M1S, LIBRE_LA_FRITE];

// Where each layout's printed parts are served from (public/downloads →
// site root); scripts/generate-carrier-plates.ts writes them there.
export const carrierPlateDownloadPath = (layout: BoardLayout) => `/downloads/leftfootlabs-carrier-plate-${layout.id}.stl`;
export const standInDownloadPath = (layout: BoardLayout) => `/downloads/leftfootlabs-stand-in-${layout.id}.stl`;

export function boardLayoutById(id: string): BoardLayout | undefined {
  return BOARD_LAYOUTS.find((layout) => layout.id === id);
}
