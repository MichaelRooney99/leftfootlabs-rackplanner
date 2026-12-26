// How a faceplate fits the leftfootLabs tray — the numbers both sides of
// that fit have to agree on. The tray (scripts/trayGeometry.ts) cuts its
// slots from these; the faceplate generator shapes its tabs from them.
// Plain constants, no geometry library, so the app can import them
// without pulling in the tray's offline build tooling.
//
// The slot geometry follows a community tray whose slide-in faceplate is
// proven in print (measured from its mesh: a 2.2mm slot for a 2.0mm tab,
// 5.0mm deep, behind a 3mm front flange). Clearances here are opened up
// to 0.3mm so ordinary print variation still slides together.

// ── Tray overall ─────────────────────────────────────────────────────
export const TRAY_WIDTH = 254; // 10-inch rack standard, ear tip to ear tip
export const TRAY_HEIGHT = 44.2; // a hair under 1U (44.45mm) so neighbouring trays don't bind

// The tray comes in four depths. 200mm is set by the deepest device it was
// first made for (a Lenovo M920q, 182.9mm); the shorter ones save filament
// and rack depth for switches and small gear. Front to back is the only
// thing that changes: the face, slots and ears are the same on all four,
// so any generated faceplate fits any depth.
export const TRAY_DEPTHS = [125, 150, 175, 200] as const;
export type TrayDepth = (typeof TRAY_DEPTHS)[number];

// Each depth's catalog shelf, and where its STL is served from
// (public/downloads → site root). The backend seeds the same ids.
export const trayShelfId = (depth: TrayDepth) => `leftfootlabs-tray-10in-1u-${depth}mm`;
export const trayDownloadPath = (depth: TrayDepth) => `/downloads/leftfootlabs-tray-10in-1u-${depth}mm.stl`;

// The tray depth a catalog shelf is, or null when it isn't a leftfootLabs tray.
export function trayDepthOf(shelfId: string): TrayDepth | null {
  return TRAY_DEPTHS.find((d) => trayShelfId(d) === shelfId) ?? null;
}

// The panel: a flat 1U part that bolts straight to the posts, front or
// back, with no depth behind it. The backend seeds the same id. Its shape is
// in panelGeneration.ts.
export const PANEL_SHELF_ID = "leftfootlabs-panel-10in-1u";
export const isPanel = (shelfId: string) => shelfId === PANEL_SHELF_ID;

// ── The fit ──────────────────────────────────────────────────────────
export const FIT_CLEARANCE = 0.3;
// Visible face between the tray's front flanges. 208mm, not the reference
// tray's 200: a real M920q mount fits the PC plus a stacked keystone pair
// in ~208mm, and the flanges can move out this far while the slots still
// stay clear of the rack rails (whose inner edge is at ±111mm).
export const FACE_WIDTH = 208;
export const FACEPLATE_THICKNESS = 5;
export const FLOOR_THICKNESS = 2.5;
// The faceplate stands on the tray floor and finishes flush with the tray
// top. (The reference plate is 42.5mm and sits in a groove cut 0.5mm into
// its tray's floor; standing on the floor keeps the plate a plain
// rectangle and the floor uncut, for 0.8mm of height.)
export const FACEPLATE_HEIGHT = TRAY_HEIGHT - FLOOR_THICKNESS; // 41.7

// ── The mounting grid ────────────────────────────────────────────────
// Every tray carries a grid of bosses for M3 heat-set inserts, so carrier
// plates (single-board computers and the like) can be bolted down and
// moved later without reprinting the tray. An insert needs more depth
// than the 2.5mm floor has, so the bosses rise above it — and anything
// set on the tray rests on their tops, 3mm up. That lift raises every
// device's face on the faceplate and lowers the tallest device a tray
// takes from 41.7mm to 38.7mm.
export const GRID_BOSS_RISE = 3;
export const DEVICE_LIFT = GRID_BOSS_RISE;
export const MAX_DEVICE_HEIGHT = FACEPLATE_HEIGHT - DEVICE_LIFT; // 38.7

// The faceplate's ends step down to tabs: the rear 2mm of the plate,
// reaching past the face into the slots. No feet at the bottom corners.
export const TAB_THICKNESS = 2;
export const TAB_REACH = FACE_WIDTH / 2 + 4.5; // tab tips 4.5mm past each edge of the face (±108.5)
export const SLOT_OUTER_X = TAB_REACH + 0.5; // slots 0.5mm past the tab tips (±109) — 2mm of wall left before the ear
// The slot is 0.5mm wider than the tab, not FIT_CLEARANCE: printed
// standing in the tray's walls, slots measured 1.9–2.1mm wide where 2.3
// was drawn (2026-12-22), so a 2mm tab bound in them.
export const SLOT_CLEARANCE = 0.5;
export const SLOT_WIDTH = TAB_THICKNESS + SLOT_CLEARANCE; // 2.5mm, front to back
// Centre the slot on the tab so the clearance splits evenly in front of
// and behind it. The plate's front face is flush with the tray's front.
export const SLOT_FRONT_Y = FACEPLATE_THICKNESS - TAB_THICKNESS - SLOT_CLEARANCE / 2; // 2.75
// Faceplates are drawn for this layer height. They print front face down,
// so anything on the back is built in whole layers.
export const FACEPLATE_LAYER_HEIGHT = 0.2;
// The faceplate's tabs are thicker than the TAB_THICKNESS the slots are
// drawn around: the extra goes on their backs, or a 2mm tab rocks front to
// back in the 2.5mm slot. It's exactly two layers, the same all the way
// down. Tried in print (2026-12-23 and 24):
// - 0.3mm is one and a half layers, and came out uneven: the same plate
//   measured 5.1mm at one corner and 5.3 at another, tight on one side and
//   loose on the other. 0.4 measured 5.2 everywhere.
// - One layer with a second only near the top caught the top of the tray's
//   lip going in, with a snap that damaged it. An even back has no step.
// The plate prints about 0.2mm thin, which pulls the real tab back forward;
// drawn, the tab's back reaches 0.15mm past the slot's back wall
// (TAB_BACK_OVERHANG), and the assembled check allows exactly that. The
// front of the tab, the wedge and the key don't move.
export const FACEPLATE_TAB_BACK_FILL = 2 * FACEPLATE_LAYER_HEIGHT; // 0.4
export const TAB_BACK_OVERHANG = Math.max(0, FACEPLATE_THICKNESS + FACEPLATE_TAB_BACK_FILL - (SLOT_FRONT_Y + SLOT_WIDTH)); // 0.15
// Solid behind each slot, holding the tab in; it ends 7.95mm behind the
// tray's front, where it always has, so the grid doesn't move.
export const RETAINING_LIP = 2.7;
// The faceplate is keyed so it only goes in one way up and facing
// forward: the top 5mm of the tray's flange in front of each slot is cut
// away, and the faceplate carries that block instead, in front of each tab
// (FIT_CLEARANCE shorter, so it clears the cut's floor). Upside down, the
// keys meet the flanges' intact lower part and the plate can't drop in. A
// faceplate made before the key still fits the keyed tray.
//
// The key reaches 3mm past the face, not into the slot's full depth, so
// 3.5mm of flange stays in front of the slot's outer end and ties the wall
// to the front (the first keyed tray's corner cracked when a tight plate
// was pried out). It keeps KEY_CLEARANCE all round: 0.3 bound in print.
export const FACEPLATE_KEY_HEIGHT = 5;
// Under each tab the faceplate fills a 45° wedge (so it prints without
// supports), and the back of each flange is cut away at 45° to match,
// WEDGE_CLEARANCE clear of it (measured square to the slope).
export const WEDGE_CLEARANCE = 0.25;
export const KEY_CLEARANCE = 0.5;
export const FACEPLATE_KEY_REACH = FACE_WIDTH / 2 + 3; // key tips at ±107
export const KEY_CUT_OUTER_X = FACEPLATE_KEY_REACH + KEY_CLEARANCE; // ±107.5
// The slots stop at the floor surface — the same surface the plate
// stands on — so nothing is cut into the floor.
export const SLOT_BOTTOM_Z = FLOOR_THICKNESS; // 2.5

// Where the grid's bosses (footholds) stand, for parts that bolt to them.
// The tray generator lays the bosses on its honeycomb — every 3rd cell
// across and every 4th row deep, the first row 19.45mm behind the tray's
// front — and its test checks they land exactly here.
const HONEYCOMB_PITCH_X = 3.5 * Math.sqrt(3) + 2.5; // 8.562: a cell across its flats, plus one wall
export const GRID_PITCH_X = 3 * HONEYCOMB_PITCH_X; // 25.687
export const GRID_PITCH_Y = 4 * ((HONEYCOMB_PITCH_X * Math.sqrt(3)) / 2); // 29.661
export const GRID_FIRST_ROW_Y = SLOT_FRONT_Y + SLOT_WIDTH + RETAINING_LIP + 8 + 3.5; // 19.45: slot lip, solid margin, half a cell
export const GRID_BOSS_DIAMETER = 9;
export const GRID_TOP_Z = FLOOR_THICKNESS + GRID_BOSS_RISE; // 5.5: boss tops, where devices and plates rest
