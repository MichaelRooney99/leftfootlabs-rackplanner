# Rack Planner (leftfootLabs)

Plan a homelab build for any 10-inch rack: place shelves into a rack
elevation, place devices and keystone jacks along each shelf's face,
validate that everything actually fits, and export a printable faceplate
or patch panel (STL) that matches the layout. Live at `planner.leftfootlabs.com`.

The planner works for any compliant 10-inch rack, not just leftfootLabs'
own — the leftfootLabs kit is an informational catalog record, never
placed or validated.

The [Network Planner](network/README.md) is in this repo too, in `network/`. It
deploys on its own. Everything below is about the Rack Planner.

## Stack

- **Backend:** Express + TypeScript, SQLite (`better-sqlite3`), Vitest + supertest
- **Frontend:** React + TypeScript + Vite, native HTML5 drag-and-drop
- **Faceplate generation:** `@jscad/modeling` + `@jscad/stl-serializer`,
  previewed with three.js (both lazy-loaded, so they only download when
  a faceplate is generated)
- **Tray and carrier plate generation:** `manifold-3d`, used only by
  build-time scripts (`npm run generate:tray`, `npm run generate:plates`,
  `npm run generate:drives`)
  — never imported by the app or shipped in its bundle. The tray STLs
  (one per depth) and carrier plates (one per board layout) are generated
  once and served as static downloads.
- Same pattern as the capstone status page — deliberate repetition, not a
  second stack to learn in parallel.

## Data model

rack → shelf → device / keystone.

- `rack_profiles` — one row, the universal 10-inch standard: 254mm width,
  ±2mm tolerance, 44.45mm/U, the gaps between items on a face (see
  Validation), and the faceplate constants (41.7mm tall, 5mm thick —
  sized to stand in the leftfootLabs tray)
- `shelves` — the leftfootLabs tray in four depths, its panel (a flat
  part with a `max_depth_mm` of 0), plus the community shelf designs the
  tray was developed against, with capacity numbers
  (`max_depth_mm`, `max_weight_kg`) and an optional `usable_width_mm`.
  `is_standard` marks the shelves the Build page offers by default (the
  trays and the panel); `is_retired` hides a shelf from the Catalog and
  Build page while keeping it, so saved and shared layouts that use it
  still load
- `manufacturers` → `product_lines` → `devices` — the catalog hierarchy
  (e.g. Lenovo → ThinkCentre Tiny → M920q). A device has U height, depth,
  watts, a weight (null when the maker doesn't publish one), an optional
  front-face `width_mm` and `height_mm` (both needed for a faceplate
  cutout), and a `source_url` for the spec sheet every number came from.
  Nothing that doesn't fit a 1U tray is accepted into the catalog: no
  wider than 203mm (the 208mm face less a 2.5mm edge margin each side),
  no deeper than 192mm (the deepest tray's floor) and no taller than
  38.7mm (a 1U tray's room above its floor, less the 3mm the grid
  bosses lift every device). Bare drives are devices too, in the
  `component` category and with no manufacturer: they're listed by size.
  The room each one needs on its printed plate is in `lib/drives.ts`, on
  both the frontend and the backend
- `keystones` — a single jack and a stacked pair turned sideways
  (`stack_count` 2), a cable clip for each, which uses the same opening, and a blank that
  covers one. Cable pass-throughs share the table, since they're placed the same
  way, and so does the 40mm fan mount, which only goes in a panel. A keystone's sizes are the footprint of the cage each needs
  in the faceplate, not the bare 14.5 × 16mm jack: single 15.0 × 22.2mm,
  pair 22.2 × 34.7mm
- `layouts` — immutable snapshots, with `placed_shelves` (including each
  shelf's devices and keystones, positioned in mm)

`source`/`status` columns exist on devices and shelves but are unused
until community submissions are supported.

## API

- `GET /api/devices`, `/api/devices/:id`
- `GET /api/shelves`, `/api/shelves/:id`
- `GET /api/keystones`
- `GET /api/rack-profile`
- `POST /api/layouts` (validates; rejects invalid layouts), `GET /api/layouts/:id`
- `GET /api/layouts/:id/power` — wattage rollup, plus a runtime estimate
  built from real UPS discharge data
- `GET /api/power/runtime?watts=` — how long the measured UPS would hold
  that draw, for a rack that isn't saved yet
- `GET /api/health`

## Using the builder

Start in the Catalog: search devices by name, maker, product line or
category (results are grouped by category — PCs, switches, routers and
firewalls, SBCs, miscellaneous — then by manufacturer, each row linking
its spec sheet),
tick the ones you own, and tick the trays and panel you print (all are
offered until you pick). Cabling (keystone jacks, cable clips, blanks and
cable pass-throughs) is
ticked the same way, and starts with the jacks. Only what you tick appears
on the Build page, and your picks are saved in this browser. Components (bare
drives, and a 40mm fan for a panel) have a section of their own, and start
unticked. Categories
start folded; a search opens the ones it matches. Pressing the page you're
on in the nav, or Top at its far end, goes back to the top. Each category shows how many of its devices you've ticked,
and Deselect all clears the devices (not the trays or cabling) with an Undo.
Switching between Build and Catalog keeps the rack you're
building.

Pick a tray and click an open rack slot to place it. A device deeper than
its tray is flagged. Drag
devices and keystones from the parts column onto a shelf's face — a
dashed outline shows where the item will land before you let go:
slate if it fits, amber if it will be placed but flagged in the Issues
panel, red if the drop will be refused because it overlaps something or
runs past the end. An item you click starts at the first spot with every
gap it needs; if no shelf has one, the planner says so. Drag a placed item to move it
along the shelf or onto another one; the × button, or Delete on a
focused or picked-up item, removes exactly one item. With a valid layout, Generate Faceplate builds a 3D preview and
an STL download. Each placed device with a measured width and height
gets an opening in the plate. Keystones get a cage: a 10mm-deep block
behind the plate, only around them, that holds a jack at two depths so
it clicks in flush and doesn't rock — the profile was tuned over ten
test prints with real CAT6A jacks. Jacks go in latch up; in a stacked pair
they lie sideways, latches toward the middle of the plate. The STL comes in print orientation,
front face down; print it in 0.2mm layers, which the fit in the tray's
slots depends on. It doesn't need supports.

The panel is a flat 1U part that bolts straight to the rack's posts, front
or back, with no tray behind it. Fill it with keystones for a patch panel
(12 single jacks, or 8 stacked pairs, fit across it) or leave it empty for a
blank cover. It takes no devices, since there's nothing behind it for them to
stand on. Generate Panel builds it, with the same keystone cages as a
faceplate and the same bolt holes as the tray, and it prints the same way.

Cable clips snap into a keystone opening from behind, in place of a jack, and
hold a bundle of cables: sideways in an upright opening, up and down in a
stacked pair's. The plate is cut the same either way, so a jack can take a
clip's place later. A clip goes in heel first (there's a footprint on its
face) until the toes click; pressing the toes from the front lets it out.
It's one ready-made STL, on the print list with a count.

A keystone blank covers an opening nothing uses yet. It snaps in and out the
same way as the clip, and is its own STL too.

Cable pass-throughs are windows for cables running front to back, cut straight into
the plate. All three are 37mm wide, and five fit across a face:

| Pass-through | Holds |
|---|---|
| Open | cables or plugs too big for the other two |
| Clip | a bundle of about a dozen thin cables in a ring, and two thick cables on each side |
| Combs | 14 thin cables in the top row, 10 thick ones in the bottom, two to a slot |

Thin means 3.8mm patch cables, and thick means 5.3 to 5.5mm Ethernet: the
cables they were test printed with. The middle stays open, so a cable goes
through plug first and is then pressed into its place.

The 3D preview opens from the front, with a Back button. It shows the other
parts where they'll sit, each in its own color: clips and blanks in their openings, and
carrier plates on a see-through tray, with a screw at each foothold that needs
an M3 insert. The plate's STL never includes them.

Each device category has its own color, the same on the Build, Catalog
and Power pages. Names always sit beside the colors.

Arriving with an empty rack shows a short welcome with an example to load: a
5U rack with two mini PCs, a switch, a patch panel and three small boards.

The rack you're building is kept in your browser, so a refresh or a closed
tab doesn't lose it. Clear rack starts over, with an undo. Save & Share is
separate: it makes a link to a copy that never changes, with a button to copy
the link. Anyone who opens it can edit a copy of their own. That takes the
place of the rack on their Build page, which they can bring back until they
change the copy.

The Build page shows how much filament and print time the rack takes.
Clicking it opens the Filament page: every faceplate, panel, tray, carrier
plate, cable clip and blank, shelf by shelf, with its weight, time and cost at your
price per kg (starts at $20). Parts you already have can be ticked off, so
the totals are what's left to print.

Print in PETG. The parts sit against gear that runs warm all day, and PLA can
soften and sag in that heat.

The numbers are for PETG on a Bambu Lab A1, with 0.2mm layers, 2 walls and 15%
infill. Three parts were sliced with those settings, and a second slicer matched to them
(within 2% on weight and 3% on time) sliced the rest. A faceplate or panel is
different for every layout, so it's estimated from its volume and surface,
within 2% on weight and 6% on time of the 18 plates sliced to check it. Your
own slicer has the final number.

The Build page also shows the rack's estimated watts as you place things.
Clicking it opens the Power page: the total, each device's share as one
stacked bar, and a table of every device. The numbers are closer to the
most the rack would draw than to an everyday average.

The same page estimates the electric bill, a month and a year, from a
typical-load slider (starts at 40% of the estimate) and a price per kWh
(starts at 18¢). Both are saved in your browser.

It also sizes a UPS for a clean shutdown: a wattage that keeps the battery
at half load or less at the rack's busiest, how many battery outlets the
rack needs, and what to check before buying. A drawing shows how full
that UPS would be and what plugs into each outlet. A small table shows how long
one real UPS (a CyberPower SX950U) held similar loads.

Generated faceplates slide into the leftfootLabs tray — a one-time
print (254mm wide, 44.2mm tall, honeycomb floor, mounting grid) in four
depths:

| Tray | Devices up to |
|---|---|
| 125mm | 117mm deep |
| 150mm | 142mm deep |
| 175mm | 167mm deep |
| 200mm | 192mm deep |

Each is downloadable from the shelf picker, and the faceplate panel
links the one the faceplate was built for. The front of every depth is
identical, so any faceplate fits any of them. Print the tray once and
swap faceplates as the layout changes.

Every tray carries a mounting grid: bosses for M3 × 5mm × 4mm heat-set
inserts (4.5mm pilot holes) every 25.7mm across and 29.7mm deep, on the
honeycomb's own lattice. Inserts only need pressing where something
bolts down — the grid is there so single-board computers and other
boards can be mounted on carrier plates and moved without reprinting the
tray. Devices that just sit on the tray rest on the boss tops, 3mm above
the floor, and the faceplate's openings are raised to match.

A carrier plate is one per board layout (where a board's holes sit,
measured from its port edge), and the same wherever the board
sits: its M3 holes are slots spanning two neighbouring bosses edge to
edge (34.7mm), so a boss always lands in them, and the board's port
edge always sits 0.5mm behind the faceplate. The board screws to standoffs on the plate (M2.5 heat-set
inserts). The first is for the Raspberry Pi Model B layout, with a
printable stand-in board for test-fitting without a Pi: its outline,
its holes, and a block where a Pi 5's ports are, to try through a
generated faceplate's opening. Many other makers' boards share it, each checked against the maker's own model:
Radxa ROCK 4C+, 5A and 5C, Banana Pi BPI-M5, ODROID-C4, and Libre
Computer's Le Potato, Sweet Potato, Alta and Renegade. The layouts live
in `frontend/src/lib/boardLayouts.ts`, read by both the plate generator
and the planner. The boards are in the Catalog like any other device, and
the planner cuts each one's faceplate opening to its own ports. A board
takes its own width plus 25mm of cable room on its cable side, nothing
else can sit in that room, and it mounts only on a leftfootLabs tray,
whose grid its carrier plate bolts to.

Dragging is optional. Click a part (or focus it and press Enter) to
pick it up, then click a spot on a shelf — or use ←/→ to move 2mm
(Shift for 10mm), ↑/↓ to change shelf, and Enter to place. Esc or
Cancel puts it back. Placed items can be picked up and moved the same
way, and Delete removes one (picked up or just focused). Each step is announced to screen readers, and this is also how
placement works on touch screens, where browser drag-and-drop isn't
available. It targets WCAG 2.2's Dragging Movements (2.5.7) and
Keyboard (2.1.1) criteria for this interaction.

## Validation

`validateLayout` (backend, authoritative) and `validateLayoutClient`
(frontend, real-time pre-check) are the same logic. Checks: collision,
rack height and width, shelf depth and weight capacity, and — across a
shelf's face — overflow, distance from each edge of the face, and
spacing between items.

The gap two neighbours need is the wall of plastic left between their
openings in the printed faceplate, so it depends on what's on each side:

| Between | Gap |
|---|---|
| two devices | 4mm |
| a device and a keystone | 3mm |
| two keystones | 2mm |
| a device and the face edge | 2.5mm |
| a keystone and the face edge | 1.3mm |

Drops snap to a 0.5mm grid, except within half a step of a spot where
the item exactly clears an edge or a neighbour — there it snaps to that
spot, so tight layouts (a keystone pair and an M920q on a 208mm face,
zero slack) land where they fit.

## Not yet

- Accounts
- Community shelf/device submissions

## Local dev

```bash
cd backend && npm install && npm run seed && npm run dev   # :3002
cd frontend && npm install && npm run dev                   # :5173, proxies /api to :3002
```

A device marked `pending` in the seed data stays out of the Catalog.
`RACKPLANNER_SHOW_PENDING_BOARDS=1` shows pending boards on a local copy.
Never set it on the live site.

## Testing

```bash
cd backend && npm run test
cd frontend && npm run test
```

The frontend suite includes an assembly test: a generated faceplate is
placed in each depth of tray mesh and checked for zero overlap, flush
front and top, and a collision if shifted 0.6mm.

## Regenerating the tray, carrier plates, cable clip and blank

```bash
cd frontend && npm run generate:tray     # writes public/downloads/leftfootlabs-tray-10in-1u-{125,150,175,200}mm.stl
cd frontend && npm run generate:plates   # writes public/downloads/leftfootlabs-carrier-plate-<board>.stl and -stand-in-<board>.stl
cd frontend && npm run generate:drives   # writes public/downloads/leftfootlabs-drive-plate-2-5in.stl and -3-5in.stl
cd frontend && npm run generate:clip     # writes public/downloads/leftfootlabs-keystone-cable-clip.stl and -keystone-blank.stl
```

## Docker

```bash
docker compose up -d --build
```

Backend on :3002 (volume-backed SQLite at `/data`), frontend on :8080
served via nginx, proxying `/api` to the backend container.

## Deployment

Deployed by Ansible (`rack_planner_deploy.yml`) to a dedicated unprivileged
LXC on Dega (`10.10.20.56`, VLAN 20), tunneled to `planner.leftfootlabs.com`
through its own Cloudflare tunnel. A failed build rolls back to the
previous commit and marks the run failed.

## License

Free for noncommercial use. The code and the printable parts have separate
licenses:

- **Code:** [PolyForm Noncommercial 1.0.0](LICENSE.md)
- **Printable parts** (the STLs in `frontend/public/downloads/`, and the
  faceplates and panels the planner generates):
  [CC BY-NC-SA 4.0](frontend/public/downloads/LICENSE.txt), with two extra
  permissions. A print shop may charge to print a copy for someone who asked
  for it, and a business may use the parts in its own racks.

To ask about selling or any other use, reach out through
[michaelrooney.dev](https://michaelrooney.dev).
