import type { Device, Keystone, PlacedShelf } from "./api";
import { boardLayoutById, carrierPlateDownloadPath } from "./boardLayouts";
import { driveMountOf, drivePlateDownloadPath, type DriveMount } from "./drives";
import { CABLE_CLIP_DOWNLOAD_PATH, cableClipCount } from "./cableClip";
import { KEYSTONE_BLANK_DOWNLOAD_PATH, keystoneBlankCount } from "./keystoneBlank";
import { trayDownloadPath, type TrayDepth } from "./trayFit";

// Everything a shelf needs besides its faceplate, in one list, so the
// extra parts don't get lost in the text around the download button:
// the tray to print, and a carrier plate for each bare board with the
// hardware that holds that plate and its board, listed under it.
//
// The hardware:
// - Each carrier plate bolts to the tray with M3 screws into M3 heat-set
//   inserts pressed into the tray's footholds, two per plate (it's
//   screwed down at the first and last grid rows it covers). Inserts are
//   only needed where a plate bolts down.
// - Each board screws to its plate with M2.5 screws into M2.5 heat-set
//   inserts in the plate's standoffs, one per mounting hole. Where the
//   parts under a board leave no room for an insert (the LattePanda 3
//   Delta), the standoffs have plain pilots and the layout names a screw
//   that cuts its own thread.
// - A board on its own heatsink (the ODROID-N2+) needs no inserts: longer
//   M3 screws, in place of the board's own, go through the board and the
//   heatsink's threaded holes and cut their own thread in the plate's
//   posts' plain pilot holes (the layout names the screw).
// Screw lengths: an M3 × 6mm screw passes the 3mm plate and takes 3mm of
// the 4mm insert; an M2.5 × 6mm screw passes a 1.2–1.6mm board and takes
// 4.4–4.8mm, inside the standoff's 4.8mm pilot hole (tested: a 1.3mm board
// doesn't bottom out). A board thinner than 1.2mm would leave more than
// 4.8mm and bottom the screw out before it clamps, so those boards get
// M2.5 × 5mm screws (tested with the M2.5 × 3.5 × 4mm inserts).
// The M3s are button heads, on every plate: their heads sit in the
// plate's slots under the board, and a button head's 1.65mm leaves room
// where a socket head's 3mm wouldn't, under an ODROID-M1S's NVMe drive.
export const M3_INSERT = "M3 heat-set inserts (M3 × 5 × 4mm)";
export const M3_SCREW = "M3 × 6mm button-head screws";
export const M25_INSERT = "M2.5 heat-set inserts (M2.5 × 3.5 × 4mm)";
export const M25_SCREW = "M2.5 × 6mm screws";
export const M25_SHORT_SCREW = "M2.5 × 5mm screws";
export const SHORT_SCREW_BELOW_PCB_MM = 1.2;
export const PLATE_SCREWS = 2;
// Drives. In a stack, a standoff takes the place of each tray screw on every
// plate but the top one: its thread goes down through the plate, the same 3mm
// into what's below as the screw's.
export const STANDOFF = "M3 × 6+6mm male-female hex standoffs";
export const HDD_SCREW = "6-32 × 1/4in pan-head screws";
export const DRIVE_SIDE_SCREWS = 4;

export interface PrintLine {
  label: string;
  count: number;
  href?: string; // a file to download
  note?: string;
  color?: "keystone" | "sbc" | "component" | "fastener"; // the category color this part has in the preview
  hardware?: PrintLine[]; // a carrier plate's own inserts and screws
}

export interface PrintList {
  print: PrintLine[]; // printed parts besides the faceplate; each carrier plate carries its hardware
}

// The inserts and screws for one plate and the board on it.
export function plateHardware(layoutId: string): PrintLine[] {
  const layout = boardLayoutById(layoutId);
  if (!layout) return [];
  const holes = layout.holes.length;
  const hardware: PrintLine[] = [
    { label: M3_INSERT, count: PLATE_SCREWS, note: "in the tray's footholds under this plate; the preview shows which ones", color: "fastener" },
    { label: M3_SCREW, count: PLATE_SCREWS, note: "plate to tray", color: "fastener" },
  ];
  if (layout.mount.kind === "standoffs" && layout.mount.selfTapping) {
    const { pilotDiameterMm, screw } = layout.mount.selfTapping;
    hardware.push({ label: screw, count: holes, note: `board to plate, self-tapping into the standoffs' Ø${pilotDiameterMm} pilot holes, no inserts` });
  } else if (layout.mount.kind === "standoffs") {
    hardware.push({ label: M25_INSERT, count: holes, note: "in the plate's standoffs" });
    const short = layout.pcbThicknessMm < SHORT_SCREW_BELOW_PCB_MM;
    hardware.push({ label: short ? M25_SHORT_SCREW : M25_SCREW, count: holes, note: short ? `board to plate; 5mm, as the ${layout.pcbThicknessMm}mm board would let a 6mm screw bottom out` : "board to plate" });
  } else {
    hardware.push({
      label: layout.mount.screw,
      count: holes,
      note: `self-tapping into the posts' Ø${layout.mount.pilotDiameterMm} pilot holes, no inserts; in place of the board's own screws, through board and heatsink`,
    });
  }
  return hardware;
}

// The inserts, screws and standoffs for one drive, or one stack of them.
export function driveHardware({ size, count }: DriveMount): PrintLine[] {
  const side = DRIVE_SIDE_SCREWS * count;
  const inserts: PrintLine = { label: M3_INSERT, count: PLATE_SCREWS, note: `in the tray's front row of footholds${size === "2.5" ? ", flush or just below the surface" : ""}`, color: "fastener" };
  if (size === "3.5") {
    return [
      inserts,
      { label: M3_SCREW, count: PLATE_SCREWS, note: "plate to tray", color: "fastener" },
      { label: HDD_SCREW, count: side, note: "in the drive's sides", color: "fastener" },
    ];
  }
  const hardware: PrintLine[] = [
    inserts,
    {
      label: M3_SCREW,
      count: side + PLATE_SCREWS,
      note: count === 1 ? `${side} in the drive's sides, ${PLATE_SCREWS} for plate to tray` : `${DRIVE_SIDE_SCREWS} in each drive's sides, ${PLATE_SCREWS} through the top plate`,
      color: "fastener",
    },
  ];
  if (count > 1) hardware.push({ label: STANDOFF, count: PLATE_SCREWS * (count - 1), note: "between plates, finger-tight; the plates are sized for a 5.9mm body", color: "fastener" });
  return hardware;
}

export function printListFor(placement: PlacedShelf, devicesById: Map<string, Device>, trayDepth: TrayDepth | null, keystonesById: Map<string, Keystone> = new Map()): PrintList {
  const print: PrintLine[] = [];
  if (trayDepth !== null) {
    print.push({ label: `leftfootLabs tray, ${trayDepth}mm`, count: 1, href: trayDownloadPath(trayDepth), note: "print once; faceplates swap" });
  }

  const clips = cableClipCount(placement, keystonesById);
  if (clips > 0) {
    print.push({
      label: "Keystone cable clip",
      count: clips,
      href: CABLE_CLIP_DOWNLOAD_PATH,
      note: "snaps into its opening from behind to hold a bundle of cables; print it lying flat, no supports",
      color: "keystone",
    });
  }

  const blanks = keystoneBlankCount(placement);
  if (blanks > 0) {
    print.push({
      label: "Keystone blank",
      count: blanks,
      href: KEYSTONE_BLANK_DOWNLOAD_PATH,
      note: "snaps in from behind to cover an opening; print it lying flat, no supports",
      color: "keystone",
    });
  }

  // A carrier plate for each board, in the order they're placed, each with
  // its own hardware, so each board's mounting can be settled on its own
  // (a faceplate can hold boards that mount in different ways).
  for (const placed of placement.placedDevices) {
    const device = devicesById.get(placed.deviceId);
    const layout = device?.board ? boardLayoutById(device.board.layoutId) : undefined;
    if (!device || !layout) continue;
    print.push({
      label: `Carrier plate, ${layout.name}`,
      count: 1,
      href: carrierPlateDownloadPath(layout),
      note: device.name,
      color: "sbc",
      hardware: plateHardware(layout.id),
    });
  }

  for (const { deviceId } of placement.placedDevices) {
    const mount = driveMountOf(deviceId);
    const device = devicesById.get(deviceId);
    if (!mount || !device) continue;
    print.push({
      label: `Drive plate, ${mount.size}-inch`,
      count: mount.count,
      href: drivePlateDownloadPath(mount.size),
      note: device.name,
      color: "component",
      hardware: driveHardware(mount),
    });
  }
  return { print };
}
