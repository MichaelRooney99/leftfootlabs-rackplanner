import type { Device, PlacedShelf } from "./api";
import { boardLayoutById, carrierPlateDownloadPath } from "./boardLayouts";
import { trayDownloadPath, type TrayDepth } from "./trayFit";

// Everything a shelf needs besides its faceplate, in one list, so the
// extra parts don't get lost in the text around the download button:
// the tray to print, a carrier plate for each bare board, and the
// hardware that holds them together.
//
// The hardware:
// - Each carrier plate bolts to the tray with M3 screws into M3 heat-set
//   inserts pressed into the tray's footholds, two per plate (it's
//   screwed down at the first and last grid rows it covers). Inserts are
//   only needed where a plate bolts down.
// - Each board screws to its plate with M2.5 screws into M2.5 heat-set
//   inserts in the plate's standoffs, one per mounting hole.
// - A board on its own heatsink (the ODROID-N2+) needs no inserts: longer
//   M3 screws, in place of the board's own, go through the board and the
//   heatsink's threaded holes into the plate's posts (the layout names
//   the screw).
// Screw lengths: an M3 × 6mm screw passes the 3mm plate and takes 3mm of
// the 4mm insert; an M2.5 × 6mm screw passes a 1.2–1.6mm board and takes
// about 4mm of insert, inside the standoff's 4.8mm pilot hole.
// The M3s are button heads, on every plate: their heads sit in the
// plate's slots under the board, and a button head's 1.65mm leaves room
// where a socket head's 3mm wouldn't, under an ODROID-M1S's NVMe drive.
export const M3_INSERT = "M3 heat-set inserts (M3 × 5 × 4mm)";
export const M3_SCREW = "M3 × 6mm button-head screws";
export const M25_INSERT = "M2.5 heat-set inserts";
export const M25_SCREW = "M2.5 × 6mm screws";
export const PLATE_SCREWS = 2;

export interface PrintLine {
  label: string;
  count: number;
  href?: string; // a file to download
  note?: string;
}

export interface PrintList {
  print: PrintLine[]; // printed parts besides the faceplate
  hardware: PrintLine[];
}

export function printListFor(placement: PlacedShelf, devicesById: Map<string, Device>, trayDepth: TrayDepth | null): PrintList {
  const print: PrintLine[] = [];
  if (trayDepth !== null) {
    print.push({ label: `leftfootLabs tray, ${trayDepth}mm`, count: 1, href: trayDownloadPath(trayDepth), note: "print once; faceplates swap" });
  }

  // Plates by layout, with the boards on each, in the order they're placed.
  const plates = new Map<string, { count: number; holes: number; boards: string[] }>();
  for (const placed of placement.placedDevices) {
    const device = devicesById.get(placed.deviceId);
    const layout = device?.board ? boardLayoutById(device.board.layoutId) : undefined;
    if (!device || !layout) continue;
    const entry = plates.get(layout.id) ?? { count: 0, holes: 0, boards: [] };
    entry.count++;
    entry.holes += layout.holes.length;
    entry.boards.push(device.name);
    plates.set(layout.id, entry);
  }

  let plateCount = 0;
  let boardHoles = 0; // on standoffs: an M2.5 insert and screw each
  const heatsinkScrews = new Map<string, number>(); // on a heatsink: a longer M3 each, by label
  for (const [layoutId, entry] of plates) {
    const layout = boardLayoutById(layoutId)!;
    print.push({
      label: `Carrier plate, ${layout.name}`,
      count: entry.count,
      href: carrierPlateDownloadPath(layout),
      note: entry.boards.join(", "),
    });
    plateCount += entry.count;
    if (layout.mount.kind === "standoffs") boardHoles += entry.holes;
    else heatsinkScrews.set(layout.mount.screw, (heatsinkScrews.get(layout.mount.screw) ?? 0) + entry.holes);
  }

  const hardware: PrintLine[] = [];
  if (plateCount > 0) {
    hardware.push({ label: M3_INSERT, count: plateCount * PLATE_SCREWS, note: "in the tray's footholds under each plate" });
    hardware.push({ label: M3_SCREW, count: plateCount * PLATE_SCREWS, note: "plate to tray" });
    if (boardHoles > 0) {
      hardware.push({ label: M25_INSERT, count: boardHoles, note: "in the plates' standoffs" });
      hardware.push({ label: M25_SCREW, count: boardHoles, note: "board to plate" });
    }
    for (const [label, count] of heatsinkScrews) {
      hardware.push({ label, count, note: "in place of the board's own screws: through board and heatsink into the plate's posts" });
    }
  }
  return { print, hardware };
}
