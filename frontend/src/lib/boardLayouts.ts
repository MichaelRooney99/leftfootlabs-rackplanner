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

// How a board stands on its plate.
// - standoffs: the plate's own standoffs hold the bare board, 5mm or 10mm
//   high (only two heights, so a stack is one of two sizes whatever the
//   board), with an M2.5 insert in each. The diameter is wide enough for a
//   wall round the insert, small enough to clear the board's edge and the
//   parts under it near each hole. Where the parts are too close for an
//   insert's wall, selfTapping gives the standoffs a plain pilot instead,
//   the whole standoff deep, that the named screw cuts its own thread in.
// - heatsink: the board comes on a heatsink that stands on the plate by
//   itself (its rails), so the layout's outline is the heatsink's. The
//   plate has posts under the board's holes; longer M3 screws go down
//   through the board and the heatsink's threaded holes and cut their own
//   thread in a plain pilot in each post. The rails stand on two raised
//   strips along the plate's sides, so the heatsink's fins clear the heads
//   of the plate's own screws in the slots below. heightMm is the board's
//   underside above the plate.
export interface RailStrips {
  heightMm: number;
  widthMm: number;
  insetMm: number; // from the plate's side edge
}
export interface SelfTapping {
  pilotDiameterMm: number;
  screw: string;
}
export type PlateMount =
  | { kind: "standoffs"; heightMm: StandoffHeight; diameterMm: number; selfTapping?: SelfTapping }
  | {
      kind: "heatsink";
      heightMm: number;
      railStrips: RailStrips;
      postHeightMm: number;
      postDiameterMm: number;
      pilotDiameterMm: number;
      screw: string;
    };

// The board's underside above the plate, either way.
export const boardAbovePlateMm = (layout: BoardLayout) => layout.mount.heightMm;
// The radius of what stands under each hole: a standoff or a post.
export const holeSupportRadiusMm = (layout: BoardLayout) =>
  (layout.mount.kind === "standoffs" ? layout.mount.diameterMm : layout.mount.postDiameterMm) / 2;

export interface BoardLayout {
  id: string;
  name: string;
  widthMm: number; // along the port edge
  depthMm: number; // port edge to back edge
  holes: [number, number][]; // from the port edge's left corner (the heatsink's, if any): across, back
  holeDiameterMm: number;
  pcbThicknessMm: number;
  cornerRadiusMm: number;
  // Cut out of the board's outline at its edges, as rectangles from the
  // same corner: [across from, back from, across to, back to]. The
  // printed stand-in follows them; the plate doesn't need to, a
  // standoff's height below the board.
  notches: [number, number, number, number][];
  mount: PlateMount;
  sources: string[];
  // The port cluster the printed stand-in carries, copied from one real
  // board on this layout, so a stand-in on its plate can be test-fitted
  // through a generated faceplate's opening for that board: across the
  // face from the board's centre (right positive, seen from the front),
  // its top above the board's underside, and how far it reaches past the
  // port edge. Its bottom is the board's top, like a real connector's.
  // Null for a layout with no stand-in (a board on its own heatsink).
  standInPorts: { boardName: string; fromMm: number; toMm: number; topMm: number; overhangMm: number } | null;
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
  // 6.4mm across: a 7mm standoff would run exactly to the board's edge
  // (holes 3.5mm in); 6.4 stays 0.3mm inside it.
  mount: { kind: "standoffs", heightMm: 5, diameterMm: 6.4 },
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
  mount: { kind: "standoffs", heightMm: 10, diameterMm: 6 },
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
  mount: { kind: "standoffs", heightMm: 5, diameterMm: 5.6 },
  sources: ["https://libre.computer/products/aml-s805x-ac/"],
  // micro-USB, Ethernet and HDMI, from Libre's model.
  standInPorts: { boardName: "Libre Computer La Frite", fromMm: -21.33, toMm: 20.88, topMm: 8.07, overhangMm: 1.89 },
};

// Hardkernel ODROID-N2+, on its own heatsink. The layout's outline is the
// heatsink: 100 × 91mm, the 90 × 90mm board inside it 5mm in from each
// side and 0.5mm back from its front. Hardkernel's heatsink drawing
// (N2_BODY, 2020-07-07): 19mm tall, its two side rails standing 6mm below
// a 3mm base, eight M3 tapped holes through it: four the board screws
// into (83.5 × 58mm apart) and four of its own (a 71.5mm square, unused).
// The board's underside sits 12mm above the heatsink's feet, whose fins
// end only 1mm above them: less than an M3 button head (1.65mm), so the
// rails stand on 1.5mm strips along the plate's sides (x 1 to 5mm in, under
// the rail feet at 2.3 to 4mm), leaving 0.85mm over a plate screw's head
// anywhere along a slot. The board's underside is 13.5mm above the plate.
//
// The board's holes and ports, from the SBC Model Framework (hominoids),
// marked verified there and built from Hardkernel's drawings and a
// measured board; its heatsink matches Hardkernel's drawing. Holes 3mm in
// from the left edge and 3.5mm from the right, 28.5 and 86.5mm back from
// the port edge.
//
// The plate's posts are 7.5mm tall, filling the space from the plate to
// the heatsink's base, and 6mm across: 1mm clear of the rail on the near
// side, against the strip, so the rails can't slide sideways. M3 × 12mm button heads replace the board's own screws: through the
// 1.7mm board, the 3mm gap under it and the 3mm base, about 4mm into the
// post, cutting their own thread in its Ø2.5 pilot.
export const ODROID_N2_PLUS: BoardLayout = {
  id: "odroid-n2-plus",
  name: "ODROID-N2+ layout",
  widthMm: 100,
  depthMm: 91,
  holes: [
    [8, 29],
    [91.5, 29],
    [8, 87],
    [91.5, 87],
  ],
  holeDiameterMm: 3,
  pcbThicknessMm: 1.7,
  cornerRadiusMm: 1,
  notches: [],
  mount: {
    kind: "heatsink",
    heightMm: 13.5,
    railStrips: { heightMm: 1.5, widthMm: 4, insetMm: 1 },
    postHeightMm: 7.5,
    postDiameterMm: 6,
    pilotDiameterMm: 2.5,
    screw: "M3 × 12mm button-head screws",
  },
  sources: ["https://wiki.odroid.com/odroid-n2/odroid-n2", "https://www.hardkernel.com/shop/odroid-n2-with-4gbyte-ram-2", "https://github.com/hominoids/SBC_Model_Framework"],
  standInPorts: null,
};

// LattePanda 3 Delta, ports to the front at its RJ45/HDMI end. From
// LattePanda's own 3D model (LattePanda_3_Delta_3D_Model_V1_1_202210): a
// 125 × 78mm board, 1.2mm thick, corners 3mm round, Ø3.2 holes 3.5mm in
// from every edge (118 × 71mm apart), the same as LattePanda's Eagle
// library and a community case. The RJ45 sits down through a notch in the
// port edge, 15mm across and 10.6mm deep.
//
// 10mm standoffs: the M.2 B-key and M-key sockets hang under the board,
// with parts down to 5.7mm. Those sockets come within 2.85 and 3.3mm of
// the two back holes' centres, and an M.2 card in the B-key slot within
// 2.76mm, so there's no room for an insert's wall: the standoffs are 5mm
// across (0.26mm clear of the card) with a plain Ø2.5 pilot, and M3 ×
// 8mm button heads cut their own thread in them, through the 1.2mm board
// and about 6.8mm into the standoff. The holes are sized for M3.
//
// The stand-in's ports, seen from the front, left to right: USB-C, the
// audio jack (4.3mm past the port edge), RJ45, HDMI. The RJ45 and audio
// jack are from LattePanda's model; its HDMI and USB-C shells aren't in
// it (only their pads), so their edges come from the openings of a
// community case (Printables), which agree with LattePanda's pads to
// within 0.7mm. The RJ45 is the tallest, 9.69mm above the underside.
export const LATTEPANDA_3_DELTA: BoardLayout = {
  id: "lattepanda-3-delta",
  name: "LattePanda 3 Delta layout",
  widthMm: 78,
  depthMm: 125,
  holes: [
    [3.5, 3.5],
    [74.5, 3.5],
    [3.5, 121.5],
    [74.5, 121.5],
  ],
  holeDiameterMm: 3.2,
  pcbThicknessMm: 1.2,
  cornerRadiusMm: 3,
  notches: [
    [33.31, 0, 48.29, 2.79],
    [33.99, 2.79, 47.6, 10.57],
  ],
  mount: { kind: "standoffs", heightMm: 10, diameterMm: 5, selfTapping: { pilotDiameterMm: 2.5, screw: "M3 × 8mm button-head screws" } },
  sources: ["https://docs.lattepanda.com/content/3rd_delta_edition/specification/", "https://www.dfrobot.com/product-2594.html"],
  standInPorts: { boardName: "LattePanda 3 Delta", fromMm: -30.42, toMm: 29.42, topMm: 9.69, overhangMm: 4.3 },
};

// Orange Pi Zero 3, ports to the front along one 55mm edge. From Orange
// Pi's own 3D model (OrangePiZero3, 2023-07-15) and PCB artwork (ZERO3
// V1.3 panel): a 55 × 50.2mm board, 1.2mm thick, corners 2mm round, Ø3
// holes 49.9 × 45.1mm apart, 2.55mm in from every edge (the artwork's
// pads: 49.94 × 45.06). Parts under the board reach 2.57mm (the header
// pins), so 5mm standoffs. They're 5.6mm across, like La Frite's: wide
// enough for an M2.5 insert's wall, and with the holes so near the edge
// they reach 0.25mm past it; the nearest part underneath, the GPIO
// header's pins, is 4.3mm from a hole's centre. The model's expansion
// board, plugged in underneath, isn't counted.
//
// The stand-in's ports, seen from the front, left to right: USB-C,
// micro-HDMI, USB-A, RJ45; the USB-A is the tallest, 13.7mm above the
// board, and reaches 1.1mm past the port edge.
export const ORANGE_PI_ZERO_3: BoardLayout = {
  id: "orange-pi-zero-3",
  name: "Orange Pi Zero 3 layout",
  widthMm: 55,
  depthMm: 50.2,
  holes: [
    [2.55, 2.55],
    [52.45, 2.55],
    [2.55, 47.65],
    [52.45, 47.65],
  ],
  holeDiameterMm: 3,
  pcbThicknessMm: 1.2,
  cornerRadiusMm: 2,
  notches: [],
  mount: { kind: "standoffs", heightMm: 5, diameterMm: 5.6 },
  sources: ["http://www.orangepi.org/html/hardWare/computerAndMicrocontrollers/details/Orange-Pi-Zero-3.html", "http://www.orangepi.org/html/serviceAndSupport/index.html"],
  standInPorts: { boardName: "Orange Pi Zero 3", fromMm: -21.37, toMm: 21.5, topMm: 14.9, overhangMm: 1.1 },
};

// Orange Pi 5, ports to the front at its RJ45/USB end. From Orange Pi's
// own 3D model (OPi5_pcb_asm, 2023-08-09): a 100 × 61.8mm board, 1.2mm
// thick, corners 1.27mm round, Ø2.9 holes 55.89 × 93.86mm apart, about
// 3mm in from the edges (2.99 and 3.15mm from the ends, 2.86 and 3.05
// from the sides), the same as three community designs to within
// 0.15mm. 10mm standoffs: its M.2 socket and drive underneath reach
// 4.9mm. 5.6mm across, inside the board's edge; the nearest part
// underneath is 4.6mm from a hole's centre.
//
// The stand-in's ports, seen from the front, left to right: a vertical
// USB 3.0, the RJ45, two stacked USB 2.0. The USB 2.0 pair is the
// tallest, 16.21mm above the board; the RJ45 reaches 2.61mm past the
// port edge. Its USB-C ports, HDMI and audio jack face out the left side.
export const ORANGE_PI_5: BoardLayout = {
  id: "orange-pi-5",
  name: "Orange Pi 5 layout",
  widthMm: 61.8,
  depthMm: 100,
  holes: [
    [3.05, 2.99],
    [58.94, 2.99],
    [3.05, 96.85],
    [58.94, 96.85],
  ],
  holeDiameterMm: 2.9,
  pcbThicknessMm: 1.2,
  cornerRadiusMm: 1.27,
  notches: [],
  mount: { kind: "standoffs", heightMm: 10, diameterMm: 5.6 },
  sources: ["http://www.orangepi.org/html/hardWare/computerAndMicrocontrollers/details/Orange-Pi-5.html", "http://www.orangepi.org/html/serviceAndSupport/index.html"],
  standInPorts: { boardName: "Orange Pi 5", fromMm: -22.32, toMm: 24.36, topMm: 17.41, overhangMm: 2.61 },
};

// Orange Pi 5 Plus, ports to the front along one 100mm edge. From Orange
// Pi's own 3D model (PI_MINI_PC_ASM, 2023-07-18): a 100 × 75mm board,
// 1.6mm thick, corners 1.5mm round, with a 0.8mm notch in the back edge.
// Ø3.2 holes 87.08 × 49.21mm apart, set inboard: 9.81 and 3.11mm in from
// the sides, 19.63mm back from the port edge (6.16 from the back), the
// same as two community cases. 10mm standoffs: its M.2 2280 SSD hangs
// 6.39mm under the board. 5.6mm across, 0.3mm inside the edge nearest
// the holes; the nearest part underneath is 4.27mm from a hole's centre.
//
// The stand-in's ports, seen from the front, left to right: a USB stack,
// three HDMI (two out, one in), the dual RJ45, a USB-C; 95.5mm of the
// edge. The tallest are 18.05mm above the underside; the RJ45 pair drops
// 1.75mm below the board where it overhangs, and the HDMI reach 4.12mm
// past the port edge. The second USB stack, the power USB-C and the audio
// jack face the back.
export const ORANGE_PI_5_PLUS: BoardLayout = {
  id: "orange-pi-5-plus",
  name: "Orange Pi 5 Plus layout",
  widthMm: 100,
  depthMm: 75,
  holes: [
    [9.81, 19.63],
    [96.89, 19.63],
    [9.81, 68.84],
    [96.89, 68.84],
  ],
  holeDiameterMm: 3.2,
  pcbThicknessMm: 1.6,
  cornerRadiusMm: 1.5,
  notches: [[50.31, 74.2, 60.91, 75]],
  mount: { kind: "standoffs", heightMm: 10, diameterMm: 5.6 },
  sources: ["http://www.orangepi.org/html/hardWare/computerAndMicrocontrollers/details/Orange-Pi-5-plus.html", "http://www.orangepi.org/html/serviceAndSupport/index.html"],
  standInPorts: { boardName: "Orange Pi 5 Plus", fromMm: -48.15, toMm: 47.38, topMm: 18.05, overhangMm: 4.12 },
};

// Radxa ROCK 5B and 5B+, ports to the front along one 100mm edge. One
// plate for both: Radxa's own models (ROCK 5B v1.42 and v1.46, ROCK 5B+
// v1.2) put the same holes in the same place, Radxa's v1.3 drawing too:
// 93.15 × 49.0mm apart, 3.5mm in from the sides and the back, 21.67mm
// back from the port edge (21.64 on the 5B+). Both boards 100.2 × 74.24 ×
// 1.6mm, corners 3mm round. The 5B's holes are Ø3.5, the 5B+'s Ø2.7.
// 10mm standoffs: parts under the 5B reach 5.72mm (3.93 under the 5B+);
// 5.6mm across, the nearest part underneath 3.14mm from a hole's centre.
//
// The stand-in's ports are the 5B's (v1.46), seen from the front, left
// to right: audio, USB-C (standing on end), two HDMI, two USB stacks, the
// RJ45. The HDMI are the tallest, 18.2mm above the underside; they reach
// 3.81mm past the port edge.
export const RADXA_ROCK_5B: BoardLayout = {
  id: "radxa-rock-5b",
  name: "ROCK 5B layout",
  widthMm: 100.2,
  depthMm: 74.24,
  holes: [
    [3.54, 21.67],
    [96.69, 21.67],
    [3.54, 70.69],
    [96.69, 70.69],
  ],
  holeDiameterMm: 3.5,
  pcbThicknessMm: 1.6,
  cornerRadiusMm: 3,
  notches: [],
  mount: { kind: "standoffs", heightMm: 10, diameterMm: 5.6 },
  sources: ["https://docs.radxa.com/en/rock5/rock5b/getting-started/power-supply", "https://docs.radxa.com/en/rock5/rock5b"],
  standInPorts: { boardName: "Radxa ROCK 5B", fromMm: -46.88, toMm: 47.92, topMm: 18.2, overhangMm: 3.81 },
};

// LattePanda IOTA and V1, ports to the front at their RJ45 end. One plate
// for both: the IOTA keeps the V1's board and the positions of its
// connectors. From LattePanda's own 3D models (IOTA 2025-09, V1 2019) and
// KiCad footprint: 88 × 70mm, 1.0mm thick, corners 1.5mm round, Ø3.3 holes
// 63 × 81mm apart, 3.5mm in from every edge. 10mm standoffs: parts under
// the boards reach 4.09mm (IOTA) and 3.91 (V1). 6.4mm across, like the
// Pi's, 0.3mm inside the edge; the nearest part underneath is 4.0mm from
// a hole's centre.
//
// The stand-in's ports are the IOTA's, seen from the front, left to right:
// indicator LEDs, the TF card slot, the audio jack, USB-C power, the RJ45,
// which is the tallest, 14.23mm above the underside; the USB-C reaches
// 2.2mm past the port edge. The USB stack, USB-A and HDMI face the back.
export const LATTEPANDA_IOTA: BoardLayout = {
  id: "lattepanda-iota",
  name: "LattePanda IOTA / V1 layout",
  widthMm: 70,
  depthMm: 88,
  holes: [
    [3.5, 3.5],
    [66.5, 3.5],
    [3.5, 84.5],
    [66.5, 84.5],
  ],
  holeDiameterMm: 3.3,
  pcbThicknessMm: 1,
  cornerRadiusMm: 1.5,
  notches: [],
  mount: { kind: "standoffs", heightMm: 10, diameterMm: 6.4 },
  sources: ["https://github.com/LattePandaTeam/LattePanda-3D-Models", "https://docs.lattepanda.com/content/iota_edition/specification/"],
  standInPorts: { boardName: "LattePanda IOTA", fromMm: -26.73, toMm: 26.74, topMm: 14.23, overhangMm: 2.2 },
};

// LattePanda 2 Alpha and 2 Delta, ports to the front at their RJ45/HDMI
// end. One plate for both: LattePanda's KiCad library gives them a single
// footprint, and its 3D models (Alpha 2026-11, 2 Delta 2018) agree: 115 ×
// 78mm, 1.2mm thick, corners 3mm round, Ø3.2 holes 71 × 108mm apart, 3.5mm
// in from every edge. The RJ45 sits down through a notch in the port edge,
// 15mm across and 10.4mm deep, as on the 3 Delta. 10mm standoffs: parts
// under the boards reach 3.93mm (Alpha) and 4.78 (2 Delta). 5.6mm across;
// the nearest part underneath is 3.22mm from a hole's centre (an M.2
// socket on the Alpha).
//
// The stand-in's ports are the Alpha's, seen from the front, left to
// right: USB-C, the audio jack (the 2 Delta has none), the RJ45, HDMI. The
// RJ45 is the tallest, 9.75mm above the underside; the audio jack reaches
// 1.99mm past the port edge. Three USB-A face the back.
export const LATTEPANDA_ALPHA: BoardLayout = {
  id: "lattepanda-alpha",
  name: "LattePanda 2 Alpha / 2 Delta layout",
  widthMm: 78,
  depthMm: 115,
  holes: [
    [3.5, 3.5],
    [74.5, 3.5],
    [3.5, 111.5],
    [74.5, 111.5],
  ],
  holeDiameterMm: 3.2,
  pcbThicknessMm: 1.2,
  cornerRadiusMm: 3,
  notches: [
    [33.31, 0, 48.29, 2.79],
    [34.14, 2.79, 47.45, 10.37],
  ],
  mount: { kind: "standoffs", heightMm: 10, diameterMm: 5.6 },
  sources: ["https://github.com/LattePandaTeam/LattePanda-3D-Models", "https://docs.lattepanda.com/content/alpha_edition/powering/"],
  standInPorts: { boardName: "LattePanda 2 Alpha", fromMm: -29.5, toMm: 29.5, topMm: 9.75, overhangMm: 1.99 },
};

// LattePanda Sigma and Sigma 2, ports to the front along one 146mm edge
// (the RJ45s'). One plate for both: the Sigma 2 keeps the Sigma's board,
// and LattePanda's 3D models (Sigma 2023, Sigma 2 2026) agree: 146.07 ×
// 101.62mm, 1.6mm thick, corners 2mm round, a notch 10.5mm across and 2mm
// deep in the back edge. The Ø3.5 holes aren't square: from the RJ45 edge's
// left corner, 3.34 and 3.85mm in on the left, 142.89 on the right, 3.19 to
// 3.37mm back from the port edge and 98.32 to 98.43 at the back. The metal
// plate drawing LattePanda ships with the Sigma has the same spacing.
// 10mm standoffs: parts under the boards reach 6.0mm (Sigma 2) and 6.64
// (the Sigma's RJ45s, which sit down through the board). 5.6mm across, so
// they stay 0.39mm inside the port edge at the hole nearest it; the nearest
// part underneath is 3.13mm from a hole's centre.
//
// The stand-in's ports are the Sigma 2's, seen from the front, left to
// right: the audio jack, a USB stack, the two RJ45s, HDMI, USB-C, the DC
// jack and a power connector. The USB stack is the tallest, 17.84mm above
// the underside; the audio jack reaches 3.34mm past the port edge.
export const LATTEPANDA_SIGMA: BoardLayout = {
  id: "lattepanda-sigma",
  name: "LattePanda Sigma / Sigma 2 layout",
  widthMm: 146.07,
  depthMm: 101.62,
  holes: [
    [3.34, 3.37],
    [142.89, 3.19],
    [3.85, 98.32],
    [142.89, 98.43],
  ],
  holeDiameterMm: 3.5,
  pcbThicknessMm: 1.6,
  cornerRadiusMm: 2,
  notches: [[8.93, 99.62, 19.46, 101.62]],
  mount: { kind: "standoffs", heightMm: 10, diameterMm: 5.6 },
  sources: ["https://github.com/LattePandaTeam/LattePanda-3D-Models", "https://docs.lattepanda.com/content/sigma2_edition/specification/"],
  standInPorts: { boardName: "LattePanda Sigma 2", fromMm: -65.85, toMm: 64.58, topMm: 17.84, overhangMm: 3.34 },
};

// Orange Pi's 89mm boards: the 4 Pro, 5 Pro, 5 Max and 5 Ultra. Orange
// Pi's PCB drawings put a Raspberry Pi's holes (58 × 49mm) exactly where
// a Pi has them, measured from the port end: 23.5mm back from it, 3.5mm in
// from the left side seen from the front. The boards are 4mm longer than
// a Pi (89mm, 7.5mm past the back holes), and the 5 Max and 5 Ultra are
// 57mm wide, 1mm wider on the right. Holes and positions from the
// drawings: one plate for all four.
//
// 10mm standoffs, not the Pi plate's 5mm: each has an M.2 M-key socket
// underneath for an NVMe drive. 5.6mm across, the size the insert test
// passed, as only the 4 Pro's underside is modelled (a community model
// that matches Orange Pi's 4 Pro drawing): its nearest part under a hole
// is 3.6mm from the centre.
//
// The stand-in carries the 4 Pro's ports, from that model: the RJ45 (it
// drops 2.15mm below the board where it overhangs), then two USB stacks,
// 18.04mm tall above the underside.
export const ORANGE_PI_89: BoardLayout = {
  id: "orange-pi-89",
  name: "Orange Pi 89mm (Pi holes, 10mm standoffs) layout",
  widthMm: 56,
  depthMm: 89,
  holes: [
    [3.5, 23.5],
    [52.5, 23.5],
    [3.5, 81.5],
    [52.5, 81.5],
  ],
  holeDiameterMm: 3.2,
  pcbThicknessMm: 1.6,
  cornerRadiusMm: 3,
  notches: [],
  mount: { kind: "standoffs", heightMm: 10, diameterMm: 5.6 },
  // Orange Pi's PCB drawings (OPi 4 Pro V1.3.2, 5 Pro V1.2.1, 5 Max V1.1,
  // 5 Ultra V1.0), from its service and support downloads.
  sources: ["http://www.orangepi.org/html/serviceAndSupport/index.html"],
  standInPorts: { boardName: "Orange Pi 4 Pro", fromMm: -27.22, toMm: 26.5, topMm: 18.04, overhangMm: 3.01 },
};

export const BOARD_LAYOUTS: BoardLayout[] = [RASPBERRY_PI_B, ODROID_M1S, LIBRE_LA_FRITE, ODROID_N2_PLUS, LATTEPANDA_3_DELTA, ORANGE_PI_ZERO_3, ORANGE_PI_5, ORANGE_PI_5_PLUS, RADXA_ROCK_5B, LATTEPANDA_IOTA, LATTEPANDA_ALPHA, LATTEPANDA_SIGMA, ORANGE_PI_89];

// Where each layout's printed parts are served from (public/downloads →
// site root); scripts/generate-carrier-plates.ts writes them there.
export const carrierPlateDownloadPath = (layout: BoardLayout) => `/downloads/leftfootlabs-carrier-plate-${layout.id}.stl`;
export const standInDownloadPath = (layout: BoardLayout) => `/downloads/leftfootlabs-stand-in-${layout.id}.stl`;

export function boardLayoutById(id: string): BoardLayout | undefined {
  return BOARD_LAYOUTS.find((layout) => layout.id === id);
}
