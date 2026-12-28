import { db, migrate } from "./index.js";

// Dimensions here are pulled directly from the leftfootLabs Rack design
// handoff (08-17-2026) — real verified numbers, not placeholders:
//   - 254mm x 254mm footprint, verified against a measured 10" universal
//     shelf bracket (rack_width_ext / rack_depth params)
//   - 5U stock height = 222.25mm (standard 1U = 44.45mm), expandable to
//     8U/10U via stackable post segments
// Kit itself draws no power — wattage 0, not null, so power rollup logic
// doesn't need a special case for "device with no wattage field."
// The frame is informational-only in this model — never placed in a
// layout, never touched by fit or capacity validation. It stays a
// device row purely as a catalog/product record.

const KIT_SKU = "lfl-5u-10in";

// The leftfootLabs tray's depths, and the shelf id for each — the same
// as TRAY_DEPTHS and trayShelfId in frontend/src/lib/trayFit.ts, where
// the tray STLs are generated from. Keep them in step.
const LEFTFOOTLABS_TRAY_DEPTHS = [125, 150, 175, 200];
const leftfootlabsTrayId = (depth: number) => `leftfootlabs-tray-10in-1u-${depth}mm`;

// The leftfootLabs panel: a flat 1U part that bolts to the posts, with no
// depth behind it. The same id as PANEL_SHELF_ID in trayFit.ts.
const LEFTFOOTLABS_PANEL_ID = "leftfootlabs-panel-10in-1u";

// The 40mm fan mount, which only a panel has room behind for. The same id
// as FAN_ID in frontend/src/lib/fan.ts.
export const FAN_ID = "fan-40mm";

export function shelfIsPanel(shelfId: string): boolean {
  return shelfId === LEFTFOOTLABS_PANEL_ID;
}

// Only the leftfootLabs trays have the grid of footholds a carrier plate
// bolts to.
export function shelfHasMountingGrid(shelfId: string): boolean {
  return LEFTFOOTLABS_TRAY_DEPTHS.some((depth) => leftfootlabsTrayId(depth) === shelfId);
}

// The widest device a faceplate can take: the tray's 208mm face less the
// 2.5mm device edge margin at each side. Anything wider never enters the
// catalog — checked here, at the point it's added, not just when drawn.
export const MAX_DEVICE_WIDTH_MM = 208 - 2 * 2.5; // 203

export function assertFitsTheFace(id: string, widthMm: number | null): void {
  if (widthMm !== null && widthMm > MAX_DEVICE_WIDTH_MM) {
    throw new Error(`${id} is ${widthMm}mm wide — wider than the ${MAX_DEVICE_WIDTH_MM}mm a 10-inch faceplate can take.`);
  }
}

// The rest of "fits a 1U tray": no deeper than the deepest tray's floor
// (the 200mm tray's 192mm behind its faceplate slots), and no taller than
// the space a device has above the tray's grid bosses: the 41.7mm from
// floor to the next tray up, less the 3mm the bosses lift it (the
// frontend's MAX_DEVICE_HEIGHT in src/lib/trayFit.ts). Checked when a
// device is added, like the width.
export const MAX_DEVICE_DEPTH_MM = 192;
export const MAX_DEVICE_HEIGHT_MM = 38.7;

// Devices once in the catalog that no longer fit — removed from databases
// seeded before they were. The Protectli Vault FW4B is 39mm tall: it fit
// until the grid bosses lifted everything 3mm.
const REMOVED_DEVICE_IDS = ["protectli-vault-fw4b"];

export function assertFitsATray(id: string, depthMm: number, heightMm: number | null): void {
  if (depthMm > MAX_DEVICE_DEPTH_MM) {
    throw new Error(`${id} is ${depthMm}mm deep — deeper than the ${MAX_DEVICE_DEPTH_MM}mm the deepest tray can take.`);
  }
  if (heightMm !== null && heightMm > MAX_DEVICE_HEIGHT_MM) {
    throw new Error(`${id} is ${heightMm}mm tall — taller than the ${MAX_DEVICE_HEIGHT_MM}mm a 1U tray has room for.`);
  }
}

// ── Bare boards (single-board computers) ─────────────────────────────
// A board doesn't sit on the tray floor: it screws to a carrier plate
// made for its hole layout, and the plate bolts to the tray's grid. The
// layouts' geometry lives with the plate generator, in
// frontend/src/lib/boardLayouts.ts; the catalog only names a layout by
// id. These are those ids. Keep the two lists in step (the tests on each
// side check them).
export const BOARD_LAYOUT_IDS = ["raspberry-pi-model-b", "odroid-m1s", "libre-la-frite", "odroid-n2-plus", "lattepanda-3-delta", "orange-pi-zero-3", "orange-pi-5", "orange-pi-5-plus", "radxa-rock-5b", "lattepanda-iota", "lattepanda-alpha", "lattepanda-sigma", "orange-pi-89"] as const;
export type BoardLayoutId = (typeof BOARD_LAYOUT_IDS)[number];

// Each layout's board thickness and how high the board's underside sits
// above the plate (the frontend layout's pcbThicknessMm and
// mount.heightMm), for the height check below. That's the standoffs, 5mm
// or 10mm, or for a board on its own heatsink (HEATSINK_LAYOUTS), the
// heatsink, which stands on the plate itself.
const BOARD_LAYOUT_PCB_THICKNESS_MM: Record<BoardLayoutId, number> = {
  "raspberry-pi-model-b": 1.6,
  "odroid-m1s": 1.22,
  "libre-la-frite": 1.2,
  "odroid-n2-plus": 1.7,
  "lattepanda-3-delta": 1.2,
  "orange-pi-zero-3": 1.2,
  "orange-pi-5": 1.2,
  "orange-pi-5-plus": 1.6,
  "radxa-rock-5b": 1.6,
  "lattepanda-iota": 1,
  "lattepanda-alpha": 1.2,
  "lattepanda-sigma": 1.6,
  "orange-pi-89": 1.6,
};
export const BOARD_LAYOUT_STANDOFF_MM: Record<BoardLayoutId, number> = {
  "raspberry-pi-model-b": 5,
  "odroid-m1s": 10,
  "libre-la-frite": 5,
  "odroid-n2-plus": 13.5, // a 12mm heatsink on 1.5mm strips
  "lattepanda-3-delta": 10,
  "orange-pi-zero-3": 5,
  "orange-pi-5": 10,
  "orange-pi-5-plus": 10,
  "radxa-rock-5b": 10,
  "lattepanda-iota": 10,
  "lattepanda-alpha": 10,
  "lattepanda-sigma": 10,
  "orange-pi-89": 10,
};
const HEATSINK_LAYOUTS: BoardLayoutId[] = ["odroid-n2-plus"];

// A board sits on a 3mm plate on its layout's standoffs (5mm or 10mm),
// so its underside is 8 or 13mm above the grid bosses. Its parts get
// what's left of the 38.7mm above the bosses (MAX_DEVICE_HEIGHT_MM) once
// the board itself is counted: 29.1mm on a 1.6mm board on 5mm standoffs.
// Below, they have the standoffs' height.
export const PLATE_THICKNESS_MM = 3;
export function boardUndersideAboveBossesMm(layoutId: BoardLayoutId): number {
  return PLATE_THICKNESS_MM + BOARD_LAYOUT_STANDOFF_MM[layoutId];
}

export function roomAboveBoardMm(layoutId: BoardLayoutId): number {
  return MAX_DEVICE_HEIGHT_MM - boardUndersideAboveBossesMm(layoutId) - BOARD_LAYOUT_PCB_THICKNESS_MM[layoutId];
}

interface SeedBoard {
  id: string;
  name: string;
  manufacturerId: string;
  widthMm: number; // the board along its port edge
  depthMm: number; // port edge to back edge
  weightKg: number | null;
  wattage: number;
  sourceUrl: string;
  boardLayoutId: string;
  cableSide: "left" | "right" | "none";
  partsAboveMm: number | null;
  partsBelowMm: number | null;
  // Its port cluster: [from, to] across the face from the board's centre
  // (right positive, seen from the front), then [bottom, top] up from the
  // board's underside. Measured from the same models as the heights.
  ports: [number, number, number, number] | null;
}

// Checked when a board is added, like a device's width and height: a
// layout the plate generator knows, parts that clear the next tray up and
// the plate under it, and a board that fits the face and a tray.
export function assertBoardFits(board: SeedBoard): void {
  const layoutId = board.boardLayoutId as BoardLayoutId;
  if (!BOARD_LAYOUT_IDS.includes(layoutId)) {
    throw new Error(`${board.id} names board layout "${board.boardLayoutId}", which has no carrier plate.`);
  }
  const room = roomAboveBoardMm(layoutId);
  if (board.partsAboveMm !== null && board.partsAboveMm > room) {
    throw new Error(`${board.id}'s parts stand ${board.partsAboveMm}mm above the board — more than the ${room.toFixed(1)}mm a 1U tray leaves.`);
  }
  const standoffs = BOARD_LAYOUT_STANDOFF_MM[layoutId];
  if (HEATSINK_LAYOUTS.includes(layoutId)) {
    // Its heatsink is what's below, standing on the plate's strips.
    if (board.partsBelowMm === null || board.partsBelowMm > standoffs) {
      throw new Error(`${board.id}'s heatsink reaches ${board.partsBelowMm}mm below the board, past the ${standoffs}mm its layout stands it at.`);
    }
  } else if (board.partsBelowMm !== null && board.partsBelowMm >= standoffs) {
    throw new Error(`${board.id}'s parts reach ${board.partsBelowMm}mm below the board — the ${standoffs}mm standoffs would put them on the plate.`);
  }
  assertFitsTheFace(board.id, board.widthMm);
  assertFitsATray(board.id, board.depthMm, null);
}

// Boards are listed in the Catalog: placement, plates and faceplate
// windows are built, and the M2.5 insert test passed (2026-12-21: a 3.2mm
// pilot in 5.6mm and larger standoffs; a 5.0mm standoff deformed).
const BOARDS_STATUS = "approved";

// Conventions, on top of the devices' above:
// - widthMm × depthMm is the bare board (PCB), port edge first. Ports
//   reach a few mm past it into the faceplate opening.
// - partsAboveMm / partsBelowMm are measured from the maker's own 3D
//   model of the board (null where there isn't one yet).
// - cableSide: the side, seen from the front, with the board's
//   side-facing ports (power and HDMI). On every board here that's the
//   left, as on a Raspberry Pi; checked in each maker's model or drawing.
// - wattage: the maker's own full-load figure where it publishes one.
//   Where it doesn't, a published full-load measurement if there is one
//   (marked, with whose), else the power supply it specifies, which
//   overstates a board several times over: those are marked too. Replace
//   any of them with a UPS-measured number when one exists.
// - weightKg: most makers don't publish one, so it's mostly null.
const BOARDS: SeedBoard[] = [
  // ── Banana Pi ──
  {
    // Banana Pi: 5V/3A over USB-C, 48g. (Its "92 × 60mm" includes the
    // connectors; Banana Pi's PCB drawing is 85 × 56.) Wattage: the supply.
    // Banana Pi's model: parts 15.6mm above, 2.3 below.
    id: "banana-pi-bpi-m5",
    name: "Banana Pi BPI-M5",
    manufacturerId: "banana-pi",
    widthMm: 56,
    depthMm: 85,
    weightKg: 0.048,
    wattage: 15,
    sourceUrl: "https://wiki.banana-pi.org/Banana_Pi_BPI-M5",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 15.6,
    partsBelowMm: 2.3,
    ports: [-25.58, 26.41, 1.6, 17.24],
  },
  // ── Hardkernel ──
  {
    // Hardkernel ODROID-N2+, on its own heatsink, which stands on the
    // plate: 100 x 91mm with the heatsink (the board is 90 x 90), weight
    // not given. 6.2W CPU stress at 2.4GHz, Hardkernel's highest figure.
    // Heights from the SBC Model Framework's verified model, its heatsink
    // matching Hardkernel's drawing: the stacked USB ports 16.15mm above
    // the 1.7mm board, the heatsink's feet 12mm below it. Ports along the
    // whole front edge, centred: DC power, two stacked USB 3.0 pairs,
    // HDMI, Ethernet; nothing comes out the sides. On the plate its rails
    // stand on 1.5mm strips, so the board sits 13.5mm up.
    id: "hardkernel-odroid-n2-plus",
    name: "Hardkernel ODROID-N2+",
    manufacturerId: "hardkernel",
    widthMm: 100,
    depthMm: 91,
    weightKg: null,
    wattage: 6.2,
    sourceUrl: "https://www.hardkernel.com/shop/odroid-n2-with-4gbyte-ram-2",
    boardLayoutId: "odroid-n2-plus",
    cableSide: "none",
    partsAboveMm: 16.15,
    partsBelowMm: 12,
    ports: [-42.65, 42.65, 1.7, 17.85],
  },
  {
    // Hardkernel: 90 x 65mm board, 52g with its heatsink; 3.7W peak while
    // booting with Ethernet and HDMI connected, the highest it publishes
    // (CPU stress 3.52W). Heights from Hardkernel's 3D model: the heatsink
    // 9.36mm above the board; the M.2 socket 5.52mm below, which is why
    // its layout has 10mm standoffs (an NVMe drive in it hangs lower
    // still). Its Ethernet jack drops 1.68mm below the board, through the
    // notch in the port edge.
    id: "hardkernel-odroid-m1s",
    name: "Hardkernel ODROID-M1S",
    manufacturerId: "hardkernel",
    widthMm: 90,
    depthMm: 65,
    weightKg: 0.052,
    wattage: 3.7,
    sourceUrl: "https://hardkernel.com/blog-2/odroid-m1s",
    boardLayoutId: "odroid-m1s",
    cableSide: "right",
    partsAboveMm: 9.36,
    partsBelowMm: 5.52,
    ports: [-44.07, 44.85, -1.68, 9.86],
  },
  {
    // Hardkernel: 85 x 56mm board, CPU stress ≃ 3.64W, 59g including heatsink.
    // Heights from a community model (none from Hardkernel): USB 3 stacks
    // 16.4mm above, in line with the same stacks on the other boards; the
    // heatsink's push pins reach 4.1mm below, the deepest of any board
    // here, still clear of the 5mm standoffs.
    id: "hardkernel-odroid-c4",
    name: "Hardkernel ODROID-C4",
    manufacturerId: "hardkernel",
    widthMm: 56,
    depthMm: 85,
    weightKg: 0.059,
    wattage: 3.64,
    sourceUrl: "https://www.hardkernel.com/shop/odroid-c4/",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 16.4,
    partsBelowMm: 4.1,
    ports: [-25.66, 26.12, 1.2, 17.59],
  },
  // ── LattePanda ──
  {
    // LattePanda 3 Delta: 125 x 78mm, no weight given. LattePanda gives no
    // power figure (its 45W adapter would overstate it): 18.2W is Tom's
    // Hardware's measurement under y-cruncher (15.2V at 1.2A; 1.5W idle).
    // Heights from LattePanda's own model with its cooler on: the cooler's
    // posts 11.65mm above the 1.2mm board, the M.2 sockets' screws 5.7mm
    // below it, so it needs 10mm standoffs. Ports face out of the RJ45/HDMI
    // end, left to right USB-C, audio, RJ45, HDMI (HDMI and USB-C edges from
    // a community case, LattePanda's model has only their pads); the RJ45
    // sinks 1.69mm below the board through a notch. The three USB-A ports
    // come out the back, so no cable room at the sides; at 135.5mm on the
    // tray with its gap and rear room it takes the 150mm tray or deeper.
    id: "lattepanda-3-delta",
    name: "LattePanda 3 Delta",
    manufacturerId: "lattepanda",
    widthMm: 78,
    depthMm: 125,
    weightKg: null,
    wattage: 18.2,
    sourceUrl: "https://docs.lattepanda.com/content/3rd_delta_edition/specification/",
    boardLayoutId: "lattepanda-3-delta",
    cableSide: "none",
    partsAboveMm: 11.65,
    partsBelowMm: 5.7,
    ports: [-30.42, 29.42, -1.69, 9.69],
  },  {
    // LattePanda IOTA: 88 x 70mm, no weight given. 15W: LattePanda's own
    // full-load figure (4W idle, BIOS defaults). From LattePanda's model:
    // parts 15.57mm above (the USB stack) and 4.09 below (the RJ45's pins).
    // Ports out of the RJ45 end: LEDs, TF card, audio, USB-C power, RJ45;
    // the USB stack, USB-A and HDMI out the back, so no cable room at the
    // sides.
    id: "lattepanda-iota",
    name: "LattePanda IOTA",
    manufacturerId: "lattepanda",
    widthMm: 70,
    depthMm: 88,
    weightKg: null,
    wattage: 15,
    sourceUrl: "https://docs.lattepanda.com/content/iota_edition/specification/",
    boardLayoutId: "lattepanda-iota",
    cableSide: "none",
    partsAboveMm: 15.57,
    partsBelowMm: 4.09,
    ports: [-26.73, 26.74, -0.16, 14.23],
  },
  {
    // LattePanda V1, the original: 88 x 70mm, no weight from LattePanda. 6W:
    // LattePanda's own full-load figure (2.5W idle). From LattePanda's model
    // (2019): parts 16.56mm above (the USB stack) and 3.91 below. Ports out
    // of the RJ45 end: micro-USB power, the audio jack, RJ45; the USB stack,
    // USB-A and HDMI out the back. Same board and holes as the IOTA.
    id: "lattepanda-v1",
    name: "LattePanda V1",
    manufacturerId: "lattepanda",
    widthMm: 70,
    depthMm: 88,
    weightKg: null,
    wattage: 6,
    sourceUrl: "https://www.lattepanda.com/lattepanda-v1",
    boardLayoutId: "lattepanda-iota",
    cableSide: "none",
    partsAboveMm: 16.56,
    partsBelowMm: 3.91,
    ports: [-26, 26.75, 0.1, 13.93],
  },
  {
    // LattePanda 2 Alpha: 115 x 78mm, no weight given. 36W: the supply
    // LattePanda specifies (12V at 3A; about 5W when lightly loaded). From
    // LattePanda's model (2026-11): parts 9.47mm above (its fan's cover) and
    // 3.93 below (M.2 sockets). Ports out of the RJ45/HDMI end: USB-C, audio,
    // RJ45, HDMI; the RJ45 drops 1.75mm below the board through a notch.
    // Three USB-A out the back, so no cable room at the sides.
    id: "lattepanda-alpha",
    name: "LattePanda 2 Alpha",
    manufacturerId: "lattepanda",
    widthMm: 78,
    depthMm: 115,
    weightKg: null,
    wattage: 36,
    sourceUrl: "https://docs.lattepanda.com/content/alpha_edition/powering/",
    boardLayoutId: "lattepanda-alpha",
    cableSide: "none",
    partsAboveMm: 9.47,
    partsBelowMm: 3.93,
    ports: [-29.5, 29.5, -1.75, 9.75],
  },
  {
    // LattePanda 2 Delta: 115 x 78mm, no weight given. 24W: the supply
    // LattePanda specifies (12V at 2A; about 3W lightly loaded). From
    // LattePanda's model (2018): parts 8.49mm above and 4.78 below. Ports out
    // of the RJ45/HDMI end: USB-C, RJ45, HDMI; the RJ45 drops 1.66mm below
    // the board. Three USB-A out the back. The Alpha's board and holes.
    id: "lattepanda-delta-2",
    name: "LattePanda 2 Delta",
    manufacturerId: "lattepanda",
    widthMm: 78,
    depthMm: 115,
    weightKg: null,
    wattage: 24,
    sourceUrl: "https://docs.lattepanda.com/content/delta_edition/powering/",
    boardLayoutId: "lattepanda-alpha",
    cableSide: "none",
    partsAboveMm: 8.49,
    partsBelowMm: 4.78,
    ports: [-29.5, 29.5, -1.66, 9.69],
  },
  {
    // LattePanda Sigma: 146 x 102mm, no bare-board weight given. 60W:
    // LattePanda's own test with the CPU at full load (spikes higher; a 90W
    // supply ships with it). From LattePanda's model (2023): parts 22.6mm
    // above (its cooler) and 6.64 below (the RJ45s, which sit down through
    // the board). Ports out of the RJ45 edge: audio, a USB stack, two RJ45s,
    // HDMI, USB-C, the DC jack and a power connector. The cooler reaches
    // 3.53mm past that edge and 1.04mm past the right-hand side (74.07 from
    // the centre). Its cluster stops at 73.99, inside the 1mm every board's
    // ports may run past its side, and the opening, 0.5mm beyond that, still
    // clears the cooler by 0.42. Behind, the cooler reaches 10.3mm past the
    // back edge, into the tray's rear allowance.
    id: "lattepanda-sigma",
    name: "LattePanda Sigma",
    manufacturerId: "lattepanda",
    widthMm: 146,
    depthMm: 101.6,
    weightKg: null,
    wattage: 60,
    sourceUrl: "https://www.lattepanda.com/forum/topic/329004",
    boardLayoutId: "lattepanda-sigma",
    cableSide: "none",
    partsAboveMm: 22.6,
    partsBelowMm: 6.64,
    ports: [-66.22, 73.99, -6.64, 18],
  },
  {
    // LattePanda Sigma 2: 146 x 102mm, no weight given. 95W: the burst
    // limit LattePanda's BIOS sets when it's powered from the DC jack (lower
    // on USB-C; it scales the processor's power limits to the supply).
    // Reviews measure 4.5-5.2W idle and peaks from 38 to 79W. From LattePanda's model (2026):
    // parts 19.76mm above (its cooler) and 6.0 below. Ports out of the RJ45
    // edge: audio, a USB stack, two RJ45s, HDMI, USB-C, the DC jack and a
    // power connector. The Sigma's board and holes.
    id: "lattepanda-sigma-2",
    name: "LattePanda Sigma 2",
    manufacturerId: "lattepanda",
    widthMm: 146,
    depthMm: 101.6,
    weightKg: null,
    wattage: 95,
    sourceUrl: "https://docs.lattepanda.com/content/sigma2_edition/faq/",
    boardLayoutId: "lattepanda-sigma",
    cableSide: "none",
    partsAboveMm: 19.76,
    partsBelowMm: 6,
    ports: [-65.85, 64.58, -1.75, 17.84],
  },


  // ── Libre Computer ── (each page: 85 x 56mm, holes 58 x 49mm; full-load power)
  {
    // AML-A311D-CC: 10W full load. Libre's model: parts 16.5mm above, 2.6 below.
    id: "libre-computer-alta",
    name: "Libre Computer Alta (AML-A311D-CC)",
    manufacturerId: "libre-computer",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 10,
    sourceUrl: "https://libre.computer/products/aml-a311d-cc/",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 16.5,
    partsBelowMm: 2.6,
    ports: [-25.76, 26.15, 1.2, 17.64],
  },
  {
    // Libre's product page: 4W full load (2.5W typical); 65 x 56mm; no
    // weight given. Heights from Libre's 3D model: the GPIO header 8.6mm
    // above the board, the Ethernet jack 3.0mm below it, sunk into a
    // cutout in the port edge. Ports face out of the Ethernet/HDMI edge;
    // the two USB-A ports come out the back, so no cable room at the sides.
    id: "libre-computer-la-frite",
    name: "Libre Computer La Frite",
    manufacturerId: "libre-computer",
    widthMm: 56,
    depthMm: 65,
    weightKg: null,
    wattage: 4,
    sourceUrl: "https://libre.computer/products/aml-s805x-ac/",
    boardLayoutId: "libre-la-frite",
    cableSide: "none",
    partsAboveMm: 8.6,
    partsBelowMm: 3,
    ports: [-21.33, 20.88, -3, 8.07],
  },
  {
    // AML-S905X-CC: 4W full load. Libre's model: an 84mm board, 1mm short
    // at the port edge, with holes and connectors where the others' are;
    // parts 16.1mm above, 2.9 below.
    id: "libre-computer-le-potato",
    name: "Libre Computer Le Potato (AML-S905X-CC)",
    manufacturerId: "libre-computer",
    widthMm: 56,
    depthMm: 84,
    weightKg: null,
    wattage: 4,
    sourceUrl: "https://libre.computer/products/aml-s905x-cc/",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 16.1,
    partsBelowMm: 2.9,
    ports: [-25.75, 26.2, 1.15, 17.29],
  },
  {
    // ROC-RK3328-CC: 5W full load. Libre's model (one merged solid, so
    // measured against a 1.6mm board): parts 16.1mm above, 2.3 below.
    id: "libre-computer-renegade",
    name: "Libre Computer Renegade (ROC-RK3328-CC)",
    manufacturerId: "libre-computer",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 5,
    sourceUrl: "https://libre.computer/products/roc-rk3328-cc/",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 16.1,
    partsBelowMm: 2.3,
    ports: [-25.93, 25.16, 1.5, 17.7],
  },
  {
    // AML-S905X-CC-V2: 5W full load. Libre's model: parts 16.2mm above, 2.6 below.
    id: "libre-computer-sweet-potato",
    name: "Libre Computer Sweet Potato (AML-S905X-CC-V2)",
    manufacturerId: "libre-computer",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 5,
    sourceUrl: "https://libre.computer/products/aml-s905x-cc-v2/",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 16.2,
    partsBelowMm: 2.6,
    ports: [-27.56, 26.21, 1.2, 17.34],
  },
  // ── Orange Pi ──
  {
    // Orange Pi: 85 x 56mm, 49g, 5V/3A over USB-C (its user manual; CNX
    // Software reports the same). Hole layout from two community cases,
    // as there's no Orange Pi drawing; power and HDMI on the left, as on
    // a Pi (Orange Pi's product photos). Wattage: the supply. The later
    // V2.1 board is 89mm long and isn't this one.
    id: "orange-pi-3b",
    name: "Orange Pi 3B",
    manufacturerId: "orange-pi",
    widthMm: 56,
    depthMm: 85,
    weightKg: 0.049,
    wattage: 15,
    sourceUrl: "http://www.orangepi.org/html/hardWare/computerAndMicrocontrollers/details/Orange-Pi-3B.html",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: null,
    partsBelowMm: null,
    // No model: the envelope of every port cluster measured on this
    // layout, which takes in the community case's front openings.
    ports: [-27.56, 26.45, 1.15, 18.74],
  },  {
    // Orange Pi: 55 x 50mm, 5V/3A over USB-C, no weight given. Wattage: the
    // supply. Board, holes and heights from Orange Pi's own model and PCB
    // artwork: 55 x 50.2mm, parts 13.7mm above (the USB-A) and 2.57 below
    // (header pins; the model's expansion board isn't counted). Ports on
    // one edge, left to right from the front: USB-C, micro-HDMI, USB-A,
    // RJ45, so no cable room at the sides.
    id: "orange-pi-zero-3",
    name: "Orange Pi Zero 3",
    manufacturerId: "orange-pi",
    widthMm: 55,
    depthMm: 50.2,
    weightKg: null,
    wattage: 15,
    sourceUrl: "http://www.orangepi.org/html/hardWare/computerAndMicrocontrollers/details/Orange-Pi-Zero-3.html",
    boardLayoutId: "orange-pi-zero-3",
    cableSide: "none",
    partsAboveMm: 13.7,
    partsBelowMm: 2.57,
    ports: [-21.37, 21.5, 1.2, 14.9],
  },  {
    // Orange Pi: 100 x 62mm, 46g, 5V/4A over USB-C. Wattage: the supply.
    // Board, holes and heights from Orange Pi's own model: 100 x 61.8mm,
    // parts 16.21mm above (the stacked USB 2.0 pair) and 4.9 below (its
    // M.2 drive). Ports out of the RJ45/USB end; its two USB-C ports,
    // HDMI and audio jack face the left side. The RJ45 drops 2.6mm below
    // the board where it overhangs the port edge.
    id: "orange-pi-5",
    name: "Orange Pi 5",
    manufacturerId: "orange-pi",
    widthMm: 61.8,
    depthMm: 100,
    weightKg: 0.046,
    wattage: 20,
    sourceUrl: "http://www.orangepi.org/html/hardWare/computerAndMicrocontrollers/details/Orange-Pi-5.html",
    boardLayoutId: "orange-pi-5",
    cableSide: "left",
    partsAboveMm: 16.21,
    partsBelowMm: 4.9,
    ports: [-22.32, 24.36, -2.6, 17.41],
  },  {
    // Orange Pi: 100 x 75mm, 5V/4A over USB-C. Wattage: the supply. No
    // weight for the final board (the 86.5g first reported was for an
    // earlier, narrower prototype). Board, holes and heights from Orange
    // Pi's own model: parts 16.45mm above (the HDMI) and 6.39 below (its
    // M.2 2280 SSD). Ports out of one long edge: a USB stack, three HDMI,
    // the dual RJ45, a USB-C; the RJ45 pair drops 1.75mm below the board
    // where it overhangs. The second USB stack, the power USB-C and the
    // audio jack face the back, so no cable room at the sides.
    id: "orange-pi-5-plus",
    name: "Orange Pi 5 Plus",
    manufacturerId: "orange-pi",
    widthMm: 100,
    depthMm: 75,
    weightKg: null,
    wattage: 20,
    sourceUrl: "http://www.orangepi.org/html/hardWare/computerAndMicrocontrollers/details/Orange-Pi-5-plus.html",
    boardLayoutId: "orange-pi-5-plus",
    cableSide: "none",
    partsAboveMm: 16.45,
    partsBelowMm: 6.39,
    ports: [-48.15, 47.38, -1.75, 18.05],
  },
  {
    // Orange Pi 4 Pro: 89 x 56mm, 58g, 5V/3A over USB-C (CNX Software,
    // from Orange Pi's announcement). Wattage: the supply. Holes and port
    // positions from Orange Pi's PCB drawing; heights from a community
    // model of the board that matches the drawing (no Orange Pi model):
    // parts 16.44mm above (the USB stacks), 2.91 below (pins; its M.2
    // drive isn't modelled). Ports out of the end nearest the holes: the
    // RJ45 (it drops 2.15mm below the board where it overhangs) and two
    // USB stacks. USB-C and HDMI face the left side, as on a Pi.
    id: "orange-pi-4-pro",
    name: "Orange Pi 4 Pro",
    manufacturerId: "orange-pi",
    widthMm: 56,
    depthMm: 89,
    weightKg: 0.058,
    wattage: 15,
    sourceUrl: "https://www.cnx-software.com/2025/10/25/35-orange-pi-4-pro-an-allwinner-a733-edge-ai-sbc-with-up-to-16gb-lpddr5-wifi-6/",
    boardLayoutId: "orange-pi-89",
    cableSide: "left",
    partsAboveMm: 16.44,
    partsBelowMm: 2.91,
    ports: [-27.22, 26.5, -2.15, 18.04],
  },
  {
    // Orange Pi 5 Pro: 89 x 56 x 1.6mm, 62g, 5V/5A over USB-C (CNX
    // Software). Wattage: the supply. Holes and port positions from Orange
    // Pi's PCB drawing: the RJ45, a USB 3 port and a USB 2.0 pair, 2.12 to
    // 54.99mm across from the left edge. No usable model, so no heights,
    // and the port cluster takes the envelope of the family's measured
    // ports: up to 18.04mm (the 4 Pro's USB stacks) and down to -2.6 (the
    // Orange Pi 5's overhanging RJ45). HDMI and USB-C face the left side.
    id: "orange-pi-5-pro",
    name: "Orange Pi 5 Pro",
    manufacturerId: "orange-pi",
    widthMm: 56,
    depthMm: 89,
    weightKg: 0.062,
    wattage: 25,
    sourceUrl: "https://www.cnx-software.com/2024/04/12/orange-pi-5-pro-low-cost-rockchip-rk3588s-sbc-16gb-lpddr5-ram-dual-hdmi/",
    boardLayoutId: "orange-pi-89",
    cableSide: "left",
    partsAboveMm: null,
    partsBelowMm: null,
    ports: [-25.88, 26.99, -2.6, 18.04],
  },
  {
    // Orange Pi 5 Max: 89 x 57 x 1.6mm, 62g, 5V/5A over USB-C (CNX
    // Software). Wattage: the supply. Holes and port positions from Orange
    // Pi's PCB drawing, the same as the 5 Ultra's: the RJ45 and two USB
    // stacks, 1.65 to 54.95mm across from the left edge (the holes 3.5mm
    // in from the left, 4.5 from the right). Heights: the family envelope,
    // as for the 5 Pro (the only 5 Max/Ultra model, a community one, is
    // simplified blocks that stand lower than real USB stacks).
    id: "orange-pi-5-max",
    name: "Orange Pi 5 Max",
    manufacturerId: "orange-pi",
    widthMm: 57,
    depthMm: 89,
    weightKg: 0.062,
    wattage: 25,
    sourceUrl: "https://www.cnx-software.com/2024/08/01/rockchip-rk3588-powered-orange-pi-5-max-sbc-features-up-to-16gb-lpddr5-2-5gbe-onboard-wifi-6e-and-bluetooth-5-3/",
    boardLayoutId: "orange-pi-89",
    cableSide: "left",
    partsAboveMm: null,
    partsBelowMm: null,
    ports: [-26.85, 26.45, -2.6, 18.04],
  },
  {
    // Orange Pi 5 Ultra: 89 x 57 x 1.6mm, 60.5g, 5V/5A over USB-C (CNX
    // Software): the 5 Max's board with one HDMI output swapped for an
    // input. Its PCB drawing matches the 5 Max's holes and ports exactly,
    // so the same numbers.
    id: "orange-pi-5-ultra",
    name: "Orange Pi 5 Ultra",
    manufacturerId: "orange-pi",
    widthMm: 57,
    depthMm: 89,
    weightKg: 0.0605,
    wattage: 25,
    sourceUrl: "https://www.cnx-software.com/2024/12/03/orange-pi-5-ultra-sbc-offers-hdmi-2-1-output-and-hdmi-2-0-input/",
    boardLayoutId: "orange-pi-89",
    cableSide: "left",
    partsAboveMm: null,
    partsBelowMm: null,
    ports: [-26.85, 26.45, -2.6, 18.04],
  },



  // ── Radxa ──
  {
    // Radxa product brief: USB-C 5V/3A. Wattage: the supply. Radxa's
    // model: parts 15.6mm above, 2.2 below.
    id: "radxa-rock-4c-plus",
    name: "Radxa ROCK 4C+",
    manufacturerId: "radxa",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 15,
    sourceUrl: "https://dl.radxa.com/rockpi/docs/hw/rockpi4/radxa_rock4cp_product_brief.pdf",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 15.6,
    partsBelowMm: 2.2,
    ports: [-26.4, 25.7, 1.6, 17.2],
  },
  {
    // Radxa recommends its PD 30W adapter. Wattage: the supply, which
    // overstates this board most of all. Radxa's model: parts 16.2mm
    // above, 2.0 below.
    id: "radxa-rock-5a",
    name: "Radxa ROCK 5A",
    manufacturerId: "radxa",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 30,
    sourceUrl: "https://docs.radxa.com/en/rock5/rock5a/getting-started/power-supply",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 16.2,
    partsBelowMm: 2.0,
    ports: [-26.4, 25.82, 1.6, 17.8],
  },  {
    // Radxa: more than 30W for the ROCK 5B (its PD 30W adapter recommended).
    // Wattage: the supply. No weight given. Board, holes and heights from
    // Radxa's own models (v1.42, v1.46): 100.2 x 74.24mm (published as
    // 100 x 72), parts 16.6mm above (the HDMI) and 5.72 below. Every port
    // on one long edge, left to right from the front: audio, USB-C, two
    // HDMI, two USB stacks, RJ45; micro-HDMI in, buttons and microSD at
    // the back, so no cable room at the sides.
    id: "radxa-rock-5b",
    name: "Radxa ROCK 5B",
    manufacturerId: "radxa",
    widthMm: 100.2,
    depthMm: 74.24,
    weightKg: null,
    wattage: 30,
    sourceUrl: "https://docs.radxa.com/en/rock5/rock5b/getting-started/power-supply",
    boardLayoutId: "radxa-rock-5b",
    cableSide: "none",
    partsAboveMm: 16.6,
    partsBelowMm: 5.72,
    ports: [-46.88, 47.92, 0, 18.2],
  },
  {
    // Radxa: at least 40W for the ROCK 5B+ (its PD 65W adapter recommended).
    // Wattage: the minimum supply. No weight given. Radxa's own model
    // (v1.2): the 5B's board and holes, parts 16.45mm above and 3.93 below;
    // the same ports in the same order, the RJ45 dropping 2.11mm below the
    // board where it overhangs.
    id: "radxa-rock-5b-plus",
    name: "Radxa ROCK 5B+",
    manufacturerId: "radxa",
    widthMm: 100.2,
    depthMm: 74.24,
    weightKg: null,
    wattage: 40,
    sourceUrl: "https://docs.radxa.com/en/rock5/rock5b/getting-started/power-supply",
    boardLayoutId: "radxa-rock-5b",
    cableSide: "none",
    partsAboveMm: 16.45,
    partsBelowMm: 3.93,
    ports: [-46.95, 48.06, -2.11, 18.05],
  },

  {
    // Radxa product brief: the supply should give at least 10W without
    // power-hungry USB 3 devices (25W with every port and PCIe loaded).
    // Radxa's model: parts 15.6mm above, 2.4 below.
    id: "radxa-rock-5c",
    name: "Radxa ROCK 5C",
    manufacturerId: "radxa",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 10,
    sourceUrl: "https://dl.radxa.com/rock5/5c/docs/rad-doc-0115_radxa_rock5c_product_brief__revision_1.6_g9d14665.pdf",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 15.6,
    partsBelowMm: 2.4,
    ports: [-25.75, 25.73, 1.2, 16.75],
  },
  // ── Raspberry Pi ──
  // The 1 Model B+, 2 Model B and 3 Model B: Raspberry Pi says the 3B+
  // keeps the same mechanical footprint as the 2B and 3B, and the 3B
  // keeps the B+'s board format, so their holes and port positions are
  // the 3B+'s. No model of any of them, so no heights; the port cluster is
  // the 3B+'s (the same USB stacks set its top). Wattage: Raspberry Pi's
  // recommended supply (5V x 1.8A for the B+ and 2B, x 2.5A for the 3B).
  {
    id: "raspberry-pi-1-model-b-plus",
    name: "Raspberry Pi 1 Model B+",
    manufacturerId: "raspberry-pi",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 9,
    sourceUrl: "https://www.raspberrypi.com/documentation/computers/raspberry-pi.html",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: null,
    partsBelowMm: null,
    ports: [-25.65, 25.55, 1.5, 17.5],
  },
  {
    id: "raspberry-pi-2-model-b",
    name: "Raspberry Pi 2 Model B",
    manufacturerId: "raspberry-pi",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 9,
    sourceUrl: "https://www.raspberrypi.com/documentation/computers/raspberry-pi.html",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: null,
    partsBelowMm: null,
    ports: [-25.65, 25.55, 1.5, 17.5],
  },
  {
    id: "raspberry-pi-3-model-b",
    name: "Raspberry Pi 3 Model B",
    manufacturerId: "raspberry-pi",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 12.5,
    sourceUrl: "https://www.raspberrypi.com/documentation/computers/raspberry-pi.html",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: null,
    partsBelowMm: null,
    ports: [-25.65, 25.55, 1.5, 17.5],
  },
  {
    // Raspberry Pi docs: 2.5A recommended supply; no full-load figure.
    // Wattage: the supply (5V × 2.5A). Heights from a community model of
    // the board (no Raspberry Pi model of the 3B+): its USB stacks stand
    // 16.0mm above, matching the same stacks on Raspberry Pi's own Pi 4
    // model (16.2); the microSD card reaches 1.4 below.
    id: "raspberry-pi-3-model-b-plus",
    name: "Raspberry Pi 3 Model B+",
    manufacturerId: "raspberry-pi",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 12.5,
    sourceUrl: "https://www.raspberrypi.com/documentation/computers/raspberry-pi.html",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 16,
    partsBelowMm: 1.4,
    ports: [-25.65, 25.55, 1.5, 17.5],
  },
  {
    // Raspberry Pi: 6.2W at its heaviest CPU load, uncooled (it throttles,
    // so a cooled Pi 4 draws a little more). Raspberry Pi's model: parts
    // 16.2mm above, 1.8 below.
    id: "raspberry-pi-4-model-b",
    name: "Raspberry Pi 4 Model B",
    manufacturerId: "raspberry-pi",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 6.2,
    sourceUrl: "https://www.raspberrypi.com/news/reducing-raspberry-pis-carbon-footprint-with-the-right-low-power-modes/",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 16.2,
    partsBelowMm: 1.8,
    ports: [-26.45, 25.7, 1.45, 17.8],
  },
  {
    // Raspberry Pi: 10.1W at its heaviest CPU load with the Active Cooler.
    // Raspberry Pi's model: parts 17.1mm above (the cooler adds nothing
    // on top) and 2.1 below, 2.9 with the cooler's clips, which is the
    // figure kept.
    id: "raspberry-pi-5",
    name: "Raspberry Pi 5",
    manufacturerId: "raspberry-pi",
    widthMm: 56,
    depthMm: 85,
    weightKg: null,
    wattage: 10.1,
    sourceUrl: "https://www.raspberrypi.com/news/reducing-raspberry-pis-carbon-footprint-with-the-right-low-power-modes/",
    boardLayoutId: "raspberry-pi-model-b",
    cableSide: "left",
    partsAboveMm: 17.1,
    partsBelowMm: 2.9,
    ports: [-25.75, 26.45, 1.6, 18.74],
  },
];

export function seed(): void {
  migrate();

  // ── Device catalog ────────────────────────────────────────────────
  // manufacturer → product line → device. Names are exact and stay that
  // way: they're what the Catalog searches and groups by.
  const manufacturers = [
    { id: "leftfootlabs", name: "leftfootLabs", website: "https://leftfootlabs.com" },
    { id: "lenovo", name: "Lenovo", website: "https://www.lenovo.com" },
    { id: "dell", name: "Dell", website: "https://www.dell.com" },
    { id: "hp", name: "HP", website: "https://www.hp.com" },
    { id: "netgear", name: "NETGEAR", website: "https://www.netgear.com" },
    { id: "tp-link", name: "TP-Link", website: "https://www.tp-link.com" },
    { id: "ubiquiti", name: "Ubiquiti", website: "https://www.ui.com" },
    { id: "mikrotik", name: "MikroTik", website: "https://mikrotik.com" },
    { id: "qnap", name: "QNAP", website: "https://www.qnap.com" },
    { id: "firewalla", name: "Firewalla", website: "https://firewalla.com" },
    { id: "asus", name: "ASUS", website: "https://www.asus.com" },
    { id: "icewhale", name: "IceWhale (Zima)", website: "https://www.zimaspace.com" },
    { id: "banana-pi", name: "Banana Pi", website: "https://www.banana-pi.org" },
    { id: "hardkernel", name: "Hardkernel", website: "https://www.hardkernel.com" },
    { id: "lattepanda", name: "LattePanda", website: "https://www.lattepanda.com" },
    { id: "libre-computer", name: "Libre Computer", website: "https://libre.computer" },
    { id: "orange-pi", name: "Orange Pi", website: "http://www.orangepi.org" },
    { id: "radxa", name: "Radxa", website: "https://radxa.com" },
    { id: "raspberry-pi", name: "Raspberry Pi", website: "https://www.raspberrypi.com" },
    { id: "geekom", name: "GEEKOM", website: "https://www.geekompc.com" },
    { id: "zotac", name: "ZOTAC", website: "https://www.zotac.com" },
    { id: "d-link", name: "D-Link", website: "https://www.dlink.com" },
    { id: "cisco", name: "Cisco", website: "https://www.cisco.com" },
    { id: "zyxel", name: "Zyxel", website: "https://www.zyxel.com" },
    { id: "gl-inet", name: "GL.iNet", website: "https://www.gl-inet.com" },
    { id: "netgate", name: "Netgate", website: "https://www.netgate.com" },
  ];
  const upsertManufacturer = db.prepare(`
    INSERT INTO manufacturers (id, name, website) VALUES (@id, @name, @website)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, website = excluded.website
  `);
  for (const m of manufacturers) upsertManufacturer.run(m);

  const productLines = [
    { id: "lenovo-thinkcentre-tiny", manufacturerId: "lenovo", name: "ThinkCentre Tiny" },
    { id: "dell-optiplex-micro", manufacturerId: "dell", name: "OptiPlex Micro" },
    { id: "hp-elitedesk-mini", manufacturerId: "hp", name: "EliteDesk Desktop Mini" },
    { id: "hp-prodesk-mini", manufacturerId: "hp", name: "ProDesk Desktop Mini" },
    { id: "netgear-unmanaged", manufacturerId: "netgear", name: "Unmanaged Switches" },
    { id: "netgear-plus", manufacturerId: "netgear", name: "Plus / Easy Smart Switches" },
    { id: "netgear-s350", manufacturerId: "netgear", name: "S350 Smart Switches" },
    { id: "tp-link-easy-smart", manufacturerId: "tp-link", name: "Easy Smart Switches" },
    { id: "tp-link-unmanaged-poe", manufacturerId: "tp-link", name: "Unmanaged PoE Switches" },
    { id: "ubiquiti-unifi-switching", manufacturerId: "ubiquiti", name: "UniFi Switching" },
    { id: "ubiquiti-unifi-gateways", manufacturerId: "ubiquiti", name: "UniFi Gateways" },
    { id: "ubiquiti-edgemax", manufacturerId: "ubiquiti", name: "EdgeMAX" },
    { id: "mikrotik-crs", manufacturerId: "mikrotik", name: "Cloud Router Switches" },
    { id: "mikrotik-css", manufacturerId: "mikrotik", name: "Cloud Smart Switches" },
    { id: "mikrotik-routerboard", manufacturerId: "mikrotik", name: "RouterBOARD" },
    { id: "qnap-qsw", manufacturerId: "qnap", name: "QSW Switches" },
    { id: "firewalla-gold", manufacturerId: "firewalla", name: "Gold" },
    { id: "asus-nuc", manufacturerId: "asus", name: "NUC" },
    { id: "icewhale-zimaboard", manufacturerId: "icewhale", name: "ZimaBoard" },
    { id: "lenovo-thinkstation-tiny", manufacturerId: "lenovo", name: "ThinkStation Tiny" },
    { id: "dell-wyse", manufacturerId: "dell", name: "Wyse Thin Clients" },
    { id: "hp-elite-mini", manufacturerId: "hp", name: "Elite Mini" },
    { id: "geekom-mini-pcs", manufacturerId: "geekom", name: "Mini PCs" },
    { id: "zotac-zbox-edge", manufacturerId: "zotac", name: "ZBOX edge" },
    { id: "netgear-smart-cloud", manufacturerId: "netgear", name: "Smart Switches with Cloud Management" },
    { id: "tp-link-unmanaged", manufacturerId: "tp-link", name: "Unmanaged Switches" },
    { id: "tp-link-omada", manufacturerId: "tp-link", name: "Omada" },
    { id: "d-link-dgs-1100", manufacturerId: "d-link", name: "DGS-1100 Smart Managed Switches" },
    { id: "cisco-business-110", manufacturerId: "cisco", name: "Business 110 Series" },
    { id: "zyxel-gs1200", manufacturerId: "zyxel", name: "GS1200 Web Managed Switches" },
    { id: "gl-inet-security-gateways", manufacturerId: "gl-inet", name: "Security Gateways" },
    { id: "netgate-appliances", manufacturerId: "netgate", name: "pfSense+ Appliances" },
  ];
  const upsertLine = db.prepare(`
    INSERT INTO product_lines (id, manufacturer_id, name) VALUES (@id, @manufacturerId, @name)
    ON CONFLICT(id) DO UPDATE SET manufacturer_id = excluded.manufacturer_id, name = excluded.name
  `);
  for (const line of productLines) upsertLine.run(line);

  // Devices are curated, so the seed is the source of truth for every
  // field: an existing row is updated in place (same id), which also
  // carries older databases forward as numbers or sources are corrected.
  const upsertDevice = db.prepare(`
    INSERT INTO devices
      (id, name, manufacturer_id, product_line_id, u_height, depth_mm, weight_kg, wattage, width_mm, height_mm, source_url, source, status, is_kit_item, category,
       board_layout_id, cable_side, parts_above_mm, parts_below_mm, ports_from_mm, ports_to_mm, ports_bottom_mm, ports_top_mm)
    VALUES (@id, @name, @manufacturerId, @productLineId, @uHeight, @depthMm, @weightKg, @wattage, @widthMm, @heightMm, @sourceUrl, @source, @status, @isKitItem, @category,
       @boardLayoutId, @cableSide, @partsAboveMm, @partsBelowMm, @portsFromMm, @portsToMm, @portsBottomMm, @portsTopMm)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name, manufacturer_id = excluded.manufacturer_id, product_line_id = excluded.product_line_id,
      u_height = excluded.u_height, depth_mm = excluded.depth_mm, weight_kg = excluded.weight_kg,
      wattage = excluded.wattage, width_mm = excluded.width_mm, height_mm = excluded.height_mm,
      source_url = excluded.source_url, status = excluded.status, is_kit_item = excluded.is_kit_item, category = excluded.category,
      board_layout_id = excluded.board_layout_id, cable_side = excluded.cable_side,
      parts_above_mm = excluded.parts_above_mm, parts_below_mm = excluded.parts_below_mm,
      ports_from_mm = excluded.ports_from_mm, ports_to_mm = excluded.ports_to_mm,
      ports_bottom_mm = excluded.ports_bottom_mm, ports_top_mm = excluded.ports_top_mm
  `);
  const notABoard = {
    boardLayoutId: null,
    cableSide: null,
    partsAboveMm: null,
    partsBelowMm: null,
    portsFromMm: null,
    portsToMm: null,
    portsBottomMm: null,
    portsTopMm: null,
  };

  upsertDevice.run({
    id: KIT_SKU,
    name: "leftfootLabs 5U 10-inch Rack Kit",
    manufacturerId: "leftfootlabs",
    productLineId: null,
    uHeight: 5,
    depthMm: 254,
    weightKg: null, // frame not yet weighed — unpublished, not 0
    wattage: 0,
    widthMm: null,
    heightMm: null,
    sourceUrl: null,
    source: "curated",
    status: "approved",
    isKitItem: 1,
    category: "misc",
    ...notABoard,
  });

  // Bare drives, by size rather than by brand: the standards fix a drive's
  // size and its screw holes, so any of them fits the same printed plate.
  // Watts are the makers' averages in use, from the hungriest model on each
  // sheet: 2.5W for Samsung's 870 EVO and 10.1W for Seagate's IronWolf. The
  // IronWolf's 720g is on its sheet too; the 870 EVO's 48g is from Samsung's
  // brochure. A stack is that many drives. Ids match backend/src/lib/drives.ts, which has the room
  // each one takes on its plate; these are the drive's own dimensions.
  const drive = { manufacturerId: null, productLineId: null, uHeight: 1, source: "curated", status: "approved", isKitItem: 0, category: "component", ...notABoard };
  for (const count of [1, 2, 3, 4]) {
    upsertDevice.run({
      ...drive,
      id: count === 1 ? "drive-2-5in" : `drive-2-5in-x${count}`,
      name: count === 1 ? "2.5-inch Drive" : `2.5-inch Drives ×${count}, stacked`,
      depthMm: 100.35,
      widthMm: 69.85,
      heightMm: 7,
      weightKg: Math.round(count * 48) / 1000,
      wattage: count * 2.5,
      sourceUrl: "https://download.semiconductor.samsung.com/resources/data-sheet/Samsung_SSD_870_EVO_Data_Sheet_Rev1.1_230509_10129500053000.pdf",
    });
  }
  upsertDevice.run({
    ...drive,
    id: "drive-3-5in",
    name: "3.5-inch Hard Drive",
    depthMm: 147,
    widthMm: 101.6,
    heightMm: 26.1,
    weightKg: 0.72,
    wattage: 10.1,
    sourceUrl: "https://www.seagate.com/content/dam/seagate/en/content-fragments/products/datasheets/ironwolf-12tb/ironwolf-16tb-DS1904-22-2404US-en_US.pdf",
  });

  // Real devices, every number from the manufacturer's own published
  // spec (sourceUrl). The first four are the home lab this planner was
  // built around; the rest are common 1-litre PCs and small switches.
  //
  // Conventions:
  // - widthMm / heightMm are the FRONT face as the device sits flat on a
  //   shelf (the side with the ports). Lenovo and HP publish W × D × H in
  //   that orientation already. Dell publishes the Micro standing up
  //   (H 182 × W 36 × D 178), so lying flat it's 182 wide × 36 tall.
  // - uHeight is the rack units the device needs: everything here sits
  //   inside one 1U shelf.
  // - wattage: switches use the published maximum. The PCs use their 35W
  //   processor class (every model here ships with 35W "T" processors) —
  //   the adapter rating would overstate real draw several times over.
  //   Replace with a UPS-measured number when one exists.
  // - weightKg is null when the maker doesn't publish one (TP-Link).
  // - HP no longer hosts datasheets for these older Desktop Minis; their
  //   links go to copies of HP's own datasheet kept by resellers.
  // - Nothing wider than MAX_DEVICE_WIDTH_MM gets in (checked below).
  const realDevices = [
    // ── Lenovo ThinkCentre Tiny ──
    {
      // PSREF: 179 x 182.9 x 34.5mm (37mm on its rubber feet), 1.32kg.
      id: "lenovo-thinkcentre-m920q",
      name: "Lenovo ThinkCentre M920q Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.32,
      wattage: 35,
      widthMm: 179,
      heightMm: 37, // on its rubber feet, as it sits on a shelf
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M920_Tiny/ThinkCentre_M920_Tiny_Spec.PDF",
    },
    {
      // PSREF: 179 x 183 x 34.5 / 37mm with rubber feet, around 1.32kg.
      id: "lenovo-thinkcentre-m720q",
      name: "Lenovo ThinkCentre M720q Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 183,
      weightKg: 1.32,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M720_Tiny/ThinkCentre_M720_Tiny_Spec.PDF",
    },
    {
      // PSREF: 179 x 183 x 34.5 / 37mm with rubber feet, around 1.25kg.
      id: "lenovo-thinkcentre-m70q",
      name: "Lenovo ThinkCentre M70q Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 183,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M70q/ThinkCentre_M70q_Spec.PDF",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm with rubber feet, around 1.25kg.
      id: "lenovo-thinkcentre-m70q-gen5",
      name: "Lenovo ThinkCentre M70q Gen 5 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M70q_Gen_5/ThinkCentre_M70q_Gen_5_Spec.pdf",
    },
    // ── Dell OptiPlex Micro (published standing: H × W × D) ──
    {
      // Dell: H 18.2cm x W 3.6cm x D 17.8cm, 1.18kg.
      id: "dell-optiplex-3070-micro",
      name: "Dell OptiPlex 3070 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.18,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://dell.com/en-us/shop/cty/pdp/spd/optiplex-3070-micro",
    },
    {
      // Dell: H 18.2cm x W 3.6cm x D 17.8cm, 1.18kg.
      id: "dell-optiplex-7070-micro",
      name: "Dell OptiPlex 7070 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.18,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/hr/business/p/optiplex-7070-micro/pd",
    },
    {
      // Dell: H 183mm x W 36mm x D 178mm, starting weight 1.30kg.
      id: "dell-optiplex-7080-micro",
      name: "Dell OptiPlex 7080 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.3,
      wattage: 35,
      widthMm: 183,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/hr/business/p/optiplex-7080-micro/pd",
    },
    // ── HP Desktop Mini (17.7 x 17.5 x 3.4cm, W × D × H) ──
    {
      // HP datasheet (35W model, reseller copy): 17.7 x 17.5 x 3.4cm, 0.96kg.
      id: "hp-elitedesk-800-g4-mini",
      name: "HP EliteDesk 800 G4 Desktop Mini (35W)",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-elitedesk-mini",
      depthMm: 175,
      weightKg: 0.96,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://cdn.blueally.com/itsmartbuys/datasheets/workstation/elitedesk-800-g4-desktop-mini.pdf",
    },
    {
      // HP product sheet (reseller copy): 17.7 x 17.5 x 3.4cm, 1.25kg.
      id: "hp-prodesk-600-g4-mini",
      name: "HP ProDesk 600 G4 Desktop Mini",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-prodesk-mini",
      depthMm: 175,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://content.etilize.com/Additional-pdf1/1079783071.pdf",
    },
    {
      // HP datasheet (reseller copy): 17.7 x 17.5 x 3.4cm, 1.25kg.
      id: "hp-prodesk-600-g5-mini",
      name: "HP ProDesk 600 G5 Desktop Mini",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-prodesk-mini",
      depthMm: 175,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://barcodesinc.com/media/pdf/HP/prodesk-600-g5-dm.pdf",
    },
    // ── NETGEAR ──
    {
      // NETGEAR GS308E (hardware v4): 158 x 101 x 29mm, 0.5kg, 3.7W max.
      id: "netgear-gs308e",
      name: "NETGEAR GS308E 8-Port Gigabit Easy Smart Switch",
      manufacturerId: "netgear",
      category: "switch",
      productLineId: "netgear-plus",
      depthMm: 101,
      weightKg: 0.5,
      wattage: 3.7,
      widthMm: 158,
      heightMm: 29,
      sourceUrl: "https://www.netgear.com/au/business/wired/switches/easy-smart/gs308ev4/",
    },
    {
      // NETGEAR GS108E: 158 x 105 x 27mm, 0.55kg, 4.45W max.
      id: "netgear-gs108e",
      name: "NETGEAR GS108E 8-Port Gigabit Plus Switch",
      manufacturerId: "netgear",
      category: "switch",
      productLineId: "netgear-plus",
      depthMm: 105,
      weightKg: 0.55,
      wattage: 4.45,
      widthMm: 158,
      heightMm: 27,
      sourceUrl: "https://netgear.com/in/business/wired/switches/plus/gs108e",
    },
    {
      // NETGEAR GS308T (S350 series, smart managed): 158 x 101 x 30mm,
      // 0.41kg, 6.4W max. Not the plain unmanaged GS308 — same footprint,
      // different switch.
      id: "netgear-gs308t",
      name: "NETGEAR GS308T S350 8-Port Gigabit Smart Managed Switch",
      manufacturerId: "netgear",
      category: "switch",
      productLineId: "netgear-s350",
      depthMm: 101,
      weightKg: 0.41,
      wattage: 6.4,
      widthMm: 158,
      heightMm: 30,
      sourceUrl: "https://es.netgear.com/in/business/wired/switches/smart/gs308t/",
    },
    {
      // NETGEAR GS305 (v3): 101 x 94 x 29mm, 0.24kg, 2.34W max.
      id: "netgear-gs305",
      name: "NETGEAR GS305 5-Port Gigabit Unmanaged Switch",
      manufacturerId: "netgear",
      category: "switch",
      productLineId: "netgear-unmanaged",
      depthMm: 94,
      weightKg: 0.24,
      wattage: 2.34,
      widthMm: 101,
      heightMm: 29,
      sourceUrl: "https://www.netgear.com/in/business/wired/switches/unmanaged/gs305/",
    },
    {
      // NETGEAR GS308 (v3): 158 x 101 x 29mm, 0.39kg, 3.04W max.
      // Id carries "v3": a plain "netgear-gs308" row was once seeded by
      // mistake in place of the GS308T, and older databases have it
      // deleted below — keeping the ids apart means that cleanup can never
      // remove this real switch.
      id: "netgear-gs308v3",
      name: "NETGEAR GS308 8-Port Gigabit Unmanaged Switch",
      manufacturerId: "netgear",
      category: "switch",
      productLineId: "netgear-unmanaged",
      depthMm: 101,
      weightKg: 0.39,
      wattage: 3.04,
      widthMm: 158,
      heightMm: 29,
      sourceUrl: "https://www.netgear.com/ae/business/wired/switches/unmanaged/gs308/",
    },
    // ── TP-Link (TP-Link doesn't publish switch weights) ──
    {
      // TP-Link: 99.8 x 98 x 25mm. 4.29W for the switch itself with
      // nothing powered over PoE; up to ~74W with its full 65W PoE budget
      // in use — that goes to whatever is plugged in, so it isn't counted
      // against the switch here.
      id: "tp-link-tl-sg1005p",
      name: "TP-Link TL-SG1005P 5-Port Gigabit PoE+ Switch",
      manufacturerId: "tp-link",
      category: "switch",
      productLineId: "tp-link-unmanaged-poe",
      depthMm: 98,
      weightKg: null,
      wattage: 4.29,
      widthMm: 99.8,
      heightMm: 25,
      sourceUrl: "https://www.omadanetworks.com/au/business-networking/soho-switch-unmanaged/tl-sg1005p/v2/",
    },
    {
      // TP-Link datasheet: 100 x 98 x 25mm, 2.658W max.
      id: "tp-link-tl-sg105e",
      name: "TP-Link TL-SG105E 5-Port Gigabit Easy Smart Switch",
      manufacturerId: "tp-link",
      category: "switch",
      productLineId: "tp-link-easy-smart",
      depthMm: 98,
      weightKg: null,
      wattage: 2.658,
      widthMm: 100,
      heightMm: 25,
      sourceUrl: "https://static.tp-link.com/2018/201804/20180417/Unmanaged%20Pro%20Switches%20Datasheet.pdf",
    },
    {
      // TP-Link datasheet: 158 x 101 x 25mm, 3.552W max.
      id: "tp-link-tl-sg108e",
      name: "TP-Link TL-SG108E 8-Port Gigabit Easy Smart Switch",
      manufacturerId: "tp-link",
      category: "switch",
      productLineId: "tp-link-easy-smart",
      depthMm: 101,
      weightKg: null,
      wattage: 3.552,
      widthMm: 158,
      heightMm: 25,
      sourceUrl: "https://static.tp-link.com/2018/201804/20180417/Unmanaged%20Pro%20Switches%20Datasheet.pdf",
    },
    // ── Added 2026-12-15: commonly racked 10-inch gear ──
    // Only gear that fits a 1U tray (see assertFitsATray) and has a
    // manufacturer spec sheet behind every number. Network gear's wattage
    // is its maximum without PoE output, like the TL-SG1005P above.
    // Ubiquiti publishes L × W × H without saying which side has the
    // ports; widthMm here is the side the ports are on.
    // ── Ubiquiti ──
    {
      // Ubiquiti: 99.6 x 163.7 x 31.7mm, 295g, 8W max excluding PoE output.
      id: "ubiquiti-usw-lite-8-poe",
      name: "Ubiquiti UniFi Switch Lite 8 PoE (USW-Lite-8-PoE)",
      manufacturerId: "ubiquiti",
      category: "switch",
      productLineId: "ubiquiti-unifi-switching",
      depthMm: 99.6,
      weightKg: 0.295,
      wattage: 8,
      widthMm: 163.7,
      heightMm: 31.7,
      sourceUrl: "https://techspecs.ui.com/unifi/switching/usw-lite-8-poe",
    },
    {
      // Ubiquiti: 107 x 70 x 21mm, 150g, 2.5W max.
      id: "ubiquiti-usw-flex-mini",
      name: "Ubiquiti UniFi Flex Mini (USW-Flex-Mini)",
      manufacturerId: "ubiquiti",
      category: "switch",
      productLineId: "ubiquiti-unifi-switching",
      depthMm: 70,
      weightKg: 0.15,
      wattage: 2.5,
      widthMm: 107,
      heightMm: 21,
      sourceUrl: "https://techspecs.ui.com/unifi/switching/usw-flex-mini",
    },
    {
      // Ubiquiti: 117.1 x 90 x 21.2mm, 206g, 5W max on its AC/DC adapter.
      id: "ubiquiti-usw-flex-2-5g-5",
      name: "Ubiquiti UniFi Flex Mini 2.5G (USW-Flex-2.5G-5)",
      manufacturerId: "ubiquiti",
      category: "switch",
      productLineId: "ubiquiti-unifi-switching",
      depthMm: 90,
      weightKg: 0.206,
      wattage: 5,
      widthMm: 117.1,
      heightMm: 21.2,
      sourceUrl: "https://techspecs.ui.com/unifi/switching/usw-flex-2-5g-5",
    },
    {
      // Ubiquiti: 203 x 76 x 33mm, 320g (switch alone), 8W max on its
      // adapter excluding PoE output. Exactly the widest a faceplate takes.
      id: "ubiquiti-usw-ultra",
      name: "Ubiquiti UniFi Switch Ultra (USW-Ultra)",
      manufacturerId: "ubiquiti",
      category: "switch",
      productLineId: "ubiquiti-unifi-switching",
      depthMm: 76,
      weightKg: 0.32,
      wattage: 8,
      widthMm: 203,
      heightMm: 33,
      sourceUrl: "https://techspecs.ui.com/unifi/switching/usw-ultra",
    },
    {
      // Ubiquiti: 141.8 x 127.6 x 30mm, 520g, 6.2W max.
      id: "ubiquiti-ucg-ultra",
      name: "Ubiquiti UniFi Cloud Gateway Ultra (UCG-Ultra)",
      manufacturerId: "ubiquiti",
      category: "router",
      productLineId: "ubiquiti-unifi-gateways",
      depthMm: 127.6,
      weightKg: 0.52,
      wattage: 6.2,
      widthMm: 141.8,
      heightMm: 30,
      sourceUrl: "https://techspecs.ui.com/unifi/cloud-gateways/ucg-ultra",
    },
    {
      // Ubiquiti: 141.8 x 127.6 x 30mm, 519g, 16.1W max.
      id: "ubiquiti-ucg-max",
      name: "Ubiquiti UniFi Cloud Gateway Max (UCG-Max)",
      manufacturerId: "ubiquiti",
      category: "router",
      productLineId: "ubiquiti-unifi-gateways",
      depthMm: 127.6,
      weightKg: 0.519,
      wattage: 16.1,
      widthMm: 141.8,
      heightMm: 30,
      sourceUrl: "https://techspecs.ui.com/unifi/cloud-gateways/ucg-max",
    },
    {
      // Ubiquiti: 98 x 98 x 30mm, 320g, 3.83W max.
      id: "ubiquiti-uxg-lite",
      name: "Ubiquiti UniFi Gateway Lite (UXG-Lite)",
      manufacturerId: "ubiquiti",
      category: "router",
      productLineId: "ubiquiti-unifi-gateways",
      depthMm: 98,
      weightKg: 0.32,
      wattage: 3.83,
      widthMm: 98,
      heightMm: 30,
      sourceUrl: "https://techspecs.ui.com/unifi/advanced-hosting/uxg-lite",
    },
    {
      // Ubiquiti: 110 x 75 x 22mm, 175g, 5W max.
      id: "ubiquiti-er-x",
      name: "Ubiquiti EdgeRouter X (ER-X)",
      manufacturerId: "ubiquiti",
      category: "router",
      productLineId: "ubiquiti-edgemax",
      depthMm: 75,
      weightKg: 0.175,
      wattage: 5,
      widthMm: 110,
      heightMm: 22,
      sourceUrl: "https://techspecs.ui.com/uisp/wired/er-x",
    },
    // ── MikroTik (doesn't publish weights) ──
    {
      // MikroTik: 141 x 115 x 28mm, 10W max without attachments.
      id: "mikrotik-crs305-1g-4s-in",
      name: "MikroTik CRS305-1G-4S+IN",
      manufacturerId: "mikrotik",
      category: "switch",
      productLineId: "mikrotik-crs",
      depthMm: 115,
      weightKg: null,
      wattage: 10,
      widthMm: 141,
      heightMm: 28,
      sourceUrl: "https://mikrotik.com/product/crs305_1g_4s_in",
    },
    {
      // MikroTik: 113 x 139 x 28mm, 5W max. Sold as the RB260GS.
      id: "mikrotik-css106-5g-1s",
      name: "MikroTik CSS106-5G-1S (RB260GS)",
      manufacturerId: "mikrotik",
      category: "switch",
      productLineId: "mikrotik-css",
      depthMm: 139,
      weightKg: null,
      wattage: 5,
      widthMm: 113,
      heightMm: 28,
      sourceUrl: "https://mikrotik.com/product/RB260GS",
    },
    {
      // MikroTik: 113 x 89 x 28mm, 6W max without attachments.
      id: "mikrotik-hex-s",
      name: "MikroTik hEX S (RB760iGS)",
      manufacturerId: "mikrotik",
      category: "router",
      productLineId: "mikrotik-routerboard",
      depthMm: 89,
      weightKg: null,
      wattage: 6,
      widthMm: 113,
      heightMm: 28,
      sourceUrl: "https://mikrotik.com/product/hex_s",
    },
    // ── More TP-Link and NETGEAR switches ──
    {
      // TP-Link: 158 x 101 x 25mm, 5.15W max with nothing powered over PoE.
      id: "tp-link-tl-sg108pe",
      name: "TP-Link TL-SG108PE 8-Port Gigabit Easy Smart Switch with 4-Port PoE+",
      manufacturerId: "tp-link",
      category: "switch",
      productLineId: "tp-link-easy-smart",
      depthMm: 101,
      weightKg: null,
      wattage: 5.15,
      widthMm: 158,
      heightMm: 25,
      sourceUrl: "https://www.tp-link.com/sa/products/details/tl-sg108pe.html",
    },
    {
      // NETGEAR: 158 x 101 x 29mm, 0.54kg, 7.0W max without PoE.
      id: "netgear-gs108pe",
      name: "NETGEAR GS108PE 8-Port Gigabit Plus Switch with 4-Port PoE",
      manufacturerId: "netgear",
      category: "switch",
      productLineId: "netgear-plus",
      depthMm: 101,
      weightKg: 0.54,
      wattage: 7,
      widthMm: 158,
      heightMm: 29,
      sourceUrl: "https://netgear.com/ae/business/wired/switches/plus/gs108pe",
    },
    {
      // NETGEAR: 94 x 100 x 27mm, 0.252kg, 2.6W max.
      id: "netgear-gs105ev2",
      name: "NETGEAR GS105Ev2 5-Port Gigabit Easy Smart Switch",
      manufacturerId: "netgear",
      category: "switch",
      productLineId: "netgear-plus",
      depthMm: 100,
      weightKg: 0.252,
      wattage: 2.6,
      widthMm: 94,
      heightMm: 27,
      sourceUrl: "https://www.netgear.com/ie/business/wired/switches/plus/gs105ev2/",
    },
    // ── QNAP ──
    {
      // QNAP (H x W x D): 34 x 180 x 145mm, 0.722kg, 12W max. The original
      // (now "legacy") model; the later QSW-2104-2T-R2 is a smaller case.
      id: "qnap-qsw-2104-2t",
      name: "QNAP QSW-2104-2T",
      manufacturerId: "qnap",
      category: "switch",
      productLineId: "qnap-qsw",
      depthMm: 145,
      weightKg: 0.722,
      wattage: 12,
      widthMm: 180,
      heightMm: 34,
      sourceUrl: "https://www.qnap.com/en-as/product/qsw-2104-2t/specs",
    },
    // ── Firewall appliances ──
    {
      // Firewalla: 13 x 11 x 3.4cm, 565g, about 10–15W (the top of the
      // range is used).
      id: "firewalla-gold-plus",
      name: "Firewalla Gold Plus",
      manufacturerId: "firewalla",
      category: "router",
      productLineId: "firewalla-gold",
      depthMm: 110,
      weightKg: 0.565,
      wattage: 15,
      widthMm: 130,
      heightMm: 34,
      sourceUrl: "https://firewalla.com/products/gold-plus-sfp",
    },
    // ── More 1-litre PCs ──
    {
      // PSREF: 179 x 183 x 34.5 / 37mm with rubber feet, 1.32kg.
      id: "lenovo-thinkcentre-m920x",
      name: "Lenovo ThinkCentre M920x Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 183,
      weightKg: 1.32,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M920x_Tiny/ThinkCentre_M920x_Tiny_Spec.PDF",
    },
    {
      // PSREF: 179 x 183 x 34.5 / 37mm with rubber feet, 1.25kg.
      id: "lenovo-thinkcentre-m75q-gen2",
      name: "Lenovo ThinkCentre M75q Gen 2 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 183,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M75q_Gen_2/ThinkCentre_M75q_Gen_2_Spec.pdf",
    },
    {
      // PSREF: 179 x 183 x 34.5 / 37mm with rubber feet, 1.25kg.
      id: "lenovo-thinkcentre-m90q",
      name: "Lenovo ThinkCentre M90q Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 183,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M90q/ThinkCentre_M90q_Spec.PDF",
    },
    {
      // Dell datasheet (reseller copy), standing H x W x D:
      // 18.2 x 3.6 x 17.8cm, minimum 1.18kg.
      id: "dell-optiplex-3050-micro",
      name: "Dell OptiPlex 3050 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.18,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://cdn.shopify.com/s/files/1/0103/2368/9529/files/Dell_Optiplex-3050_Datasheet.pdf",
    },
    {
      // Dell: width 36, depth 183, height 178.5mm standing; starting weight
      // 1.30kg. Lying flat: 178.5mm wide, 36mm tall, 183mm deep.
      id: "dell-optiplex-7090-micro",
      name: "Dell OptiPlex 7090 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 183,
      weightKg: 1.3,
      wattage: 35,
      widthMm: 178.5,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/en-ca/shop/cty/pdp/spd/optiplex-7090-micro",
    },
    {
      // HP product sheet (reseller copy): 6.96 x 6.88 x 1.33in, 0.96kg.
      // Every HP Desktop Mini here is the same 17.7 x 17.5 x 3.4cm case.
      id: "hp-elitedesk-800-g5-mini",
      name: "HP EliteDesk 800 G5 Desktop Mini",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-elitedesk-mini",
      depthMm: 175,
      weightKg: 0.96,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://inquirecontent2.ingrammicro.com/Manufacturer-Brochure/1065620379.pdf",
    },
    {
      // HP product sheet (reseller copy): 17.7 x 17.5 x 3.4cm, 1.42kg.
      id: "hp-elitedesk-800-g6-mini",
      name: "HP EliteDesk 800 G6 Desktop Mini",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-elitedesk-mini",
      depthMm: 175,
      weightKg: 1.42,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://content.etilize.com/Manufacturer-Brochure/1066687512.pdf",
    },
    {
      // HP eDatasheet (reseller copy): 17.7 x 17.5 x 3.4cm, 1.25kg.
      id: "hp-prodesk-400-g6-mini",
      name: "HP ProDesk 400 G6 Desktop Mini",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-prodesk-mini",
      depthMm: 175,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://inquirecontent1.ingrammicro.com/Manufacturer-Brochure/1064800091.pdf",
    },
    {
      // ASUS: slim chassis 117 x 112 x 37mm (W x D x H), 500g with a Core
      // Ultra. Wattage: its Core Ultra 5 125H runs at a 40W cTDP. The
      // tall chassis (54mm) is too tall for a 1U tray.
      id: "asus-nuc-14-pro-slim",
      name: "ASUS NUC 14 Pro (slim chassis)",
      manufacturerId: "asus",
      category: "pc",
      productLineId: "asus-nuc",
      depthMm: 112,
      weightKg: 0.5,
      wattage: 40,
      widthMm: 117,
      heightMm: 37,
      sourceUrl: "https://asus.com/displays-desktops/nucs/nuc-mini-pcs/asus-nuc-14-pro/techspec",
    },
    // ── IceWhale ZimaBoard ──
    // Zima lists W × D × H with the long side first, but the ports are on
    // the short face: three published 10-inch ZimaBoard racks cut their
    // openings in it (75 × 34.4mm for the first ZimaBoard, 77–78.5 ×
    // 31–32mm for ZimaBoard 2). Wattage is the processor's, per Intel, as
    // for the other small PCs.
    {
      // zimaspace.com: 138.7 x 81.4 x 34.9mm, 278g. Intel Celeron N3450: TDP 6W.
      id: "icewhale-zimaboard-832",
      name: "ZimaBoard 832",
      manufacturerId: "icewhale",
      category: "pc",
      productLineId: "icewhale-zimaboard",
      depthMm: 138.7,
      weightKg: 0.278,
      wattage: 6,
      widthMm: 81.4,
      heightMm: 34.9,
      sourceUrl: "https://www.zimaspace.com/products/single-board-server",
    },
    {
      // zimaspace.com: 140 x 83 x 31mm; weight "WIP" (unpublished). Intel N150: base power 6W.
      id: "icewhale-zimaboard-2",
      name: "ZimaBoard 2",
      manufacturerId: "icewhale",
      category: "pc",
      productLineId: "icewhale-zimaboard",
      depthMm: 140,
      weightKg: null,
      wattage: 6,
      widthMm: 83,
      heightMm: 31,
      sourceUrl: "https://www.zimaspace.com/products/single-board2-server",
    },
    // ── Added 2026-12-23 from three lists of commonly racked 10-inch gear ──
    // The same rules: fits a 1U tray, and the maker's own spec sheet behind
    // the numbers. Where a maker no longer publishes one (older Dell
    // Micros), three or more retail or reference listings that agree stand
    // in, and the comment says whose. A weight the sources disagree on is
    // left null rather than picked.
    // ── Added 2026-12-23: PCs ──
    {
      // PSREF: 179 x 182.9 x 34.5mm, 1.32kg. PSREF gives this older Tiny no
      // height on its feet; the same chassis is 37mm on them (M720q PSREF).
      id: "lenovo-thinkcentre-m710q",
      name: "Lenovo ThinkCentre M710q Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.32,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M710_Tiny/ThinkCentre_M710_Tiny_Spec.PDF",
    },
    {
      // PSREF: 179 x 182.9 x 34.5mm, 1.32kg; 37mm on its feet, as the M710q.
      id: "lenovo-thinkcentre-m910q",
      name: "Lenovo ThinkCentre M910q Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.32,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M910_Tiny/ThinkCentre_M910_Tiny_Spec.PDF",
    },
    {
      // PSREF: 179 x 183 x 34.5 / 37mm with rubber feet, 1.32kg. AMD Ryzen PRO
      // "GE" processors, 35W.
      id: "lenovo-thinkcentre-m75q",
      name: "Lenovo ThinkCentre M75q Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 183,
      weightKg: 1.32,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M75q_Tiny/ThinkCentre_M75q_Tiny_Spec.html",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm with rubber feet, around 1.25kg.
      id: "lenovo-thinkcentre-m70q-gen2",
      name: "Lenovo ThinkCentre M70q Gen 2 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M70q_Gen_2/ThinkCentre_M70q_Gen_2_Spec.html",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm with rubber feet, around 1.25kg.
      id: "lenovo-thinkcentre-m70q-gen3",
      name: "Lenovo ThinkCentre M70q Gen 3 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M70q_Gen_3/ThinkCentre_M70q_Gen_3_Spec.html",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm with rubber feet, around 1.25kg.
      id: "lenovo-thinkcentre-m70q-gen4",
      name: "Lenovo ThinkCentre M70q Gen 4 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M70q_Gen_4/ThinkCentre_M70q_Gen_4_Spec.html",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm, around 1.18kg.
      id: "lenovo-thinkcentre-m70q-gen6",
      name: "Lenovo ThinkCentre M70q Gen 6 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.18,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M70q_Gen_6/ThinkCentre_M70q_Gen_6_Spec.pdf",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm with rubber feet, around 1.25kg. Ryzen PRO
      // "GE" processors, 35W.
      id: "lenovo-thinkcentre-m75q-gen5",
      name: "Lenovo ThinkCentre M75q Gen 5 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M75q_Gen_5/ThinkCentre_M75q_Gen_5_Spec.PDF",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm with rubber feet, 1.25kg.
      id: "lenovo-thinkcentre-m90q-gen2",
      name: "Lenovo ThinkCentre M90q Gen 2 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M90q_Gen_2/ThinkCentre_M90q_Gen_2_Spec.html",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm with rubber feet, 1.25kg.
      id: "lenovo-thinkcentre-m90q-gen3",
      name: "Lenovo ThinkCentre M90q Gen 3 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M90q_Gen_3/ThinkCentre_M90q_Gen_3_Spec.html",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm with rubber feet, 1.25kg.
      id: "lenovo-thinkcentre-m90q-gen4",
      name: "Lenovo ThinkCentre M90q Gen 4 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M90q_Gen_4/ThinkCentre_M90q_Gen_4_Spec.html",
    },
    {
      // PSREF: 179 x 182.9 x 36.5mm with rubber feet, 1.25kg.
      id: "lenovo-thinkcentre-m90q-gen5",
      name: "Lenovo ThinkCentre M90q Gen 5 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkcentre-tiny",
      depthMm: 182.9,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 179,
      heightMm: 36.5,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkCentre/ThinkCentre_M90q_Gen_5/ThinkCentre_M90q_Gen_5_Spec.pdf",
    },
    {
      // PSREF, published standing (W x D x H): 37 x 182.9 x 179mm, 1.32kg.
      // Lying flat: 179mm wide, 37mm tall.
      id: "lenovo-thinkstation-p330-tiny",
      name: "Lenovo ThinkStation P330 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkstation-tiny",
      depthMm: 182.9,
      weightKg: 1.32,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkStation/ThinkStation_P330_Tiny/ThinkStation_P330_Tiny_Spec.html",
    },
    {
      // PSREF, published standing (W x D x H): 37 x 182.9 x 179mm, 1.4kg at its maximum configuration.
      // Lying flat: 179mm wide, 37mm tall.
      id: "lenovo-thinkstation-p340-tiny",
      name: "Lenovo ThinkStation P340 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkstation-tiny",
      depthMm: 182.9,
      weightKg: 1.4,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkStation/ThinkStation_P340_Tiny/ThinkStation_P340_Tiny_Spec.html",
    },
    {
      // PSREF, published standing (W x D x H): 37 x 182.9 x 179mm, 1.4kg at its maximum configuration.
      // Lying flat: 179mm wide, 37mm tall.
      id: "lenovo-thinkstation-p350-tiny",
      name: "Lenovo ThinkStation P350 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkstation-tiny",
      depthMm: 182.9,
      weightKg: 1.4,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkStation/ThinkStation_P350_Tiny/ThinkStation_P350_Tiny_Spec.html",
    },
    {
      // PSREF: 179 x 182.9 x 37mm with rubber feet, 1.4kg at its maximum
      // configuration.
      id: "lenovo-thinkstation-p360-tiny",
      name: "Lenovo ThinkStation P360 Tiny",
      manufacturerId: "lenovo",
      category: "pc",
      productLineId: "lenovo-thinkstation-tiny",
      depthMm: 182.9,
      weightKg: 1.4,
      wattage: 35,
      widthMm: 179,
      heightMm: 37,
      sourceUrl: "https://psref.lenovo.com/syspool/Sys/PDF/ThinkStation/ThinkStation_P360_Tiny/ThinkStation_P360_Tiny_Spec.html",
    },
    {
      // Dell no longer hosts this one's page; Micro Center, SHI and RackSolutions
      // agree: standing 18.2 x 3.6 x 17.8cm (H x W x D), 1.18kg.
      id: "dell-optiplex-3060-micro",
      name: "Dell OptiPlex 3060 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.18,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://www.microcenter.com/product/644715/dell-optiplex-3060-micro-desktop-computer-(refurbished)",
    },
    {
      // Dell: H 183 x W 36 x D 178mm, starting weight 1.16kg.
      id: "dell-optiplex-3080-micro",
      name: "Dell OptiPlex 3080 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.16,
      wattage: 35,
      widthMm: 183,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/hr/business/p/optiplex-3080-micro/pd",
    },
    {
      // Dell: W 36 x D 178.56 x H 182mm standing, starting weight 1.16kg.
      id: "dell-optiplex-3090-micro",
      name: "Dell OptiPlex 3090 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178.56,
      weightKg: 1.16,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/en-us/shop/cty/pdp/spd/optiplex-3090-micro",
    },
    {
      // Dell: H 18.2 x W 3.6 x D 17.8cm, 1.17kg.
      id: "dell-optiplex-5050-micro",
      name: "Dell OptiPlex 5050 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.17,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/en-hk/shop/pcs-desktop-computers/optiplex-5050-micro/spd/optiplex-5050-micro",
    },
    {
      // Dell's spec sheet (third-party copy): Micro 18.2 x 3.6 x 17.8cm
      // (H x W x D), minimum 1.18kg.
      id: "dell-optiplex-7050-micro",
      name: "Dell OptiPlex 7050 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.18,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://winraid.level1techs.com/uploads/short-url/yOp87Kd5qLtl5YSe2xDeN8TAbtR.pdf",
    },
    {
      // Dell's page lists only the tower and SFF now; Micro Center, Newegg and
      // RackSolutions agree: 7.2 x 1.4 x 7.0in (H x W x D), 1.18kg.
      id: "dell-optiplex-7060-micro",
      name: "Dell OptiPlex 7060 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.18,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://www.microcenter.com/product/636150/dell-optiplex-7060-micro-desktop-computer-(refurbished)",
    },
    {
      // Dell: H 182 x W 36 x D 178mm, 1.09kg minimum.
      id: "dell-optiplex-7010-micro",
      name: "Dell OptiPlex 7010 Micro",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.09,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/en-us/shop/desktops/micro/spd/optiplex-7010-micro",
    },
    {
      // Dell: H 182 x W 36 x D 178mm, 1.094kg minimum.
      id: "dell-optiplex-7020-micro",
      name: "Dell OptiPlex Micro 7020",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.094,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/en-ca/shop/dell-desktops-workstations/optiplex-micro-form-factor/spd/optiplex-7020-micro",
    },
    {
      // Dell: H 182 x W 36 x D 178mm, 1.08kg minimum. The Plus takes 65W
      // processors too; 35W is the class this catalog assumes for Micros.
      id: "dell-optiplex-7020-plus-micro",
      name: "Dell OptiPlex Micro Plus 7020",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-optiplex-micro",
      depthMm: 178,
      weightKg: 1.08,
      wattage: 35,
      widthMm: 182,
      heightMm: 36,
      sourceUrl: "https://www.dell.com/en-ph/shop/desktops/micro-form-factor-plus/spd/optiplex-7020-plus-micro",
    },
    {
      // Dell: slim chassis H 184 x W 35.6 x D 184mm; no weight on Dell's page.
      // Celeron J4105 / Pentium J5005: 10W TDP.
      id: "dell-wyse-5070",
      name: "Dell Wyse 5070 Thin Client",
      manufacturerId: "dell",
      category: "pc",
      productLineId: "dell-wyse",
      depthMm: 184,
      weightKg: null,
      wattage: 10,
      widthMm: 184,
      heightMm: 35.6,
      sourceUrl: "https://www.dell.com/en-my/shop/cty/pdp/spd/wyse-5070-thin-client",
    },
    {
      // HP datasheet (reseller copy): 17.7 x 17.5 x 3.42cm, 1.21kg.
      id: "hp-elitedesk-800-g3-mini",
      name: "HP EliteDesk 800 G3 Desktop Mini",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-elitedesk-mini",
      depthMm: 175,
      weightKg: 1.21,
      wattage: 35,
      widthMm: 177,
      heightMm: 34.2,
      sourceUrl: "https://content.etilize.com/Manufacturer-Brochure/1038002920.pdf",
    },
    {
      // HP datasheet (35W model, reseller copy): 17.7 x 17.5 x 3.4cm, 1.26kg.
      id: "hp-elitedesk-705-g4-mini",
      name: "HP EliteDesk 705 G4 Desktop Mini (35W)",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-elitedesk-mini",
      depthMm: 175,
      weightKg: 1.26,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://content.etilize.com/Manufacturer-Brochure/1049429190.pdf",
    },
    {
      // HP: 17.7 x 17.5 x 3.4cm, 1.42kg.
      id: "hp-elite-mini-800-g9",
      name: "HP Elite Mini 800 G9 Desktop PC",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-elite-mini",
      depthMm: 175,
      weightKg: 1.42,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://hp.com/ie-en/products/desktops/product-details/product-specifications/2101272903",
    },
    {
      // HP eDatasheet (reseller copy): 17.7 x 17.5 x 3.4cm, 1.25kg.
      id: "hp-prodesk-600-g6-mini",
      name: "HP ProDesk 600 G6 Desktop Mini",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-prodesk-mini",
      depthMm: 175,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://content.etilize.com/Manufacturer-Brochure/1064840187.pdf",
    },
    {
      // HP: 17.7 x 17.5 x 3.4cm, 1.25kg. AMD Ryzen PRO "GE" processors, 35W.
      id: "hp-prodesk-405-g6-mini",
      name: "HP ProDesk 405 G6 Desktop Mini",
      manufacturerId: "hp",
      category: "pc",
      productLineId: "hp-prodesk-mini",
      depthMm: 175,
      weightKg: 1.25,
      wattage: 35,
      widthMm: 177,
      heightMm: 34,
      sourceUrl: "https://hp.com/ie-en/products/desktops/product-details/product-specifications/2100918885",
    },
    {
      // ASUS: slim chassis 117 x 112 x 37mm (W x D x H), 510g barebone.
      // Wattage: its Core i5-1240P's 28W base power.
      id: "asus-nuc-12-pro-slim",
      name: "ASUS NUC 12 Pro (slim chassis)",
      manufacturerId: "asus",
      category: "pc",
      productLineId: "asus-nuc",
      depthMm: 112,
      weightKg: 0.51,
      wattage: 28,
      widthMm: 117,
      heightMm: 37,
      sourceUrl: "https://asus.com/nl/displays-desktops/nucs/nuc-kits/asus-nuc-12-pro/techspec",
    },
    {
      // GEEKOM's own page didn't load for checking; B&H, Liliputing and Neowin
      // agree on 112.4 x 112.4 x 37mm. Weights given vary (416–450g), so none
      // is used. Wattage: its Ryzen's 45W default (35–54W configurable).
      id: "geekom-a8",
      name: "GEEKOM A8",
      manufacturerId: "geekom",
      category: "pc",
      productLineId: "geekom-mini-pcs",
      depthMm: 112.4,
      weightKg: null,
      wattage: 45,
      widthMm: 112.4,
      heightMm: 37,
      sourceUrl: "https://www.bhphotovideo.com/c/product/1966478-REG/geekom_gma8r78745hs_161_a8_mini_desktop_computer.html",
    },
    {
      // ZOTAC: 149.5 x 149.5 x 28.5mm, the ZBOX edge chassis (weight not given).
      // Wattage: its Core Ultra 7 155H's 28W base power.
      id: "zotac-zbox-edge-mi672",
      name: "ZOTAC ZBOX edge MI672",
      manufacturerId: "zotac",
      category: "pc",
      productLineId: "zotac-zbox-edge",
      depthMm: 149.5,
      weightKg: null,
      wattage: 28,
      widthMm: 149.5,
      heightMm: 28.5,
      sourceUrl: "https://www.zotac.com/product/mini_pcs/zbox-edge-mi672-barebone",
    },
    // ── Added 2026-12-23: Switches ──
    {
      // NETGEAR: 158 x 102 x 27mm, 0.47kg; 4.9W max (NETGEAR's GS105/GS108
      // datasheet).
      id: "netgear-gs108",
      name: "NETGEAR GS108 8-Port Gigabit Unmanaged Switch",
      manufacturerId: "netgear",
      category: "switch",
      productLineId: "netgear-unmanaged",
      depthMm: 102,
      weightKg: 0.47,
      wattage: 4.9,
      widthMm: 158,
      heightMm: 27,
      sourceUrl: "https://www.netgear.com/ca-en/business/wired/switches/unmanaged/gs108/",
    },
    {
      // NETGEAR: 158 x 101 x 27mm, 0.43kg, 5.5W max (all ports, line rate).
      id: "netgear-gs108tv3",
      name: "NETGEAR GS108Tv3 8-Port Gigabit Smart Switch with Cloud Management",
      manufacturerId: "netgear",
      category: "switch",
      productLineId: "netgear-smart-cloud",
      depthMm: 101,
      weightKg: 0.43,
      wattage: 5.5,
      widthMm: 158,
      heightMm: 27,
      sourceUrl: "https://www.netgear.com/in/business/wired/switches/smart-cloud/gs108tv3/",
    },
    {
      // TP-Link: 158 x 101 x 25mm, 3.97W max (its pages give 3.75–3.97W; the
      // higher is used).
      id: "tp-link-tl-sg108",
      name: "TP-Link TL-SG108 8-Port Gigabit Desktop Switch",
      manufacturerId: "tp-link",
      category: "switch",
      productLineId: "tp-link-unmanaged",
      depthMm: 101,
      weightKg: null,
      wattage: 3.97,
      widthMm: 158,
      heightMm: 25,
      sourceUrl: "https://www.tp-link.com/ph/business-networking/unmanaged-switch/tl-sg108/",
    },
    {
      // TP-Link: 100 x 98 x 25mm, 3.0W max.
      id: "tp-link-tl-sg105",
      name: "TP-Link TL-SG105 5-Port Gigabit Desktop Switch",
      manufacturerId: "tp-link",
      category: "switch",
      productLineId: "tp-link-unmanaged",
      depthMm: 98,
      weightKg: null,
      wattage: 3,
      widthMm: 100,
      heightMm: 25,
      sourceUrl: "https://www.tp-link.com/home-networking/soho-switch/tl-sg105/",
    },
    {
      // TP-Link datasheet (v2.0): 158 x 101 x 25.4mm, 9.11W max.
      id: "tp-link-tl-sg108s-m2",
      name: "TP-Link TL-SG108S-M2 8-Port 2.5G Desktop Switch",
      manufacturerId: "tp-link",
      category: "switch",
      productLineId: "tp-link-unmanaged",
      depthMm: 101,
      weightKg: null,
      wattage: 9.11,
      widthMm: 158,
      heightMm: 25.4,
      sourceUrl: "https://static.tp-link.com/upload/product-overview/2026/202609/20260924/TL-SG108S-M2(UN)2.0_Datasheet.pdf",
    },
    {
      // TP-Link datasheet (v2.0): 99.8 x 98 x 25mm, 5.67W max.
      id: "tp-link-tl-sg105s-m2",
      name: "TP-Link TL-SG105S-M2 5-Port 2.5G Desktop Switch",
      manufacturerId: "tp-link",
      category: "switch",
      productLineId: "tp-link-unmanaged",
      depthMm: 98,
      weightKg: null,
      wattage: 5.67,
      widthMm: 99.8,
      heightMm: 25,
      sourceUrl: "https://static.tp-link.com/upload/product-overview/2026/202609/20260924/TL-SG105S-M2(UN)2.0 Datasheet.pdf",
    },
    {
      // D-Link (US, and its DGS-1100V2 datasheet): 145 x 82 x 28mm, 0.34kg,
      // 4.94W max. (Another revision's page gives 171 x 98 x 29mm; this is the
      // US one.)
      id: "d-link-dgs-1100-08v2",
      name: "D-Link DGS-1100-08V2 8-Port Gigabit Smart Managed Switch",
      manufacturerId: "d-link",
      category: "switch",
      productLineId: "d-link-dgs-1100",
      depthMm: 82,
      weightKg: 0.34,
      wattage: 4.94,
      widthMm: 145,
      heightMm: 28,
      sourceUrl: "https://www.dlink.com/us/en/products/dgs-1100-08v2-8-port-gigabit-smart-managed-switch",
    },
    {
      // Cisco: 110 x 100 x 30mm (W x D x H); 3.1W worst case. Copies of its
      // datasheet disagree on the weight, so none is used.
      id: "cisco-cbs110-5t-d",
      name: "Cisco Business CBS110-5T-D 5-Port Gigabit Unmanaged Switch",
      manufacturerId: "cisco",
      category: "switch",
      productLineId: "cisco-business-110",
      depthMm: 100,
      weightKg: null,
      wattage: 3.1,
      widthMm: 110,
      heightMm: 30,
      sourceUrl: "https://www.cisco.com/c/en/us/products/collateral/switches/business-110-series-unmanaged-switches/datasheet-c78-744158.html",
    },
    {
      // Cisco: 160 x 104 x 30mm (W x D x H), 0.43kg, 4.33W worst case.
      id: "cisco-cbs110-8t-d",
      name: "Cisco Business CBS110-8T-D 8-Port Gigabit Unmanaged Switch",
      manufacturerId: "cisco",
      category: "switch",
      productLineId: "cisco-business-110",
      depthMm: 104,
      weightKg: 0.43,
      wattage: 4.33,
      widthMm: 160,
      heightMm: 30,
      sourceUrl: "https://www.cisco.com/c/en/us/products/collateral/switches/business-110-series-unmanaged-switches/datasheet-c78-744158.html",
    },
    {
      // QNAP (H x W x D): 34 x 180 x 145mm, 0.577kg, 12W max.
      id: "qnap-qsw-1105-5t",
      name: "QNAP QSW-1105-5T",
      manufacturerId: "qnap",
      category: "switch",
      productLineId: "qnap-qsw",
      depthMm: 145,
      weightKg: 0.577,
      wattage: 12,
      widthMm: 180,
      heightMm: 34,
      sourceUrl: "https://www.qnap.com/en-us/product/qsw-1105-5t/specs",
    },
    {
      // Zyxel: 121 x 75 x 26mm, 233g, 2.67W max.
      id: "zyxel-gs1200-5",
      name: "Zyxel GS1200-5 5-Port Web Managed Gigabit Switch",
      manufacturerId: "zyxel",
      category: "switch",
      productLineId: "zyxel-gs1200",
      depthMm: 75,
      weightKg: 0.233,
      wattage: 2.67,
      widthMm: 121,
      heightMm: 26,
      sourceUrl: "https://www.zyxel.com/us/en-us/products/switch/5-port-8-port-web-managed-gigabit-switch-gs1200-series/specifications",
    },
    {
      // Zyxel: 155 x 85 x 26mm, 325g; 4.48W max (one of its pages says 4.37W;
      // the higher is used).
      id: "zyxel-gs1200-8",
      name: "Zyxel GS1200-8 8-Port Web Managed Gigabit Switch",
      manufacturerId: "zyxel",
      category: "switch",
      productLineId: "zyxel-gs1200",
      depthMm: 85,
      weightKg: 0.325,
      wattage: 4.48,
      widthMm: 155,
      heightMm: 26,
      sourceUrl: "https://www.zyxel.com/cn/sc/products/switch/gs1200-series/specifications",
    },
    // ── Added 2026-12-23: Routers & firewalls ──
    {
      // TP-Link: 158 x 101 x 25mm, 7.94W max.
      id: "tp-link-er605",
      name: "TP-Link Omada ER605 Gigabit VPN Gateway",
      manufacturerId: "tp-link",
      category: "router",
      productLineId: "tp-link-omada",
      depthMm: 101,
      weightKg: null,
      wattage: 7.94,
      widthMm: 158,
      heightMm: 25,
      sourceUrl: "https://static.tp-link.com/upload/product-overview/2025/202509/20250902/ER605(UN)2.20_Datasheet.pdf",
    },
    {
      // Ubiquiti: 98 x 98 x 30mm, 302g, 10W max. A Wi-Fi gateway: its
      // antennas are inside.
      id: "ubiquiti-ux",
      name: "Ubiquiti UniFi Express (UX)",
      manufacturerId: "ubiquiti",
      category: "router",
      productLineId: "ubiquiti-unifi-gateways",
      depthMm: 98,
      weightKg: 0.302,
      wattage: 10,
      widthMm: 98,
      heightMm: 30,
      sourceUrl: "https://techspecs.ui.com/unifi/cloud-gateways/ux",
    },
    {
      // MikroTik: 113 x 89 x 28mm, 10W max.
      id: "mikrotik-hex-refresh",
      name: "MikroTik hEX refresh (E50UG)",
      manufacturerId: "mikrotik",
      category: "router",
      productLineId: "mikrotik-routerboard",
      depthMm: 89,
      weightKg: null,
      wattage: 10,
      widthMm: 113,
      heightMm: 28,
      sourceUrl: "https://mikrotik.com/product/hex_2024",
    },
    {
      // Firewalla: 13 x 10 x 2.6cm, 427g, about 6–10W (the top of the range).
      id: "firewalla-gold-se",
      name: "Firewalla Gold SE",
      manufacturerId: "firewalla",
      category: "router",
      productLineId: "firewalla-gold",
      depthMm: 100,
      weightKg: 0.427,
      wattage: 10,
      widthMm: 130,
      heightMm: 26,
      sourceUrl: "https://firewalla.com/gold",
    },
    {
      // GL.iNet: 70 x 70 x 22mm, 157g (the aluminium MT2500A; the plastic
      // MT2500 is 60g), under 2.6W.
      id: "gl-inet-brume-2",
      name: "GL.iNet Brume 2 (GL-MT2500A)",
      manufacturerId: "gl-inet",
      category: "router",
      productLineId: "gl-inet-security-gateways",
      depthMm: 70,
      weightKg: 0.157,
      wattage: 2.6,
      widthMm: 70,
      heightMm: 22,
      sourceUrl: "https://www.gl-inet.com/en-us/products/gl-mt2500",
    },
    {
      // Netgate: 110 x 84.6 x 31.75mm. Netgate gives only an idle draw (3.48W),
      // so wattage is its 12V 2A supply, which overstates it several times
      // over. Weight: two retail listings agree on 0.45kg.
      id: "netgate-1100",
      name: "Netgate 1100 pfSense+ Security Gateway",
      manufacturerId: "netgate",
      category: "router",
      productLineId: "netgate-appliances",
      depthMm: 84.6,
      weightKg: 0.45,
      wattage: 24,
      widthMm: 110,
      heightMm: 31.75,
      sourceUrl: "https://docs.netgate.com/pfsense/en/latest/solutions/sg-1100/io-ports.html",
    },
    // ── Added 2026-12-23: Miscellaneous ──
    {
      // TP-Link: 100 x 98 x 25mm; 11.3W max on PoE with a USB drive attached.
      // An Omada controller, not a router, so it sits in Miscellaneous.
      id: "tp-link-oc200",
      name: "TP-Link Omada OC200 Hardware Controller",
      manufacturerId: "tp-link",
      category: "misc",
      productLineId: "tp-link-omada",
      depthMm: 98,
      weightKg: null,
      wattage: 11.3,
      widthMm: 100,
      heightMm: 25,
      sourceUrl: "https://static.tp-link.com/upload/product-overview/2025/202509/20250910/OC200 V2_Datasheet.pdf",
    },
  ];

  for (const device of realDevices) {
    assertFitsTheFace(device.id, device.widthMm);
    assertFitsATray(device.id, device.depthMm, device.heightMm);
    upsertDevice.run({ ...device, ...notABoard, uHeight: 1, source: "curated", status: "approved", isKitItem: 0 });
  }

  for (const board of BOARDS) {
    assertBoardFits(board);
    const { ports, ...rest } = board;
    upsertDevice.run({
      ...rest,
      portsFromMm: ports?.[0] ?? null,
      portsToMm: ports?.[1] ?? null,
      portsBottomMm: ports?.[2] ?? null,
      portsTopMm: ports?.[3] ?? null,
      productLineId: null,
      category: "sbc",
      uHeight: 1,
      heightMm: null, // a board's front face is its port window, which the faceplate gets from the board itself
      source: "curated",
      status: BOARDS_STATUS,
      isKitItem: 0,
    });
  }

  // Devices taken out of the catalog, and the Protectli maker and line
  // they leave empty. (Only those: other makers are seeded ahead of their
  // devices, and shelves name makers too.)
  const removeDevice = db.prepare(`DELETE FROM devices WHERE id = ?`);
  for (const id of REMOVED_DEVICE_IDS) removeDevice.run(id);
  db.prepare(`DELETE FROM product_lines WHERE id = 'protectli-vault' AND id NOT IN (SELECT product_line_id FROM devices WHERE product_line_id IS NOT NULL)`).run();
  db.prepare(`DELETE FROM manufacturers WHERE id = 'protectli' AND id NOT IN (SELECT manufacturer_id FROM devices WHERE manufacturer_id IS NOT NULL)`).run();

  // An earlier version of this list seeded the plain unmanaged GS308; the
  // real switch is the GS308T (S350 series). Renaming the id in the list
  // above only stops new databases getting the wrong row — existing ones
  // keep it, so it's removed explicitly. A saved layout that placed it
  // reports it as not found, the same as any missing catalog item.
  db.prepare(`DELETE FROM devices WHERE id = 'netgear-gs308'`).run();

  // The universal 10-inch rack standard — one row, id fixed at 1 by the
  // table's own CHECK constraint. ±2mm tolerance matches the real
  // measured spread across multiple independent 10-inch rack shelf
  // designs (see the shelf rows below); a table rather than a hardcoded
  // constant leaves room for a second rack-width profile later without
  // a schema change, even though only 10-inch exists today. min_spacing_mm
  // is the gap between two devices on a shelf's face (4mm — each device
  // opening has 0.5mm of clearance, leaving a 3mm wall); the other gaps are
  // set further down, with the keystones they apply to.
  db.prepare(`
    INSERT OR IGNORE INTO rack_profiles (id, width_mm, tolerance_mm, u_height_mm, min_spacing_mm)
    VALUES (1, 254, 2, 44.45, 4)
  `).run();

  // Seven real, independently-measured 10-inch shelves — none of them a
  // leftfootLabs product (leftfootLabs doesn't have a real shelf yet).
  // Seeded specifically to prove the "works for any 10-inch rack" claim
  // with real non-leftfootLabs data from day one. max_weight_kg is NULL
  // for all seven — none had a real measured weight capacity available,
  // so it's left unmeasured rather than guessed. usable_width_mm is
  // NULL for six of them for the same real reason; the seventh (the
  // universal tray below) has a real measured value, the first one.
  // Exactly one row is flagged is_standard — every real shelf here
  // converges on ~254mm width anyway, so the Build page offers just
  // this one rather than making someone choose among named products
  // for a decision that doesn't change what actually gets generated.
  // Not a newly-invented abstract entry: this is a real shelf that
  // already happens to measure exactly 254mm x 1U.
  const insertShelf = db.prepare(`
    INSERT OR IGNORE INTO shelves
      (id, name, manufacturer, width_mm, u_height, max_depth_mm, max_weight_kg, usable_width_mm, is_standard, source, status)
    VALUES (@id, @name, @manufacturer, @widthMm, @uHeight, @maxDepthMm, @maxWeightKg, @usableWidthMm, @isStandard, @source, @status)
  `);

  const shelves = [
    {
      id: "community-10in-rack-shelf",
      name: "10 Inch Rack Shelf",
      manufacturer: null,
      widthMm: 252.982,
      uHeight: 1,
      maxDepthMm: 180.119,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      id: "community-10in-rack-shelf-tesy-hony",
      name: "10 Inch Rack Shelf (Tesy Hony)",
      manufacturer: null,
      widthMm: 252,
      uHeight: 1,
      maxDepthMm: 212.997,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      id: "community-10-inch-rack-shelf",
      name: "10-inch Rack Shelf",
      manufacturer: null,
      widthMm: 254,
      uHeight: 1,
      maxDepthMm: 211.5,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0, // real 254mm x 1U match, but no real usableWidthMm to generate a faceplate from — the universal tray below has the only real one, and now carries the standard flag instead
    },
    {
      id: "community-rack-tray-10inch-1u",
      name: "Rack+Tray+10inch+1U",
      manufacturer: null,
      widthMm: 254,
      uHeight: 1,
      maxDepthMm: 160,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      id: "dell-optiplex-micro-flush-front",
      name: "Dell OptiPlex Micro 10-inch Flush Front Bracket",
      manufacturer: "Community (Dell OptiPlex Micro form factor)",
      widthMm: 253.998,
      uHeight: 1, // 44.4mm measured, matches 1U (44.45mm) within normal print tolerance
      maxDepthMm: 176.498,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      id: "tp-link-tl-sg108e-bracket",
      name: "TP-Link TL-SG108E 10-inch Bracket",
      manufacturer: "Community (TP-Link TL-SG108E form factor)",
      widthMm: 254,
      uHeight: 1, // 44.44mm measured, matches 1U within normal print tolerance
      maxDepthMm: 102.53,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      // Real dimensions taken directly from the STL's own mesh geometry
      // (254 x 133 x 44.426mm), not read off a screenshot.
      // usableWidthMm: 200 — the face visible between its front flanges,
      // measured from the 3MF mesh. It was first seeded as 214, which
      // turned out to be its faceplate's bounding box (tabs and corner
      // feet included), not the usable face. Its 2.2mm faceplate slots
      // take the planner's 2mm tabs, so generated faceplates fit it too.
      id: "community-universal-tray-13cm",
      name: "Universal 10-inch Rack Tray (13cm, Sodola SL-SGT108J-D reference)",
      manufacturer: "Community (Sodola SL-SGT108J-D reference design)",
      widthMm: 254,
      uHeight: 1, // 44.426mm measured, matches 1U (44.45mm) within normal print tolerance
      maxDepthMm: 133,
      maxWeightKg: null,
      usableWidthMm: 200,
      isStandard: 0,
    },
    // Two drive mounts from a real home lab. Each is a front panel with
    // rack ears and drive cages behind it — nothing is placed ON them, so
    // they're shelves with a fixed purpose, the same way the OptiPlex and
    // TL-SG108E brackets above are. Measured from the community 3MF files'
    // own mesh vertices. The slicer's size readout for both showed equal
    // width and depth (206.929 and 207.888) — a part rotated 45° on the
    // plate, the same artifact noted for the GMKtec mount — so the real
    // dimensions come from the mesh in its own orientation instead.
    {
      // 254 x 44.5 x 94.75mm (the 4mm-front-plate variant in use).
      id: "community-6x-ssd-mount",
      name: "10-inch Mount for 6x 2.5-inch SSD",
      manufacturer: null,
      widthMm: 254,
      uHeight: 1,
      maxDepthMm: 94.75,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
    {
      // 255 x 44.17 x 135.72mm (the HexB front-panel variant in use; the
      // other four panel variants are within 0.2mm). 255mm is 1mm over the
      // 254mm nominal — inside the rack profile's ±2mm tolerance.
      id: "community-3-5-hdd-mount",
      name: "10-inch Mount for 3.5-inch HDDs (Hex front)",
      manufacturer: null,
      widthMm: 255,
      uHeight: 1,
      maxDepthMm: 135.72,
      maxWeightKg: null,
      usableWidthMm: null,
      isStandard: 0,
    },
  ];

  // leftfootLabs' own tray, generated by frontend/scripts/trayGeometry.ts
  // and offered as a download, in four depths: 200mm so a Lenovo M920q
  // (182.9mm) fits, and 125/150/175 for shorter gear. A honeycomb floor,
  // and slots at the front that the planner's generated faceplates drop
  // into — the front is the same on all four. maxDepthMm is the floor
  // behind the faceplate slots (depth - 7.95mm of slot and retaining lip,
  // rounded down). usableWidthMm is the 208mm face between its front
  // flanges — the same FACE_WIDTH as frontend/src/lib/trayFit.ts, whose
  // TRAY_DEPTHS these depths match; keep them in step.
  for (const depth of LEFTFOOTLABS_TRAY_DEPTHS) {
    shelves.push({
      id: leftfootlabsTrayId(depth),
      name: `leftfootLabs 10-inch Tray (1U, ${depth}mm, honeycomb)`,
      manufacturer: "leftfootLabs",
      widthMm: 254,
      uHeight: 1, // 44.2mm, a hair under 1U so neighbouring trays don't bind
      maxDepthMm: Math.floor(depth - 7.95),
      maxWeightKg: null,
      usableWidthMm: 208,
      isStandard: 1, // offered on the Build page by default: these are the trays the faceplates are designed for, and the ones people can download
    });
  }

  // leftfootLabs' panel, made in the browser like a faceplate: a patch
  // panel with keystones on it, a blank cover without. It holds nothing
  // behind its face, so its max depth is 0. The face is the tray's.
  shelves.push({
    id: LEFTFOOTLABS_PANEL_ID,
    name: "leftfootLabs 10-inch Panel (1U, no depth)",
    manufacturer: "leftfootLabs",
    widthMm: 254,
    uHeight: 1,
    maxDepthMm: 0,
    maxWeightKg: null,
    usableWidthMm: 208,
    isStandard: 1,
  });

  for (const shelf of shelves) {
    insertShelf.run({ ...shelf, source: "curated", status: "approved" });
  }

  // INSERT OR IGNORE above is a no-op against a row that already exists
  // from before is_standard was added, or from before this specific
  // swap — same real gap the rack_profiles min_spacing_mm backfill had
  // to close once already. A real UPDATE here, not relying on the
  // insert, so an existing local database's already-seeded rows
  // actually reflect the current real choice, not just a fresh one.
  // Real swap: community-10-inch-rack-shelf matched the rack-width
  // standard exactly but has no real usableWidthMm to generate a
  // faceplate from — community-universal-tray-13cm is the only shelf
  // with one (214mm, real measured), so it carries the flag instead.
  //
  // Then (2026-12-12) the flag moved again, to leftfootLabs' own tray —
  // the tray the faceplates are designed for — and the universal tray's
  // usable width was corrected from 214 to the measured 200.
  // (2026-12-14) The tray now comes in four depths, all flagged.
  db.prepare(`UPDATE shelves SET is_standard = 0`).run();
  for (const depth of LEFTFOOTLABS_TRAY_DEPTHS) {
    db.prepare(`UPDATE shelves SET is_standard = 1 WHERE id = ?`).run(leftfootlabsTrayId(depth));
  }
  db.prepare(`UPDATE shelves SET is_standard = 1 WHERE id = ?`).run(LEFTFOOTLABS_PANEL_ID);
  db.prepare(`UPDATE shelves SET usable_width_mm = 200 WHERE id = 'community-universal-tray-13cm'`).run();
  // ...and leftfootLabs' tray's face widened from 200 to 208mm (2026-12-12).
  db.prepare(`UPDATE shelves SET usable_width_mm = 208 WHERE id = 'leftfootlabs-tray-10in-1u-200mm'`).run();

  // The reference shelves helped design the leftfootLabs tray, and some
  // are hardware from a real home lab, but none of them takes a generated
  // faceplate. Retired rather than deleted: a saved or shared layout that
  // uses one still loads with its real dimensions; they're just no longer
  // offered when building.
  const retired = [
    "community-10in-rack-shelf",
    "community-10in-rack-shelf-tesy-hony",
    "community-10-inch-rack-shelf",
    "community-rack-tray-10inch-1u",
    "dell-optiplex-micro-flush-front",
    "tp-link-tl-sg108e-bracket",
    "community-universal-tray-13cm",
    "community-6x-ssd-mount",
    "community-3-5-hdd-mount",
  ];
  const retire = db.prepare(`UPDATE shelves SET is_retired = 1 WHERE id = ?`);
  for (const id of retired) retire.run(id);

  // Faceplate dimensions now follow the tray's slots: a 5mm plate,
  // 41.7mm tall (standing on the 2.5mm floor, flush with the 44.2mm tray
  // top), with 2mm tabs (frontend/src/lib/trayFit.ts holds the full
  // fit; these two values mirror it for the API). Set explicitly, because
  // the old 44.4 / 2.4 lived only in column defaults on existing databases.
  db.prepare(`UPDATE rack_profiles SET faceplate_height_mm = 41.7, faceplate_thickness_mm = 5 WHERE id = 1`).run();

  // Device edge margin, separate from the gaps between items (see
  // RackProfile in types/index.ts). Set explicitly, like the faceplate
  // values above, so an existing row doesn't rely on a column default.
  db.prepare(`UPDATE rack_profiles SET edge_margin_mm = 2.5 WHERE id = 1`).run();

  // Keystone footprints are the cage cavity each jack needs in the
  // printed faceplate — opening, latch room and rear lip — measured and
  // tuned over ten test prints with real CAT6A jacks. Along the jack's
  // latch axis that's 22.2mm; across
  // it, 15.0mm. The cage walls aren't part of the footprint: they come
  // from rack_profiles' gaps, which depend on what sits next to it.
  //
  // A single jack stands upright: 15.0 wide × 22.2 tall.
  db.prepare(`
    INSERT OR IGNORE INTO keystones (id, name, width_mm, height_mm, stack_count)
    VALUES ('keystone-standard', 'Keystone Jack', 15.0, 22.2, 1)
  `).run();

  // Two jacks turned sideways and stacked in one column, 4.7mm apart —
  // the way a real home-lab mount fits a pair beside an M920q:
  // 22.2 wide × (15.0 + 4.7 + 15.0) = 34.7 tall.
  db.prepare(`
    INSERT OR IGNORE INTO keystones (id, name, width_mm, height_mm, stack_count)
    VALUES ('keystone-stacked-pair', 'Keystone Jacks ×2, stacked', 22.2, 34.7, 2)
  `).run();

  // The cable clip snaps into the same openings as a jack: one upright, or
  // a stacked pair's two sideways ones. So each is a keystone the same size
  // as its jack, and the plate is cut the same way for both. The same ids
  // as frontend/src/lib/cableClip.ts.
  const insertClip = db.prepare(`
    INSERT OR IGNORE INTO keystones (id, name, width_mm, height_mm, stack_count) VALUES (?, ?, ?, ?, ?)
  `);
  insertClip.run("keystone-cable-clip", "Keystone Cable Clip, horizontal", 15.0, 22.2, 1);
  insertClip.run("keystone-cable-clip-pair", "Keystone Cable Clips ×2, vertical", 22.2, 34.7, 2);

  // The blank covers a single jack's opening. Its id is also in
  // frontend/src/lib/keystoneBlank.ts.
  insertClip.run("keystone-blank", "Keystone Blank", 15.0, 22.2, 1);

  // Cable windows aren't keystones, but they're placed and spaced the same
  // way, so they share the table. Each is a 37mm opening with 0.5mm added on
  // both sides, which with the 2mm keystone gap leaves 3mm between two of
  // them. Ids and sizes match frontend/src/lib/cableWindow.ts.
  insertClip.run("cable-window-empty", "Cable Pass-Through, open", 38.0, 34.7, 1);
  insertClip.run("cable-window-clip", "Cable Pass-Through, clip", 38.0, 34.7, 1);
  insertClip.run("cable-window-comb", "Cable Pass-Through, combs", 38.0, 34.7, 1);

  // A fan mount is placed and spaced like them too: a 40mm fan with 0.5mm
  // added on both sides. Sizes match frontend/src/lib/fan.ts.
  insertClip.run(FAN_ID, "40mm Fan", 41.0, 41.0, 1);

  // Existing databases have longer names, from before each part's purpose
  // moved to its own line (frontend/src/lib/cabling.ts).
  const rename = db.prepare(`UPDATE keystones SET name = ? WHERE id = ?`);
  rename.run("Keystone Jack", "keystone-standard");
  rename.run("Keystone Jacks ×2, stacked", "keystone-stacked-pair");
  rename.run("Keystone Cable Clip, horizontal", "keystone-cable-clip");
  rename.run("Keystone Cable Clips ×2, vertical", "keystone-cable-clip-pair");
  rename.run("Keystone Blank", "keystone-blank");
  rename.run("Cable Pass-Through, open", "cable-window-empty");
  rename.run("Cable Pass-Through, clip", "cable-window-clip");
  rename.run("Cable Pass-Through, combs", "cable-window-comb");

  // Existing databases seeded the bare jack sizes (14.5 × 16 and
  // 16 × 14.5), and the single 8mm gap / no keystone gaps — INSERT OR
  // IGNORE won't touch those rows, so set the real values explicitly.
  db.prepare(`UPDATE keystones SET width_mm = 15.0, height_mm = 22.2 WHERE id = 'keystone-standard'`).run();
  db.prepare(`UPDATE keystones SET width_mm = 22.2, height_mm = 34.7 WHERE id = 'keystone-stacked-pair'`).run();
  db.prepare(`
    UPDATE rack_profiles
    SET min_spacing_mm = 4, device_keystone_gap_mm = 3, keystone_gap_mm = 2, keystone_edge_margin_mm = 1.3
    WHERE id = 1
  `).run();
}

// Run directly: `node --loader ts-node/esm src/db/seed.ts` or via npm script
if (import.meta.url === `file://${process.argv[1]}`) {
  seed();
  console.log("Seed complete.");
}
