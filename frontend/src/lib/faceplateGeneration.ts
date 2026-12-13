import { primitives, booleans } from "@jscad/modeling";
import { serialize } from "@jscad/stl-serializer";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import type { Device, Keystone, PlacedShelf, Shelf } from "./api";
import { FACE_WIDTH, FACEPLATE_HEIGHT, FACEPLATE_THICKNESS, FIT_CLEARANCE, TAB_REACH, TAB_THICKNESS } from "./trayFit";

// The faceplate: a 5mm plate that drops into the slots at the front of the
// leftfootLabs tray (and of the community tray it was measured against —
// its 2.2mm slot takes the same 2mm tabs). Every fit number comes from
// trayFit.ts, the same file the tray's slots are cut from, so the two
// can't drift apart.
//
// Cutouts: every keystone, and every device with a measured front face
// (width and height). A device with either unmeasured gets no cutout —
// guessing one would ship a confident-looking part cut to invented numbers.
//
// Shape, front view:          Top view (one end):
//   ┌────────────────────┐      front ▬▬▬▬▬▬▬▬▬▬▬▬   5mm body
//  ┌┤  ▢    ▢       ▢   ├┐     back  ▬▬▬▬▬▬▬▬▬▬▬▬▬▬ 2mm tab → in the slot
//  └┤                    ├┘
//   └────────────────────┘
//
// Built print-ready, back face down (z = 0 is the back): the tabs lie on
// the bed, the front prints as the clean top surface, and the keystone
// pockets below are a short bridge rather than an overhang needing
// supports.

// Keystone jacks clip into thin panels — a 5mm plate is too thick for
// their latch. Around each keystone cutout the plate is thinned from the
// back to this, leaving the front face flush and unbroken.
export const KEYSTONE_PANEL_THICKNESS = 2;
// How far the thinned pocket extends past the cutout on every side,
// leaving room for the jack's body and latch behind the panel.
export const KEYSTONE_POCKET_MARGIN = 3;
// Gap between the openings of a stacked keystone column — measured from a
// real home-lab M920q mount that stacks two jacks sideways.
export const KEYSTONE_STACK_GAP = 3.2;

// A device's opening is its front face plus this all round — 1mm, as in
// the same real M920q mount (a 181mm opening for the 179mm PC).
export const DEVICE_CUTOUT_CLEARANCE = 1;
// Solid plate kept below and above every device opening, so the faceplate
// stays one closed frame instead of splitting into an open-bottomed U.
// The device stands on the tray floor like the plate does, so the bottom
// strip covers at most the device's lowest 2mm (an M920q's rubber feet).
export const DEVICE_CUTOUT_BOTTOM_STRIP = 2;
export const DEVICE_CUTOUT_TOP_STRIP = 2;

function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Geom3 {
  return primitives.cuboid({
    size: [x1 - x0, y1 - y0, z1 - z0],
    center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
  });
}

export function generateFaceplateGeometry(
  shelf: Shelf,
  placement: PlacedShelf,
  keystonesById: Map<string, Keystone>,
  devicesById: Map<string, Device> = new Map()
): Geom3 {
  if (shelf.usableWidthMm === null) {
    throw new Error(`${shelf.name} has no real measured usable width — can't generate a faceplate for it.`);
  }

  // X runs along the face with 0 at its left edge — the same
  // left-edge-at-zero convention placement and validation use for
  // xPositionMm, so a keystone at 20mm is cut 20mm from the edge.
  const face = shelf.usableWidthMm;
  const height = FACEPLATE_HEIGHT;
  const thickness = FACEPLATE_THICKNESS;
  // The body sits between the tray's front flanges with a little play;
  // the tabs reach past it into the slots.
  const play = FIT_CLEARANCE / 2;
  const tabReach = TAB_REACH - FACE_WIDTH / 2; // 4.5mm past each edge of the face

  let plate = booleans.union(
    box(play, face - play, 0, height, 0, thickness),
    box(-tabReach, play, 0, height, 0, TAB_THICKNESS),
    box(face - play, face + tabReach, 0, height, 0, TAB_THICKNESS)
  );

  // Cutters run 1mm past the faces they cut, so no two faces sit exactly
  // on the same plane — that's what produces broken booleans.
  const overcut = 1;
  const cutters: Geom3[] = [];
  for (const placedKeystone of placement.placedKeystones ?? []) {
    const keystone = keystonesById.get(placedKeystone.keystoneId);
    if (!keystone) continue; // already reported by validation; generation just skips what it can't resolve

    // One opening, or a column of them (a stacked pair), centred on the
    // plate's height. Each gets its own thinned pocket; pockets of a
    // stacked column overlap and simply merge.
    const x0 = placedKeystone.xPositionMm;
    const n = keystone.stackCount;
    const columnHeight = n * keystone.heightMm + (n - 1) * KEYSTONE_STACK_GAP;
    const m = KEYSTONE_POCKET_MARGIN;
    for (let k = 0; k < n; k++) {
      const y0 = (height - columnHeight) / 2 + k * (keystone.heightMm + KEYSTONE_STACK_GAP);
      cutters.push(box(x0, x0 + keystone.widthMm, y0, y0 + keystone.heightMm, -overcut, thickness + overcut));
      // A jack near the edge (the 2.5mm edge margin is less than the 3mm
      // pocket margin) would have its pocket run off the face and gouge
      // the tab that slides into the tray slot — so the pocket stops at
      // the body's edge and the tab stays whole.
      cutters.push(
        box(
          Math.max(x0 - m, play),
          Math.min(x0 + keystone.widthMm + m, face - play),
          y0 - m,
          y0 + keystone.heightMm + m,
          -overcut,
          thickness - KEYSTONE_PANEL_THICKNESS
        )
      );
    }
  }

  for (const placedDevice of placement.placedDevices) {
    const device = devicesById.get(placedDevice.deviceId);
    if (!device || device.widthMm === null || device.heightMm === null) continue; // unmeasured: no cutout rather than a guessed one
    const x0 = (placedDevice.xPositionMm ?? 0) - DEVICE_CUTOUT_CLEARANCE;
    const x1 = (placedDevice.xPositionMm ?? 0) + device.widthMm + DEVICE_CUTOUT_CLEARANCE;
    // The device stands on the tray floor, the same surface the plate
    // stands on, so its face runs from the plate's bottom edge up.
    const top = Math.min(device.heightMm + DEVICE_CUTOUT_CLEARANCE, height - DEVICE_CUTOUT_TOP_STRIP);
    cutters.push(box(x0, x1, DEVICE_CUTOUT_BOTTOM_STRIP, top, -overcut, thickness + overcut));
  }

  if (cutters.length > 0) plate = booleans.subtract(plate, booleans.union(...cutters));
  return plate;
}

// Real STL export — @jscad/stl-serializer returns an array of real
// ArrayBuffer chunks (a binary STL's header, triangle count, and
// triangle data arrive as separate chunks), concatenated here into one
// real buffer since a download needs a single real Blob, not three.
export function exportFaceplateSTL(geometry: Geom3): ArrayBuffer {
  const chunks = serialize({ binary: true }, geometry);
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(new Uint8Array(chunk), offset);
    offset += chunk.byteLength;
  }
  return combined.buffer;
}
