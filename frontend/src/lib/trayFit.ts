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
export const TRAY_DEPTH = 200; // set by the deepest device it's for: Lenovo M920q, 182.9mm
export const TRAY_HEIGHT = 44.2; // a hair under 1U (44.45mm) so neighbouring trays don't bind

// Where the generated tray is served from (public/downloads → site root),
// and the catalog shelf it corresponds to.
export const TRAY_DOWNLOAD_PATH = `/downloads/leftfootlabs-tray-10in-1u-${TRAY_DEPTH}mm.stl`;
export const TRAY_SHELF_ID = "leftfootlabs-tray-10in-1u-200mm";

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
// The faceplate's ends step down to tabs: the rear 2mm of the plate,
// reaching past the face into the slots. No feet at the bottom corners.
export const TAB_THICKNESS = 2;
export const TAB_REACH = FACE_WIDTH / 2 + 4.5; // tab tips 4.5mm past each edge of the face (±108.5)
export const SLOT_OUTER_X = TAB_REACH + 0.5; // slots 0.5mm past the tab tips (±109) — 2mm of wall left before the ear
export const SLOT_WIDTH = TAB_THICKNESS + FIT_CLEARANCE; // 2.3mm, front to back
// Centre the slot on the tab so the clearance splits evenly in front of
// and behind it. The plate's front face is flush with the tray's front.
export const SLOT_FRONT_Y = FACEPLATE_THICKNESS - TAB_THICKNESS - FIT_CLEARANCE / 2; // 2.85
// The slots stop at the floor surface — the same surface the plate
// stands on — so nothing is cut into the floor.
export const SLOT_BOTTOM_Z = FLOOR_THICKNESS; // 2.5
