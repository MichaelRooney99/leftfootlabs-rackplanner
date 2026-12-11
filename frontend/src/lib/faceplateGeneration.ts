import { primitives, booleans } from "@jscad/modeling";
import { serialize } from "@jscad/stl-serializer";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import type { Keystone, PlacedShelf, RackProfile, Shelf } from "./api";

// Real geometry only — keystones for this first version, per direct
// instruction, since no real device has a measured width or cutout
// height yet (every real seeded device has widthMm: null). Devices get
// added here once real dimensions exist; guessing a cutout size now
// would mean shipping a real STL cut to invented numbers.
//
// The exported part is a solid faceplate insert sized to the shelf's
// real usable width — not the shelf itself, and not anything with a
// groove or interchangeable-mount mechanism, per the real product
// clarification this whole sequence resolved to. Faceplate height and
// thickness are real universal generation parameters (44.4mm / 2.4mm),
// not per-shelf measurements — a manufacturing choice for the printed
// part itself, not something a third-party shelf's own reference
// design should dictate. 2.4mm is a real print-verified PETG panel
// thickness from the leftfootLabs frame's own base panel, reused here
// as cosmetic-only — structural bracing was explicitly ruled out, so
// this thickness is not being asked to resist real load.
export function generateFaceplateGeometry(
  shelf: Shelf,
  rackProfile: RackProfile,
  placement: PlacedShelf,
  keystonesById: Map<string, Keystone>
): Geom3 {
  if (shelf.usableWidthMm === null) {
    throw new Error(`${shelf.name} has no real measured usable width — can't generate a faceplate for it.`);
  }

  const width = shelf.usableWidthMm;
  const height = rackProfile.faceplateHeightMm;
  const thickness = rackProfile.faceplateThicknessMm;

  // Plate spans X: [0, width], Y: [0, height], Z: [0, thickness] —
  // matching the same left-edge-at-zero convention placement and
  // validation already use for xPositionMm.
  let plate = primitives.cuboid({
    size: [width, height, thickness],
    center: [width / 2, height / 2, thickness / 2],
  });

  for (const placedKeystone of placement.placedKeystones ?? []) {
    const keystone = keystonesById.get(placedKeystone.keystoneId);
    if (!keystone) continue; // already reported by validation; generation just skips what it can't resolve

    // Cut slightly taller than the plate's own thickness (not just
    // exactly matching it) so the two coplanar faces at each end don't
    // produce a degenerate, potentially non-manifold boolean result —
    // a real, known real CSG edge case, not a hypothetical one.
    const cutoutOvercut = 1;
    const cutout = primitives.cuboid({
      size: [keystone.widthMm, keystone.heightMm, thickness + cutoutOvercut * 2],
      center: [
        placedKeystone.xPositionMm + keystone.widthMm / 2,
        height / 2,
        thickness / 2,
      ],
    });

    plate = booleans.subtract(plate, cutout);
  }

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
