import type { Manifold as ManifoldT } from "manifold-3d";
import { GRID_BOSS_DIAMETER, loadManifold } from "./trayGeometry";
import {
  BOARD_LAYOUTS,
  LATTEPANDA_3_DELTA,
  LATTEPANDA_ALPHA,
  LATTEPANDA_IOTA,
  LATTEPANDA_SIGMA,
  ORANGE_PI_89,
  LIBRE_LA_FRITE,
  ODROID_M1S,
  ODROID_N2_PLUS,
  ORANGE_PI_5,
  ORANGE_PI_5_PLUS,
  ORANGE_PI_ZERO_3,
  RADXA_ROCK_5B,
  RASPBERRY_PI_B,
  boardAbovePlateMm,
  carrierPlateDownloadPath,
  holeSupportRadiusMm,
  standInDownloadPath,
  type BoardLayout,
} from "../src/lib/boardLayouts";
import { BOARD_FACEPLATE_GAP_MM, PLATE_THICKNESS } from "../src/lib/boardFootprint";
import { FACEPLATE_THICKNESS, GRID_FIRST_ROW_Y, GRID_PITCH_X, GRID_PITCH_Y, GRID_TOP_Z } from "../src/lib/trayFit";

// Carrier plates: how a bare board (a Raspberry Pi, a dev kit, a small
// motherboard) mounts on a tray. The plate bolts to the tray's grid of
// heat-set inserts (the footholds) with M3 screws, and the board screws
// to standoffs on the plate with M2.5 screws into M2.5 inserts (or, where
// there's no room for an insert, a screw that cuts its own thread).
//
// One plate per board layout, the same wherever the board sits — so,
// like the trays, plates are generated once and served as files rather
// than built for each rack someone plans:
// - Side to side, each M3 hole is a slot running nearly the plate's
//   width, more than a grid column, so whatever the board's position, a
//   foothold lands in it.
// - Front to back, the board's port edge sits just behind the
//   faceplate (its ports have to meet the opening), and the grid rows
//   start at the same place on every tray depth.
//
// Plate coordinates: x across the board (0 at its centre), y back from
// the port edge, z up from the plate's underside. Printed as modelled:
// flat on the bed, standoffs up.

// Every layout gets a plate. The layouts live with the planner
// (src/lib/boardLayouts.ts), so a plate and the board it's drawn for
// never disagree.
export const BOARDS = BOARD_LAYOUTS;
export { LATTEPANDA_3_DELTA, LATTEPANDA_ALPHA, LATTEPANDA_IOTA, LATTEPANDA_SIGMA, LIBRE_LA_FRITE, ODROID_M1S, ODROID_N2_PLUS, ORANGE_PI_5, ORANGE_PI_5_PLUS, ORANGE_PI_89, ORANGE_PI_ZERO_3, RADXA_ROCK_5B, RASPBERRY_PI_B };
// Download paths, the plate's thickness, each layout's standoffs and the
// faceplate gap live with the planner (src/lib/boardLayouts.ts,
// src/lib/boardFootprint.ts), which needs them too without this file's
// geometry library.
export { carrierPlateDownloadPath, standInDownloadPath };
export { PLATE_THICKNESS };
// For an M2.5 heat-set insert. Provisional: no M2.5 inserts are in hand
// yet — this is the M3 coupon's result scaled to a typical M2.5 insert
// (3.5mm OD), to be settled by a coupon of its own.
export const BOARD_PILOT_DIAMETER = 3.2;
export const BOARD_PILOT_DEPTH = 4.8;
// M3 clearance through the plate.
export const PLATE_SLOT_WIDTH = 3.4;
// The shortest a slot can be: two neighbouring footholds edge to edge,
// from the left side of one boss to the right side of the next (25.7 + 9
// = 34.7mm), so a foothold lands in it wherever the board sits. A slot
// exactly one column long fitted the bosses on paper but was too tight in
// print once inserts were pressed in.
export const PLATE_SLOT_LENGTH = GRID_PITCH_X + GRID_BOSS_DIAMETER;
// The slots actually run to PLATE_FRAME from the plate's sides (50mm on a
// Pi). Their 45° insert channels (below) close round the slot's ends, so
// the longer the slot, the less of the plate's underside can land on a
// proud insert, and nowhere does the channel's roof go flat: a flat roof
// past the end of a shorter slot printed as spaghetti.
export function plateSlotHalfTravel(board: BoardLayout): number {
  const travel = board.widthMm / 2 - PLATE_FRAME - PLATE_SLOT_WIDTH / 2; // slot end-circle centres
  if (2 * travel + PLATE_SLOT_WIDTH < PLATE_SLOT_LENGTH) throw new Error(`${board.id} is too narrow for a ${PLATE_SLOT_LENGTH}mm slot.`);
  return travel;
}
// A channel in the plate's underside along each slot, wider than an M3
// insert and narrower than the boss it's pressed into. Inserts pressed by
// hand stand a little proud of their bosses, by differing amounts, and a
// plate resting on them sat high and rocked (the stand-in fit test). With
// the channel the plate rests on the ring of boss plastic round each
// insert, and the screw still clamps the plate straight onto that ring.
// It's 6mm wide at the plate's underside, leaving a 1.5mm ring of a 9mm
// boss.
//
// Every grid row the plate covers has a slot and a channel, not just the
// two it's screwed at: a board can sit anywhere across the tray, so any
// boss in those rows, screwed or not, can end up under the plate.
//
// Its roof slopes at 45° from that 6mm up to the slot's edge, 1.3mm up.
// The plate prints channel-side down, and a flat roof left a ledge either
// side of the slot printed over air, which frayed. At 45° every layer
// rests mostly on the one below. Over a 5mm insert the channel clears
// 0.5mm at its outer edge, more towards the screw.
export const INSERT_CHANNEL_WIDTH = 6;
export const INSERT_CHANNEL_ROOF = (INSERT_CHANNEL_WIDTH - PLATE_SLOT_WIDTH) / 2; // 1.3: the 45° roof's height
// The board's port edge sits this far behind the faceplate's back face,
// so its ports reach forward into the faceplate opening.
export const BOARD_FACEPLATE_GAP = BOARD_FACEPLATE_GAP_MM;
export const BOARD_FRONT_Y = FACEPLATE_THICKNESS + BOARD_FACEPLATE_GAP; // 5.5, in tray coordinates
const SEGMENTS = 48;
const OVERCUT = 1;

// Windows through the plate, to save filament and let air rise past the
// tray's honeycomb under the board: the tray's own honeycomb (3.5mm
// cells, 2.5mm walls) wherever there's room. At least WINDOW_MARGIN of
// plate is kept round every standoff and slot, and PLATE_FRAME along the
// plate's edges.
export const PLATE_FRAME = 3; // plate kept solid round its edge: past the slots' ends, outside the honeycomb
export const WINDOW_MARGIN = 2.5;
const HEX_RADIUS = 3.5;
const HEX_WALL = 2.5;
// Cells clipped smaller than this (a whole one is ~31.8mm²) stay solid.
const MIN_CELL_AREA = 4;

// The grid rows under a board, in plate y: every row the plate covers
// with room for a slot (half its width and 1mm of plate past it).
export function plateSlotRows(board: BoardLayout): number[] {
  const rows: number[] = [];
  const edge = PLATE_SLOT_WIDTH / 2 + 1;
  for (let row = GRID_FIRST_ROW_Y; row - BOARD_FRONT_Y <= board.depthMm - edge; row += GRID_PITCH_Y) {
    if (row - BOARD_FRONT_Y >= edge) rows.push(row - BOARD_FRONT_Y);
  }
  return rows;
}

// Where each slot runs, row by row: [from, to] are its end-circle
// centres, across the plate from its centre. A slot runs nearly the
// plate's width, unless a standoff or a notch stands in a row: then it
// takes the longest stretch between them, keeping WINDOW_MARGIN of plate
// round each standoff. That stretch still
// has to be PLATE_SLOT_LENGTH long, to be sure of a foothold; a row with
// no stretch that long gets no slot.
// For a board on its own heatsink, the strips its rails stand on: [from,
// to] across the plate from its centre, each running the plate's depth.
export function railStripRects(board: BoardLayout): [number, number][] {
  if (board.mount.kind !== "heatsink") return [];
  const { widthMm, insetMm } = board.mount.railStrips;
  const half = board.widthMm / 2;
  return [
    [-half + insetMm, -half + insetMm + widthMm],
    [half - insetMm - widthMm, half - insetMm],
  ];
}

export interface PlateSlot {
  y: number;
  from: number;
  to: number;
}
export function plateSlots(board: BoardLayout): PlateSlot[] {
  const r = PLATE_SLOT_WIDTH / 2;
  const travel = plateSlotHalfTravel(board);
  const keepOff = holeSupportRadiusMm(board) + WINDOW_MARGIN + r;
  const slots: PlateSlot[] = [];
  for (const y of plateSlotRows(board)) {
    const blocked: [number, number][] = [];
    for (const [x, hy] of holeCentres(board)) {
      const dy = Math.abs(hy - y);
      if (dy < keepOff) {
        const dx = Math.sqrt(keepOff ** 2 - dy ** 2);
        blocked.push([x - dx, x + dx]);
      }
    }
    // and no slot under the strips (they'd print over it)
    for (const [x0, x1] of railStripRects(board)) blocked.push([x0 - r - WINDOW_MARGIN, x1 + r + WINDOW_MARGIN]);
    let best: [number, number] | null = null;
    let from = -travel;
    for (const [lo, hi] of [...blocked.sort((a, b) => a[0] - b[0]), [travel, Infinity] as [number, number]]) {
      const to = Math.min(lo, travel);
      if (to > from && (!best || to - from > best[1] - best[0])) best = [from, to];
      from = Math.max(from, hi);
    }
    if (best && best[1] - best[0] + PLATE_SLOT_WIDTH >= PLATE_SLOT_LENGTH - 1e-9) slots.push({ y, from: best[0], to: best[1] });
  }
  return slots;
}

// The plate is screwed down at the first and last rows with a slot, as
// far apart as the board allows, so it can't turn.
export function plateScrewRows(board: BoardLayout): [number, number] {
  const rows = plateSlots(board).map((slot) => slot.y);
  if (rows.length < 2) throw new Error(`${board.id}'s plate has fewer than two rows with a slot.`);
  return [rows[0], rows[rows.length - 1]];
}

// For a board centred at trayX, the grid column nearest its centre:
// inside a full-width slot, which reaches more than a column either way.
// (A slot shortened round a standoff is still PLATE_SLOT_LENGTH long, so
// some foothold lands in it, if not always this one.)
export function footholdUnder(trayX: number): number {
  return Math.round(trayX / GRID_PITCH_X) * GRID_PITCH_X;
}

// Height of the board's underside above the tray's underside: boss tops,
// plate, standoffs. 13.5mm on 5mm standoffs, 18.5 on 10mm.
export const boardBottomZ = (board: BoardLayout) => GRID_TOP_Z + PLATE_THICKNESS + boardAbovePlateMm(board);

const holeCentres = (board: BoardLayout): [number, number][] => board.holes.map(([x, y]) => [x - board.widthMm / 2, y]);

// The board's outline, rounded corners and all. The stand-in takes its
// notches too, being a copy of the board; the plate doesn't need them:
// what drops through a notch (the M1S's Ethernet jack, 1.7mm) is nowhere
// near the plate, a standoff's height below the board.
async function outline(board: BoardLayout, thickness: number, notched = false): Promise<ManifoldT> {
  const { CrossSection, Manifold } = await loadManifold();
  const r = board.cornerRadiusMm;
  const [hw, d] = [board.widthMm / 2, board.depthMm];
  const corners = [
    [-hw + r, r],
    [hw - r, r],
    [hw - r, d - r],
    [-hw + r, d - r],
  ].map(([x, y]) => CrossSection.circle(r, SEGMENTS).translate([x, y]));
  const body = Manifold.extrude(CrossSection.hull(corners), thickness);
  if (!notched || board.notches.length === 0) return body;
  return body.subtract(Manifold.union(board.notches.map((n) => notchCutter(board, n, thickness, Manifold))));
}

// A notch as a box through the outline, run on past any board edge it
// starts at, so the cut comes out clean.
type Notch = [number, number, number, number];
function notchRect(board: BoardLayout, [x0, y0, x1, y1]: Notch): [number, number, number, number] {
  const hw = board.widthMm / 2;
  const past = (v: number, edge: number, dir: number) => (Math.abs(v - edge) < 1e-9 ? edge + dir * OVERCUT : v);
  return [
    past(x0 - hw, -hw, -1),
    past(y0, 0, -1),
    past(x1 - hw, hw, 1),
    past(y1, board.depthMm, 1),
  ];
}
function notchCutter(board: BoardLayout, notch: Notch, thickness: number, Manifold: Awaited<ReturnType<typeof loadManifold>>["Manifold"]) {
  const [a, b, c, d] = notchRect(board, notch);
  return Manifold.cube([c - a, d - b, thickness + 2 * OVERCUT]).translate([a, b, -OVERCUT]);
}

// Everything the windows have to stay clear of, as circles and
// rectangles grown by WINDOW_MARGIN: standoffs and slots.
export async function keepOuts(board: BoardLayout) {
  const { CrossSection } = await loadManifold();
  const standoffs = holeCentres(board).map(([x, y]) => CrossSection.circle(holeSupportRadiusMm(board), SEGMENTS).translate([x, y]));
  const slots = plateSlots(board).map(({ y, from, to }) =>
    CrossSection.hull([
      CrossSection.circle(PLATE_SLOT_WIDTH / 2, SEGMENTS).translate([from, y]),
      CrossSection.circle(PLATE_SLOT_WIDTH / 2, SEGMENTS).translate([to, y]),
    ])
  );
  const strips = railStripRects(board).map(([x0, x1]) => CrossSection.square([x1 - x0, board.depthMm]).translate([x0, 0]));
  return CrossSection.union([...standoffs, ...slots, ...strips]).offset(WINDOW_MARGIN, "Round", 2, SEGMENTS);
}

// The honeycomb: cells on a lattice centred on the plate, clipped to the
// frame and kept WINDOW_MARGIN clear of the standoffs and slots. (The
// plate once had a footprint cut through it too; the tray carries it.)
export async function plateHoneycomb(board: BoardLayout) {
  const { CrossSection } = await loadManifold();
  const inner = CrossSection.square([board.widthMm - 2 * PLATE_FRAME, board.depthMm - 2 * PLATE_FRAME]).translate([
    -board.widthMm / 2 + PLATE_FRAME,
    PLATE_FRAME,
  ]);
  const allowed = inner.subtract(await keepOuts(board));
  const dx = HEX_RADIUS * Math.sqrt(3) + HEX_WALL;
  const dy = (dx * Math.sqrt(3)) / 2;
  const cells = [];
  for (let row = -10; row <= 10; row++) {
    const y = board.depthMm / 2 + row * dy;
    for (let col = -6; col <= 6; col++) {
      const x = col * dx + (row % 2 ? dx / 2 : 0);
      cells.push(CrossSection.circle(HEX_RADIUS, 6).rotate(30).translate([x, y]));
    }
  }
  const pieces = CrossSection.union(cells).intersect(allowed).decompose().filter((piece) => piece.area() >= MIN_CELL_AREA);
  return CrossSection.union(pieces);
}

export async function generateCarrierPlate(board: BoardLayout): Promise<ManifoldT> {
  const { Manifold } = await loadManifold();
  const mount = board.mount;
  // Standoffs up to the board, each with an M2.5 insert's pilot, or with
  // a plain pilot a screw cuts its own thread in, the whole standoff deep
  // (selfTapping); or posts up to a heatsink's base, each with a plain
  // pilot an M3 screw cuts its own thread in, the whole post deep.
  const [top, pilotDiameter, pilotDepth] =
    mount.kind === "heatsink"
      ? [PLATE_THICKNESS + mount.postHeightMm, mount.pilotDiameterMm, mount.postHeightMm]
      : mount.selfTapping
        ? [PLATE_THICKNESS + mount.heightMm, mount.selfTapping.pilotDiameterMm, mount.heightMm]
        : [PLATE_THICKNESS + mount.heightMm, BOARD_PILOT_DIAMETER, BOARD_PILOT_DEPTH];
  const r = holeSupportRadiusMm(board);
  const supports = holeCentres(board).map(([x, y]) => Manifold.cylinder(top, r, r, SEGMENTS).translate([x, y, 0]));
  const strips = railStripRects(board).map(([x0, x1]) =>
    Manifold.cube([x1 - x0, board.depthMm, PLATE_THICKNESS + (mount.kind === "heatsink" ? mount.railStrips.heightMm : 0)]).translate([x0, 0, 0])
  );
  const body = Manifold.union([await outline(board, PLATE_THICKNESS), ...supports, ...strips]);

  const pilots = holeCentres(board).map(([x, y]) =>
    Manifold.cylinder(pilotDepth + OVERCUT, pilotDiameter / 2, pilotDiameter / 2, SEGMENTS).translate([x, y, top - pilotDepth])
  );
  const slotEnd = (x: number, y: number) =>
    Manifold.cylinder(PLATE_THICKNESS + 2 * OVERCUT, PLATE_SLOT_WIDTH / 2, PLATE_SLOT_WIDTH / 2, SEGMENTS).translate([x, y, -OVERCUT]);
  const slots = plateSlots(board).map(({ y, from, to }) => Manifold.hull([slotEnd(from, y), slotEnd(to, y)]));
  // A cone per slot end, 45° sides: OVERCUT below the plate it's wider by
  // OVERCUT, so the slope passes exactly through 6mm at the underside.
  const channelEnd = (x: number, y: number) =>
    Manifold.cylinder(INSERT_CHANNEL_ROOF + OVERCUT, INSERT_CHANNEL_WIDTH / 2 + OVERCUT, PLATE_SLOT_WIDTH / 2, SEGMENTS).translate([x, y, -OVERCUT]);
  const channels = plateSlots(board).map(({ y, from, to }) => Manifold.hull([channelEnd(from, y), channelEnd(to, y)]));

  const windows = Manifold.extrude(await plateHoneycomb(board), PLATE_THICKNESS + 2 * OVERCUT).translate([
    0,
    0,
    -OVERCUT,
  ]);
  return body.subtract(Manifold.union([...pilots, ...slots, ...channels, windows]));
}

// A printed stand-in for a board that isn't on hand: its outline, its
// holes, and a block where one real board's connectors are (the layout's
// standInPorts), which also shows which edge is the front. On its plate
// in a tray, the block should pass through that board's opening in a
// generated faceplate with about 0.5mm of play all round. That checks
// the whole height stack (bosses, plate, standoffs, board) and the
// opening together, without the real board.
//
// The block is a shell, open at the back, to save filament. The part of
// it past the port edge hangs 1.6mm over the bed: print with supports on,
// build plate only, as for the faceplate.
// Its holes print 0.3mm over the board's real size: small printed holes
// come out undersized, and the first stand-in's Ø2.7mm holes took an M2
// screw only just and an M2.5 not at all, where a real (drilled) Pi takes
// M2.5. The board's own data keeps the true 2.7mm.
export const STAND_IN_HOLE_ALLOWANCE = 0.3;
export const STAND_IN_PORT_DEPTH = 12; // how far the port block reaches back onto the board
export const STAND_IN_PORT_WALL = 1.6;
export async function generateStandInBoard(board: BoardLayout): Promise<ManifoldT> {
  const { Manifold } = await loadManifold();
  const t = board.pcbThicknessMm;
  const holeRadius = (board.holeDiameterMm + STAND_IN_HOLE_ALLOWANCE) / 2;
  const holes = holeCentres(board).map(([x, y]) =>
    Manifold.cylinder(t + 1 + 2 * OVERCUT, holeRadius, holeRadius, SEGMENTS).translate([x, y, -OVERCUT])
  );
  // Plate x runs left to right as seen from the front, so the ports'
  // "right of centre" is +x; y runs back from the port edge.
  const p = board.standInPorts;
  if (!p) throw new Error(`${board.id} has no stand-in.`);
  const [w, d, h] = [p.toMm - p.fromMm, p.overhangMm + STAND_IN_PORT_DEPTH, p.topMm - t];
  const wall = STAND_IN_PORT_WALL;
  const outer = Manifold.cube([w, d, h]).translate([p.fromMm, -p.overhangMm, t]);
  // Hollow: open underneath (onto the board, and over the bed past its
  // edge, so only the walls hang there) and at the back.
  const inner = Manifold.cube([w - 2 * wall, d + OVERCUT, h - wall + OVERCUT]).translate([p.fromMm + wall, -p.overhangMm + wall, t - OVERCUT]);
  const block = outer.subtract(inner);
  return Manifold.union([await outline(board, t, true), block]).subtract(Manifold.union(holes));
}
