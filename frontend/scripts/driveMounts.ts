// Mounting plates for bare drives (src/lib/drives.ts says how they're used).
//
// Coordinates are the tray's: x from its middle, y back from its front, and
// z up from the top of the grid's bosses, where the plate rests. Both print
// flat as drawn, tabs up, with no supports.
//
// A screw goes through each tab into the drive's side. Its hole is open at
// the top (Mike's design): there's no arch to print over air, and a drive
// with its screws already started drops in from above. A shallow round
// recess takes the tightened head, so the screw can't ride back up.
import type { CrossSection as CrossSectionT, Manifold as ManifoldT } from "manifold-3d";
import {
  DRIVE_FOOTPRINT,
  DRIVE_FRONT_Y,
  DRIVE_PLATE_FRONT_THICKNESS,
  DRIVE_SLOT_HALF_TRAVEL,
  STACK_PITCH,
} from "../src/lib/drives";
import { GRID_FIRST_ROW_Y, GRID_PITCH_Y } from "../src/lib/trayFit";
import { loadManifold } from "./trayGeometry";

const SEGMENTS = 48;
const HEX_RADIUS = 3.5; // the tray's own honeycomb
const HEX_WALL = 2.5;
const MIN_CELL_AREA = 4;
const SLOT_RADIUS = 1.7; // M3 clearance
const CORNER = 3;
export const PLATE_START_Y = GRID_FIRST_ROW_Y - 4.7;

type Point = [number, number];

async function shapes() {
  const { Manifold, CrossSection } = await loadManifold();
  const box = (x: Point, y: Point, z: Point) => Manifold.cube([x[1] - x[0], y[1] - y[0], z[1] - z[0]]).translate([x[0], y[0], z[0]]);
  const cylinder = (height: number, r: number, [x, y, z]: [number, number, number], rTop = r) => Manifold.cylinder(height, r, rTop, SEGMENTS).translate([x, y, z]);
  const alongX = (r: number, y: number, z: number, [x0, x1]: Point) => Manifold.cylinder(x1 - x0, r, r, SEGMENTS).rotate([0, 90, 0]).translate([x0, y, z]);
  // A shape drawn from the side, y across and z up, as a wall from x0 to x1.
  const wall = (points: Point[], [x0, x1]: Point) => Manifold.extrude(new CrossSection([points]), x1 - x0).rotate([90, 0, 90]).translate([x0, 0, 0]);
  const bothSides = (part: ManifoldT) => Manifold.union([part, part.mirror([1, 0, 0])]);
  const rounded = (halfWidth: number, [y0, y1]: Point) =>
    CrossSection.hull(
      [-1, 1].flatMap((side) => [y0 + CORNER, y1 - CORNER].map((y) => CrossSection.circle(CORNER, SEGMENTS).translate([side * (halfWidth - CORNER), y])))
    );
  const honeycomb = (inside: CrossSectionT, middleY: number) => {
    const across = HEX_RADIUS * Math.sqrt(3) + HEX_WALL;
    const cells: CrossSectionT[] = [];
    for (let row = -24; row <= 24; row++) {
      for (let column = -14; column <= 14; column++) {
        cells.push(CrossSection.circle(HEX_RADIUS, 6).rotate(30).translate([(column + (row % 2 ? 0.5 : 0)) * across, middleY + (row * across * Math.sqrt(3)) / 2]));
      }
    }
    return CrossSection.union(CrossSection.union(cells).intersect(inside).decompose().filter((cell) => cell.area() >= MIN_CELL_AREA));
  };
  const screwSlot = (y: number, z: number, width: number, x: Point, head: { radius: number; recess: number }) =>
    Manifold.union([
      alongX(width / 2, y, z, [x[0] - 1, x[1] + 1]),
      box([x[0] - 1, x[1] + 1], [y - width / 2, y + width / 2], [z, z + 40]),
      alongX(head.radius, y, z, [x[1] - head.recess, x[1] + 1]),
    ]);
  const acrossSlot = (travel: number, y: number, z: number, height: number, r: number, rTop = r) =>
    Manifold.hull([cylinder(height, r, [-travel, y, z], rTop), cylinder(height, r, [travel, y, z], rTop)]);
  return { Manifold, CrossSection, box, wall, bothSides, rounded, honeycomb, screwSlot, acrossSlot };
}

// ── 2.5-inch: one plate per drive ────────────────────────────────────

export const SSD = {
  holesY: [DRIVE_FRONT_Y + 9.75, DRIVE_FRONT_Y + 86.35], // 90.6 and 14mm from the connector end
  tabX: [35.125, 39.125] as Point, // 0.2mm beside the drive; 4mm thick, so an M3 × 6mm screw goes 2.6mm into it (WD allows 3)
  floor: 1.6,
  holeZ: 1.6 + 3,
  head: { radius: 3.1, recess: 0.8 },
  tip: 0.7, // how far a tab rises into the next plate
  pocket: 1.0, // and the pocket it rises into
};

export async function generateSsdPlate(): Promise<ManifoldT> {
  const { Manifold, CrossSection, box, wall, bothSides, rounded, honeycomb, screwSlot, acrossSlot } = await shapes();
  const { holesY, tabX, floor, holeZ, head, tip, pocket } = SSD;
  const [inside, outside] = tabX;
  const end = holesY[1] + 9;
  const lip = 23.4; // the front, up to just before the drive
  const front = DRIVE_PLATE_FRONT_THICKNESS;

  const outline = rounded(outside, [PLATE_START_Y, end]);
  const cells = honeycomb(CrossSection.square([2 * (inside - 3), end - 3 - (lip + 3)]).translate([-(inside - 3), lip + 3]), (lip + end) / 2);
  const sheet = Manifold.extrude(outline.subtract(cells), floor);
  // The front lip and a rib down each side, under the tabs: a frame round
  // the thin sheet, as high as the lip and clear of the drive.
  const frame = CrossSection.union([
    CrossSection.square([2 * outside, lip - PLATE_START_Y]).translate([-outside, PLATE_START_Y]),
    CrossSection.square([outside - inside, end - lip + 1]).translate([inside, lip - 1]),
    CrossSection.square([outside - inside, end - lip + 1]).translate([-outside, lip - 1]),
  ]);
  const raised = Manifold.extrude(outline.intersect(frame), front);

  const top = STACK_PITCH + tip;
  const tabs = holesY.map((y) => wall([[y - 5.5, 0], [y + 5.5, 0], [y + 5.5, STACK_PITCH - 1], [y + 3.7, top], [y - 3.7, top], [y - 5.5, STACK_PITCH - 1]], tabX));
  // Cut through the ribs as well as the tabs: a screw head reaches below
  // the top of the rib.
  const screwSlots = holesY.map((y) => screwSlot(y, holeZ, 2 * SLOT_RADIUS, tabX, head));
  const sides = Manifold.union([raised, bothSides(Manifold.union(tabs))]).subtract(bothSides(Manifold.union(screwSlots)));
  // Under each tab, a pocket for the tip of the one below. The rib left down
  // its middle stands in that tab's slot and holds the pocket's roof up.
  const pockets = holesY.map((y) =>
    wall([[y - 4.8, -0.01], [y + 4.8, -0.01], [y + 4.1, pocket], [y - 4.1, pocket]], [inside - 0.3, outside + 1]).subtract(
      box([inside - 1, outside + 2], [y - 1.35, y + 1.35], [-1, 2])
    )
  );
  // Plain sides, without the channel the other plates have for inserts that
  // stand proud: a standoff's hex is 4.6mm, and has only what's either side
  // of the slot to press on.
  const slot = acrossSlot(DRIVE_SLOT_HALF_TRAVEL["2.5"], GRID_FIRST_ROW_Y, -1, 9, SLOT_RADIUS);
  return Manifold.union([sheet, sides]).subtract(Manifold.union([slot, bothSides(Manifold.union(pockets))]));
}

// ── 3.5-inch ─────────────────────────────────────────────────────────

const HDD_END = DRIVE_FRONT_Y + DRIVE_FOOTPRINT["3.5"].driveDepthMm;
export const HDD = {
  holesY: [HDD_END - 130.1, HDD_END - 28.5],
  postX: [51.05, 54.65] as Point, // 0.25mm beside the drive; a 6-32 × 1/4in screw goes 3.3mm into it (Seagate allows 3.55)
  seat: 6, // the drive's underside, on a step inside each post
  holeZ: 6 + 6.35,
  head: { radius: 3.8, recess: 0.8 },
  slot: 3.9, // 6-32 clearance
};

export async function generateHddPlate(): Promise<ManifoldT> {
  const { Manifold, CrossSection, box, wall, bothSides, rounded, honeycomb, screwSlot, acrossSlot } = await shapes();
  const { holesY, postX, seat, holeZ, head, slot } = HDD;
  const thickness = DRIVE_PLATE_FRONT_THICKNESS;
  const [inside, outside] = postX;
  const end = holesY[1] + 10;
  const travel = DRIVE_SLOT_HALF_TRAVEL["3.5"];

  // A slot over every grid row it covers, each with the insert channel the
  // boards' plates have. Only the front row is screwed down.
  const rows: number[] = [];
  for (let y = GRID_FIRST_ROW_Y; y + 2.7 <= end; y += GRID_PITCH_Y) rows.push(y);
  const slots = rows.flatMap((y) => [acrossSlot(travel, y, -1, thickness + 2, SLOT_RADIUS), acrossSlot(travel, y, -1, 2.3, 4, SLOT_RADIUS)]);
  const keepOff = rows.map((y) => CrossSection.hull([-travel, travel].map((x) => CrossSection.circle(4.2, SEGMENTS).translate([x, y]))));
  const cells = honeycomb(
    CrossSection.square([2 * outside - 6, end - PLATE_START_Y - 6]).translate([-outside + 3, PLATE_START_Y + 3]).subtract(CrossSection.union(keepOff)),
    (PLATE_START_Y + end) / 2
  );
  const plate = Manifold.extrude(rounded(outside, [PLATE_START_Y, end]).subtract(cells), thickness).subtract(Manifold.union(slots));

  const posts = holesY.map((y) =>
    Manifold.union([
      wall(
        [[y - 10, 0], [y + 10, 0], [y + 8, thickness + 6], [y + 8, holeZ + 2.2], [y + 4.2, holeZ + 6], [y - 4.2, holeZ + 6], [y - 8, holeZ + 2.2], [y - 8, thickness + 6]],
        postX
      ),
      box([inside - 5, inside + 1], [y - 8, y + 8], [0, seat]),
    ]).subtract(screwSlot(y, holeZ, slot, postX, head))
  );
  return Manifold.union([plate, bothSides(Manifold.union(posts))]);
}
