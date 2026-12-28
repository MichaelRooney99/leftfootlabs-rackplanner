import { primitives, booleans, geometries, hulls } from "@jscad/modeling";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import type { Keystone, PlacedShelf } from "./api";
import { isCableWindow } from "./cableWindow";
import { isFan } from "./fan";
import { FRONT_CHAMFER, KEYSTONE_CAGE_WALL, keystoneParts, makeBox, withWindows } from "./faceplateGeneration";
import { FACE_WIDTH, FACEPLATE_THICKNESS, TRAY_HEIGHT, TRAY_WIDTH } from "./trayFit";

// The panel: a flat 1U part that bolts straight to the rack's posts, with
// no tray behind it. Blank, it's a cover; with keystones, a patch panel.
// The posts are the same front and back, so it fits either end.
//
// Its front lines up with a tray's: the ears are as thick as the tray's
// and carry the same holes, and items sit along the same 208mm face.
//
// Printed FRONT FACE DOWN, in the same print orientation as the faceplate
// (see faceplateGeneration.ts), so nothing needs supports.
//
// Top view, one end (front at the bottom):
//   rail ▒▒▒▒   ┌─────── keystone cages, 10mm deep
//        ▒▒▒▒ ╱▔▔▔▔▔▔▔▔ 5mm body, between the rails
//   ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬ 3mm ear, against the rail's front

export const PANEL_EAR_THICKNESS = 3;
// The 5mm body stops here from the panel's centre, then slopes down to the
// ear over 2mm. The rails' inner edges are at ±111.1, so 1.1mm is left on
// each side for a rack that's a little narrow.
export const PANEL_BODY_REACH = FACE_WIDTH / 2 + 4; // ±108
export const PANEL_HOLE_HEIGHTS = [6.35, 22.225, 38.1]; // EIA 1U centres, as on the tray
export const PANEL_HOLE_X = TRAY_WIDTH / 2 - 15.875 / 2; // ±119.06: the middle of a 15.875mm rail
export const PANEL_HOLE_DIAMETER = 6.6; // M6
export const PANEL_HOLE_LENGTH = 9;
// The tray's holes have a 45° pointed top, 1mm above the round, so they print
// standing up. A panel prints lying down and doesn't need it, but it's kept
// so the two look the same side by side in a rack.
export const PANEL_HOLE_ROOF = 1;

export function generatePanelGeometry(placement: PlacedShelf, keystonesById: Map<string, Keystone>): Geom3 {
  const height = TRAY_HEIGHT;
  const face = FACE_WIDTH;
  const thickness = FACEPLATE_THICKNESS;
  const box = makeBox(height);
  const ear = (TRAY_WIDTH - face) / 2; // how far the ears reach past the face
  const body = PANEL_BODY_REACH - face / 2;
  const slope = thickness - PANEL_EAR_THICKNESS;

  // Cages only as tall as a jack needs, not the panel's full height: they
  // join into one rib along the back, which is what keeps it from flexing.
  const tallest = Math.max(0, ...(placement.placedKeystones ?? []).map((k) => cagedHeight(keystonesById.get(k.keystoneId))));
  const cageHalf = Math.min(height / 2, tallest / 2 + KEYSTONE_CAGE_WALL);
  const keystones = keystoneParts(placement, keystonesById, {
    height,
    face,
    minX: -body,
    maxX: face + body,
    cage: [height / 2 - cageHalf, height / 2 + cageHalf],
  });

  const overcut = 1;
  const c = FRONT_CHAMFER;
  const e = 0.001;
  const chamfers: Geom3[] = [
    // The front face's top and bottom edges, trimmed as on the faceplate,
    // so the first layer's flare doesn't touch the next U.
    hulls.hull(box(-ear - overcut, face + ear + overcut, -e, c, -e, 0), box(-ear - overcut, face + ear + overcut, -e, 0, -e, c)),
    hulls.hull(
      box(-ear - overcut, face + ear + overcut, height - c, height + e, -e, 0),
      box(-ear - overcut, face + ear + overcut, height, height + e, -e, c)
    ),
  ];
  const cutters = [...chamfers, ...keystones.cutters];

  // The body, 45° down to the ears at each end, with everything cut in it.
  const split = body + slope;
  const middle = booleans.subtract(
    booleans.union(
      box(-split, face + split, 0, height, 0, PANEL_EAR_THICKNESS),
      hulls.hull(
        box(-split, face + split, 0, height, PANEL_EAR_THICKNESS - 0.01, PANEL_EAR_THICKNESS),
        box(-body, face + body, 0, height, thickness - 0.001, thickness)
      ),
      ...keystones.solids
    ),
    booleans.union(...cutters)
  );

  // Each ear is cut on its own, then stitched on. An ordinary union slices
  // the round bolt holes along every plane in the jack openings, and its
  // rounding left unclosed slivers there.
  const reach = (PANEL_HOLE_LENGTH - PANEL_HOLE_DIAMETER) / 2;
  const ears = [-1, 1].map((side) => {
    const [x0, x1] = side < 0 ? [-ear, -split] : [face + split, face + ear];
    const holes = PANEL_HOLE_HEIGHTS.map((z) => {
      const end = (dx: number) =>
        primitives.cylinder({
          radius: PANEL_HOLE_DIAMETER / 2,
          height: thickness + 2 * overcut,
          segments: 32,
          center: [face / 2 + side * PANEL_HOLE_X + dx, height - z, thickness / 2],
        });
      const r = PANEL_HOLE_DIAMETER / 2;
      const top = r + PANEL_HOLE_ROOF;
      const topHalf = reach + r * Math.SQRT2 - top; // where a 45° tangent to the round reaches the flat top
      const middle = face / 2 + side * PANEL_HOLE_X;
      const roof = box(middle - topHalf, middle + topHalf, z + top - 0.01, z + top, -overcut, thickness + overcut);
      return hulls.hull(end(-reach), end(reach), roof);
    });
    return booleans.subtract(box(x0, x1, 0, height, 0, PANEL_EAR_THICKNESS), ...chamfers, ...holes);
  });
  return stitch([ears[0], withWindows(middle, keystones.windows), ears[1]], [-split, face + split]);
}

// Joins solids that meet end to end at the given x positions, where their
// cross-sections are identical: the two faces pressed together at each
// joint are dropped, which leaves one closed skin around the lot.
function stitch(parts: Geom3[], joints: number[]): Geom3 {
  const inJoint = (vertices: [number, number, number][]) => joints.some((x) => vertices.every((v) => Math.abs(v[0] - x) < 1e-4));
  const polygons = parts.flatMap((part) => geometries.geom3.toPolygons(part)).filter((p) => !inJoint(p.vertices as [number, number, number][]));
  return geometries.geom3.create(polygons);
}

// A cable window or a fan has no cage, so it doesn't count.
function cagedHeight(keystone: Keystone | undefined): number {
  return keystone && !isCableWindow(keystone.id) && !isFan(keystone.id) ? keystone.heightMm : 0;
}
