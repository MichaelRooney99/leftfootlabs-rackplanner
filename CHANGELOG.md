# Changelog

## 2026-12-10 — Build Page Two-Column Layout, Drop Preview, and Post-Placement Fixes (12)

### Summary
First real browser pass over the faceplate flow since `06b`–`06d`
shipped. Using it turned up a layout problem (every placement meant
scrolling mid-drag), a preview panel that couldn't be dismissed, and
confirmed both `12` items. All of it is fixed: the Build page is two
columns, drags show exactly where an item will land before release,
one click removes one item, and placed items can be dragged to a new
position on the same shelf or another one. `12` is complete.

### Added
- Two-column Build page: a sticky, independently scrolling parts column
  (rack size, shelf, devices, keystones) beside the rack and its
  outputs. Stacks into one column under 900px. The page widens to
  1280px only on the Build view (`#root:has(.builder-layout)`); Catalog
  and Shared keep the 960px reading width.
- Faceplate result panel: Download STL, Hide/Show preview and Close in
  the panel header. Hiding unmounts the three.js scene (no render loop
  for an invisible canvas); Download still works while hidden. The
  "not generated" message is dismissible.
- Drop preview while dragging over a shelf face: a dashed ghost at the
  exact snapped landing spot plus a one-line hint. Slate = fits; amber
  = accepted but the Issues panel will flag it (ear clearance, spacing,
  overflow); red = rejected (overlap or past the face), with the
  browser's "not allowed" cursor via `dropEffect = "none"`.
- `lib/dropPreview.ts` — `previewDrop()`, the single function behind
  both the ghost and the real drop, so they can't disagree. Warning
  rules mirror `validate.ts`, including skipping checks on unmeasured
  widths.
- Drag-to-move for placed items (`12` #2), within a shelf or across
  shelves. The item's own current spot is excluded from overlap checks,
  the grab offset is preserved, and the original fades while moving.
  Dropping off a shelf or pressing Esc cancels.
- `lib/shelfEdits.ts` — `removePlacedItem()` and `movePlacedItem()`
  as pure, tested functions.
- 19 new frontend tests (5 remove, 5 move, 9 drop preview).

### Changed
- `FaceplatePreview` resizes with a `ResizeObserver` on its container
  instead of a window `resize` listener — inside a grid column its
  width can change without the window changing.
- A generated faceplate is cleared whenever the layout changes, so a
  stale STL can no longer be downloaded after editing the shelf.
- The result panel scrolls into view (`block: "nearest"`) after
  generating.
- A shelf's placed-item list is sorted left to right by position.
- Placed-item React keys include the index (identical unmeasured
  devices can share id and position).
- `handleDrop` now goes through `previewDrop` instead of calling
  `snapToGrid` / `canPlaceHorizontally` directly.
- Public code comments scrubbed of scope-doc references
  (`horizontalPlacement.ts`, `shelfEdits.ts`).

### Fixed
- Removing one of several identical keystones/devices removed all of
  them (`12` #1). Matching id + `xPositionMm` alone still wasn't enough:
  unmeasured device widths let two identical devices share a position,
  so removal now deletes only the first match.
- The faceplate preview panel could not be closed or collapsed.

### Investigated
- A drag-and-drop library — not needed; native HTML5 DnD plus a little
  state covers the ghost and moves. `dataTransfer` is only readable on
  drop ("protected mode"), so the dragged item is held in React state
  for `dragover`.
- Playwright `mouse.down/move` for verifying the ghost — Chromium fires
  no drag events until release, so mid-drag states were verified by
  dispatching real `DragEvent`s with a `DataTransfer` instead.
- Drag-off-the-shelf to remove — not done; removal stays an explicit X
  button so a missed drop never deletes anything.

### Verified
- Backend 66/66, frontend 58/58, `tsc` clean, production build clean
  (main bundle ~169KB; the three.js chunk is still lazy).
- Browser-checked: two-column layout at 1400px and stacked at 700px;
  remove-one; generate/hide/show/close; preview cleared on layout
  change; ghost in all three states; nudge 2mm (no self-overlap);
  move onto a neighbor rejected; move across shelves; cancel restores
  the faded original.
- Two-column layout, preview panel and drop preview confirmed with a
  real mouse by Mike in his own browser.
- Not yet verified: drag-to-move with a real mouse, and the deployed
  site after this change.

## 2026-09-16 — Faceplate STL Generation (06d), Faceplate Constants, and the Standard-Shelf Swap

### Summary
The planner can now turn a validated shelf layout into a real, printable
faceplate: a flat plate with a rectangular cutout for each placed
keystone, previewed in 3D and exported as an STL. The standard Build
shelf also moved to the one seeded shelf that has a real measured usable
width to generate from.

### Added
- `rack_profiles.faceplate_height_mm` (44.4) and
  `rack_profiles.faceplate_thickness_mm` (2.4) with `PRAGMA table_info`
  migration guards, exposed on `GET /api/rack-profile` and the
  `RackProfile` type on both backend and frontend.
- `faceplateGeneration.ts` — builds the plate and subtracts a cutout per
  placed keystone with `@jscad/modeling`, and serializes to STL with
  `@jscad/stl-serializer`.
- `geom3ToThree.ts` and `FaceplatePreview.tsx` — converts the geometry
  for a three.js scene with `OrbitControls`.
- `jscad-stl-serializer.d.ts` — ambient types for the untyped serializer.
- A Generate button on the Build page; generation is blocked while the
  layout has validation errors or the shelf has no real `usableWidthMm`.
- 9 new frontend tests (faceplate geometry and the geometry converter).
- New frontend dependencies: `@jscad/modeling`, `@jscad/stl-serializer`,
  `three`, and `@types/three` (dev). Run `npm install` after pulling.

### Changed
- The standard Build shelf is now `community-universal-tray-13cm` (the
  only seeded shelf with a real `usableWidthMm`, 214mm) instead of
  `community-10-inch-rack-shelf`, which matches the rack width but has no
  measured usable width. The seed backfill `UPDATE` flips both flags so
  existing databases pick up the swap.
- The faceplate and preview load through dynamic `import()` and
  `React.lazy`, bringing the main bundle from 823KB back to 167KB.

### Fixed
- Frontend `validate.test.ts` fixture updated for the new required
  `RackProfile` fields.

### Investigated
- Replicad / brepjs (OpenCascade) — ruled out as overkill for a plate
  with rectangular cutouts.
- Structural faceplate (bracing the shelf) — ruled out; the faceplate is
  cosmetic only.
- Device cutouts — deferred; no real device widths are measured yet.

### Verified
- Backend 66/66, frontend 39/39, `tsc` clean, production build clean from
  a fresh `npm install`.
- Generated STL checked independently for dimensions, watertightness and
  hole positions.
- Not yet verified visually in a browser: the drag UI and the 3D preview.

## 2026-09-15 — Real Fit Validation for Shelf Faces (06c)

### Summary
The real physical constraint the shelf model has been building toward:
does everything placed on a shelf's face actually fit, with real
clearance from neighbors and from the shelf's own edges. Shipped on
both backend and frontend, proven identical via direct comparison.

### Added
- Three new `ValidationError.kind` values: `exceeds_shelf_face_width`,
  `insufficient_ear_clearance`, `insufficient_spacing`.
- Real width-fit checks in both `validateLayout` (backend) and
  `validateLayoutClient` (frontend): left-ear clearance (checked from
  position alone, so it stays meaningful even for an item with an
  unmeasured width), right-ear clearance and total overflow (gated on a
  real `usableWidthMm`), and neighbor spacing — each independently
  gated on what's actually known, not skipped per-item.
- 10 new backend tests, 7 new frontend tests.

### Changed
- Resolved the open "unmeasured width" decision from the original scope
  doc: per-check, not per-item. An item's own missing width only
  disables the specific checks that need that number, not every check
  about it — chosen because every real seeded device has an unmeasured
  width today, which would have made the feature untestable otherwise.

### Verified
- `tsc --noEmit`/`tsc -b` clean, backend suite 66/66, frontend suite
  30/30.
- Real direct-comparison parity check: both real implementations run
  against identical real data in one script, one scenario provoking
  three of the four new error kinds at once (left-ear violation,
  insufficient spacing, and total overflow together) — output compared
  directly, byte-identical.

## 2026-09-15 — Standardized Shelf for the Build Page

### Summary
Every real seeded shelf converges on ~254mm width, so the Build page no
longer asks someone to choose among seven named products to start a
layout — it offers the one real shelf that already measures exactly
254mm × 1U. The full catalog stays visible on the Catalog tab.

### Added
- `shelves.is_standard` column — a real backend flag, not a shelf id
  hardcoded in the frontend, matching the same reasoning that already
  drove fetching the rack-width standard from the server instead of
  duplicating it client-side.
- A real explicit backfill `UPDATE` for existing databases — the same
  class of gap the `rack_profiles.min_spacing_mm` backfill already had
  to close once, since `INSERT OR IGNORE` is a no-op against a shelf row
  that already existed before this column did.
- A real test confirming exactly one shelf is flagged standard, and
  that it's the correct real one (`community-10-inch-rack-shelf`).

### Changed
- `RackBuilder.tsx`'s shelf picker filters to `isStandard` shelves only.

### Verified
- Fresh-seed inspection confirmed exactly one flagged shelf.
- The backfill checked against a simulated pre-existing database with
  the real target shelf already seeded from before the column existed —
  confirmed the row actually gets flagged, not left at the column's
  default.
- Confirmed live against the running API: 7 total shelves, 1 flagged
  standard.

## 2026-09-15 — Real Horizontal Placement UI (06b)

### Summary
Devices and keystones can now be dragged onto a placed shelf's face at
a real X-position, using the browser's native drag-and-drop — no
library added, matching the same dependency-skipped-until-justified
call already made for the main rack elevation and for faceplate
geometry generation.

### Added
- `lib/horizontalPlacement.ts` — the mechanical overlap guard (real
  overlap check, `null`-width items treated as "can't verify," not
  guessed either direction) and 2mm grid snapping. 8 new tests.
- Real native HTML5 drag-and-drop in `RackBuilder.tsx`: draggable
  picker items, a real to-scale face-bar rendering when a shelf's
  `usableWidthMm` is known, an honest approximate fallback using
  `widthMm` for the six shelves that don't have it measured yet.
- `Keystone`/`PlacedKeystone` types and `fetchKeystones` on the
  frontend, mirroring the backend shapes added a day earlier.
- `SharedLayoutView.tsx` updated so a saved layout with keystones
  actually renders them in the read-only view.

### Known, real, accepted limitation
- Swapping the picker items from `<button>` to draggable `<div>`s lost
  real keyboard operability — native drag-and-drop has no keyboard path
  at all. Baseline focus semantics (`role="button"`, `tabIndex`) added,
  but no way to actually place something via keyboard yet. Scoped as
  its own low-priority doc, explicitly deferred until the rest of the
  tool is functional enough that it's the most logical remaining
  improvement — and explicitly flagged as possibly not worth the real
  cost of building it well.

### Two real gaps found afterward, through actual use, also deferred
- Removing one instance of a repeated device or keystone removes every
  instance sharing its id — the remove functions filter by id alone,
  not by id and position together. Root cause confirmed directly, fix
  identified, not yet applied.
- Nothing already placed on a shelf's face can be dragged again to
  reposition it — remove-and-replace is the only way to move something
  today.
- Both written up in a real low-priority scope doc rather than fixed
  immediately, per direct instruction.

### Verified
- `tsc -b` clean, frontend suite 23/23 at the time.
- Real production `vite build` succeeds.
- Confirmed live against the running backend: `GET /api/keystones`,
  `devices.widthMm`, and `shelves.usableWidthMm` all return the exact
  shapes the frontend code assumes.

## 2026-09-14 — Faceplate Follow-up: Real Keystone Height and Seventh Shelf

### Summary
Two small, real additions on top of the faceplate data foundation, both
triggered by real reference STL/3MF files: a keystone height field and
a seventh catalog shelf with the first non-null `usableWidthMm` value.

### Added
- `keystones.height_mm` column (real value: 16.0mm, matching the
  standardized keystone face alongside the existing 14.5mm width).
- One real seeded keystone row (`keystone-standard`, 14.5 × 16.0mm) —
  every keystone jack shares this exact standardized face regardless of
  connector type, so one universal row replaces what would otherwise be
  an empty table.
- A seventh real shelf (`community-universal-tray-13cm`) — dimensions
  (254 × 133 × 44.426mm) taken directly from the real STL's mesh
  geometry via a real bounding-box computation, not read off a
  screenshot. Its real faceplate reference (214mm) seeded as
  `usableWidthMm` — the first non-null value for that field.

### Changed
- `shelves.test.ts`/`routes/shelves.test.ts` — shelf count updated from
  six to seven; the blanket `usableWidthMm` null check split so the new
  real value doesn't get swallowed by an assertion written for when
  every shelf was unmeasured.
- `keystones.test.ts`/`routes/keystones.test.ts` — rewritten to test the
  real seeded standard instead of a synthetic fixture that would have
  conflicted with the new `NOT NULL` `height_mm` column.

### Verified
- `tsc --noEmit` clean, full suite 55/55 (up from 54).
- Fresh-seed inspection confirmed the real keystone and shelf values
  directly against the database.
- The `height_mm` migration guard checked against a simulated
  pre-existing database with a real row already in it — confirmed the
  column gets added and the existing row backfills to the real 16.0mm
  value via the column's own default, not left null.

## 2026-09-14 — Faceplate Generation Data Foundation (06a)

### Summary
First real piece of the faceplate/STL generation arc: device and shelf
width fields, a new keystone table, and a real 8mm minimum-spacing
constant. Purely additive — no UI, no validation, no generation yet.

### Added
- `devices.width_mm`, `shelves.usable_width_mm` — both nullable, both
  genuinely unmeasured for every real seeded row so far, not guessed.
- `rack_profiles.min_spacing_mm` — real value 8mm, applies both
  device-to-device/keystone and device-to-shelf-ear.
- New `keystones` table and its data-access module (`db/keystones.ts`).
- `routes/keystones.ts` — added in the same pass as the data layer this
  time, a direct fix for the exact gap `routes/shelves.ts` left a few
  days earlier (a data-access layer with no HTTP route exposing it).
- `Keystone`, `PlacedKeystone` types; `PlacedShelf.placedKeystones`
  (optional, unused for now — same ahead-of-need reasoning as
  `xPositionMm` got in an earlier pass).
- 7 new tests across the new and updated data-access/route layers.

### Verified
- `tsc --noEmit` clean, full suite 54/54.
- Fresh-seed inspection confirmed every new field is honestly null,
  nothing guessed.
- Three separate real migration guards (devices, shelves, rack_profiles)
  each checked against a simulated pre-existing database — confirmed
  columns get added and, for `rack_profiles`, the existing row's real
  value actually backfills rather than staying null.
- `migrate()` confirmed safe to run repeatedly, since it fires on every
  server start.

## 2026-09-12 — Save & Share

### Summary
Closes the rack-elevation arc. A layout can now be named, saved, and
shared as a link, with the server as the real final authority over
whether it's valid — not the live client pre-check from earlier today.

### Added
- `createLayout`, `fetchLayout`, `LayoutValidationError` in `lib/api.ts`
  — real `201`/`422`/`404` handling, with `LayoutValidationError`
  carrying the server's actual `ValidationResult`, not just a message.
- `pages/SharedLayoutView.tsx` — a real read-only view for a saved
  layout's share link. Deliberately not editable: the API only ever
  had create and read, no update, so an editable share view would imply
  a save-over-the-original the backend doesn't support.
- `App.tsx` reads `?layout=<id>` from the URL once on load to show the
  shared view; no router added.
- Name input and a Save & Share button in `RackBuilder`. The button is
  not disabled by the live client validation panel — clicking it with
  visible issues still showing sends the real request and shows
  whatever the server actually decides.

### Verified
- `tsc -b` clean, frontend suite 15/15, backend suite 47/47 unaffected.
- Real production `vite build` succeeds.
- **Real end-to-end round trip against the live backend**, not just unit
  tests: a genuine `POST` returning a real `201` and id, a real `GET`
  fetching that exact layout back in the shape `SharedLayoutView`
  expects, and a real two-colliding-shelves request confirmed to return
  a real `422` in the exact shape `LayoutValidationError` parses.

## 2026-09-12 — Real-Time Client-Side Validation

### Summary
Ported the backend's validateLayout to the frontend, faithfully, so the
rack builder can show real validation feedback while a layout is being
built instead of only at save time. Verified by direct comparison
against the real server function on identical data, not just by each
side passing its own tests.

### Added
- `lib/validate.ts` — client-side `validateLayoutClient`, a line-for-line
  port of the backend's `validateLayout` (same checks, same order, same
  messages), reading from fetched data instead of database lookups.
- `ValidationError`/`ValidationResult` types in `lib/api.ts`, matching
  the backend shape exactly.
- `RackBuilder` now fetches the rack profile alongside shelves/devices
  and recomputes validation live via `useMemo` on every placement
  change, surfaced in a real issues panel.
- 9 new tests in `lib/validate.test.ts`.

### Fixed
- A local hand-keying mistake (pasting delivered file content as an
  addition rather than a full replacement) duplicated every declaration
  in `lib/api.ts` — resolved by a full-file overwrite rather than manual
  excision, to avoid re-guessing a duplicate boundary by hand.

### Verified
- `tsc -b` clean, full frontend suite 15/15, full backend suite 47/47
  unaffected.
- Real production `vite build` succeeds.
- **Direct parity check:** the actual backend `validateLayout` and the
  new `validateLayoutClient` run against the exact same real seeded
  data (shelves, a device, the rack profile) in a single script — no
  live server, no cross-process ambiguity — with one scenario
  provoking a collision, a width failure, and a depth failure at once.
  Output compared directly: byte-identical. An earlier attempt at this
  same check used a live server process and a separate insert script,
  which silently opened two different database files due to a `cwd`
  mismatch — not a validation bug, a test-setup bug, caught and
  collapsed into a single script instead of debugged around.

## 2026-09-11 — Frontend Data Layer, Catalog View, and Rack Builder

### Summary
Replaced the placeholder device list with a real hardware catalog and
shipped the first interactive piece of the rack elevation: click-to-place
for shelves. Also closed a real backend gap discovered along the way —
shelves and the rack profile were never actually exposed over HTTP.

### Added
- `routes/shelves.ts` — `GET /api/shelves`, `GET /api/shelves/:id`,
  mirroring the existing devices router.
- `GET /api/rack-profile` — direct endpoint, not nested under shelves,
  since the rack profile is a rack-wide standard with no id space.
- 4 new backend route tests (`routes/shelves.test.ts`) covering both.
- Frontend: `Shelf`/`RackProfile`/`PlacedShelf` types and fetchers in
  `lib/api.ts`, a real catalog view (`pages/Library.tsx`) with a genuine
  design pass (IBM Plex type system, graphite/amber/slate palette), and
  `pages/RackBuilder.tsx` — click-to-place shelves into a rack elevation,
  rendered top-down to match a real physical rack (U1 at the bottom).
- `lib/placement.ts` — the shelf placement-fit guard, extracted so it's
  independently testable without a DOM. 6 new tests
  (`lib/placement.test.ts`).

### Changed
- `pages/DeviceLibrary.tsx` removed — replaced by `pages/Library.tsx`
  (shows both shelves and devices) and `pages/RackBuilder.tsx` (the
  actual builder). `App.tsx` now toggles between Build and Catalog views.

### Fixed
- **Real production issue:** `db/shelves.ts` imported from `"../index.js"`
  instead of `"../types/index.js"` — resolved to the server entrypoint
  instead of the shared types module, which doesn't export `Shelf` or
  `RackProfile`. Passed local `tsc --noEmit` and `vitest run` repeatedly
  because the committed file didn't match the file actually tested
  moments before. Only caught by the real Docker build during deploy.
  The deploy's own rollback fired correctly, reverted automatically, and
  the run was still marked failed despite service being restored —
  correct behavior, not a bug in the pipeline.

### Verified
- `tsc --noEmit`/`tsc -b` clean on both backend and frontend.
- Backend suite: 47/47. Frontend suite: 6/6 (new).
- Real production `vite build` succeeds.
- Real backend server started and hit directly with `curl` against
  `/api/shelves` and `/api/rack-profile` to confirm actual response
  shape, not just assumed from reading the route code.
- A genuine test-assertion mistake caught and fixed during this pass: a
  boundary case in `placement.test.ts` asserted the wrong expected result
  for a 2U shelf placed at the exact top of the rack — the test was
  wrong, not the function.

## 2026-09-11 — Rack-Width and Shelf-Capacity Validation

### Summary
Added the two independent fit checks the shelf model was built for: a
universal 10-inch rack-width standard applied to every placed shelf, and
a per-shelf depth/weight capacity check applied to every device placed on
it. Both are pure additions on top of the prior day's restructuring — no
schema changes, one shared function.

### Added
- Universal rack-width check in `validateLayout` — every placed shelf's
  `widthMm` checked against the seeded `rack_profiles` standard
  (254mm ±2mm), inclusive at the boundary.
- Per-shelf capacity check in `validateLayout` — depth checked per
  device (each device must individually fit), weight checked as a
  running total across every device on that shelf. A shelf with an
  unmeasured (`null`) weight capacity skips the weight check entirely.
- 8 new tests in `validate.test.ts` (14 total, up from 6): the tolerance
  boundary using a real seeded shelf that already sits exactly there,
  a multi-shelf layout correctly isolating which shelf is out of spec,
  the two-devices-combine-to-exceed-weight running-total case, and the
  null-capacity skip.

### Changed
- `ValidationError.kind` — `depth_exceeds_kit`/`weight_exceeds_kit`
  (declared but never produced since the original `kit_compatibility`
  table was dropped) replaced with `exceeds_rack_width`,
  `depth_exceeds_shelf`, `weight_exceeds_shelf` — all three now actually
  produced by real checks.

### Fixed
- N/A this pass.

### Verified
- `tsc --noEmit` clean.
- Full test suite: 43/43 passing (35 pre-existing + 8 new).
- All six real seeded shelves placed together in a single layout,
  checked end-to-end against the real `validateLayout` function directly
  (not just the test suite) — clean pass, zero errors, across collision,
  height, and width checks at once.

## 2026-09-10 — Layout & Validation Restructuring

### Summary
Reshaped how a layout represents what's placed where: devices no longer
carry their own rack position, they're nested under whichever shelf
they're placed on. `validateLayout`'s collision/height check now runs
against shelves instead of bare devices — one atomic change touching the
type, the validation logic, and both routes that consume it.

### Added
- `PlacedShelf` and `PlacedDeviceOnShelf` types, replacing `PlacedDevice`.
  `PlacedDeviceOnShelf` carries an unused, optional `xPositionMm` ahead of
  a future feature that will need it, avoiding a second breaking change
  to this type later.
- `db/validate.test.ts` — 6 tests. Did not exist before this pass; the
  original plan assumed existing tests could be ported up to the shelf
  level, but there was nothing to port.
- `routes/layouts.test.ts` — 6 real HTTP-request tests against the actual
  Express app, including a repeated-device wattage check one level deeper
  than the original fix (same device on two different shelves).

### Changed
- `Layout.placedDevices` → `Layout.placedShelves`.
- `validateLayout(rackSizeU, placedDevices)` → `validateLayout(rackSizeU, placedShelves)`.
  Same collision/height algorithm, now checking shelf lookups instead of
  device lookups.
- `routes/layouts.ts` — `POST`/`GET` updated for the nested shape; the
  power rollup now flattens every device out of every shelf before
  summing wattage.
- `layouts.placed_devices` column renamed to `placed_shelves` — the old
  name and its comment were factually wrong once `PlacedDevice` no longer
  existed. Handled as a real `ALTER TABLE RENAME COLUMN`, not a
  drop-and-recreate, since no real production data exists yet but an
  in-place rename is still the more correct move.

### Fixed
- N/A this pass.

### Investigated
- `ValidationError.deviceId` now sometimes holds a shelf id instead of a
  device id — flagged with a comment rather than renamed, since renaming
  that field wasn't part of this pass's scope. Worth a real decision
  later: rename to something generic, or leave the overload documented.

### Verified
- `tsc --noEmit` clean.
- Full test suite: 35/35 passing (23 pre-existing + 12 new).
- Fresh-seeded database inspected directly, confirming the `layouts`
  table's real column name.
- The column rename specifically verified against a simulated
  pre-existing database with a real row already in it — confirmed the
  rename happens and the row survives, not just that a fresh database
  looks right.

## 2026-09-10 — Shelf & Rack Profile Data Foundation

### Summary
Replaced the original kit-compatibility validation plan with a shelf-based
data model: shelves are now a first-class entity between the rack and its
devices, carrying the fit and capacity checks that used to be scoped
against an ambiguous "kit" reference.

### Added
- `shelves` table — `width_mm`, `u_height`, `max_depth_mm`, `max_weight_kg`
  (nullable), `source`, `status`.
- `rack_profiles` table — single-row universal 10-inch rack standard
  (`width_mm: 254`, `tolerance_mm: 2`, `u_height_mm: 44.45`).
- `Shelf` and `RackProfile` types in `types/index.ts`.
- `db/shelves.ts` — data-access module (`getShelf`, `getAllApprovedShelves`,
  `getRackProfile`), mirroring `db/devices.ts`'s pattern.
- Six real, independently-measured 10-inch shelves seeded, none of them a
  leftfootLabs product — proving the tool works for any 10-inch rack from
  day one, not just a leftfootLabs kit.
- `db/shelves.test.ts` — 7 new tests.

### Changed
- `devices` and `layouts` table shapes unchanged for now; the leftfootLabs
  frame device stays a catalog-only record, never placed in a layout or
  validated.

### Fixed
- N/A this pass.

### Removed
- `kit_compatibility` table — dropped, including an explicit `DROP TABLE`
  for existing local dev databases that already had it (verified against
  a simulated pre-existing database, not just a fresh one).
- `KitCompatibility` type — confirmed unreferenced elsewhere before removal.

### Investigated
- Six real hardware brackets (Dell OptiPlex Micro, TP-Link TL-SG108E, a
  two-piece GMKtec mini PC mount, plus three prior community shelf
  designs) measured and cross-checked for width convergence against the
  universal rack standard. One design's own reported dimensions were
  identified as a rotated-bounding-box artifact and excluded from seed
  data rather than trusted at face value.

### Verified
- `tsc --noEmit` clean.
- Full test suite: 23/23 passing (16 pre-existing + 7 new).
- Fresh seed inspected directly against a real SQLite file, not just
  trusted from the seed script's exit code.
- `migrate()` confirmed to actually drop `kit_compatibility` on a
  simulated pre-existing database, not just skip creating it on a fresh one.
