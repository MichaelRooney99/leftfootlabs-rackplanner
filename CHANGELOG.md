# Changelog

## 2026-12-31 — The Network Planner, and one bar for both

### Summary
This repo now holds two planners. The new one draws a network, sets its VLANs and
addresses, and points out what doesn't agree. Both have the same bar at the top, so
you can move between them.

### Added
- **Network Planner** in `network/`, for `planner.leftfootlabs.com/network/`. It has its
  own README, tests and deploy.
- A bar at the top of the Rack Planner, with links to leftfootLabs and the Network
  Planner.

### Changed
- The Rack Planner's tabs, buttons, fields and cards look like the Network Planner's:
  rounded corners, solid buttons, and white for the current tab.

## 2026-12-27 — Drives and fans

### Summary
A new Components category: bare 2.5-inch and 3.5-inch drives on printed plates,
and 40mm fans in a panel. They're listed by size, since drives and fans of a size
share the same screw holes whoever made them.

### Added
- **2.5-inch drives,** alone or stacked up to four high in 1U. Every drive gets
  the same printed plate. Tabs line each plate up with the one below, and M3 hex
  standoffs hold them together. Two stacks fit side by side in a 175mm tray.
- **3.5-inch drives,** front to back on their own plate in the 200mm tray, with
  room for a 2.5-inch stack beside one.
- Drive screws go in the sides, through slots that are open at the top: a drive
  drops in with its screws started, and a recess holds each head once it's tight.
- **40mm fan mount** for a panel, with a guard. A panel fits four.
- Drives count toward the rack's watts. Their plates and hardware are on the print
  list, the Filament page and the 3D preview.
- `npm run generate:drives` writes the drive plates' STLs.

### Changed
- "Deselect all" in the Catalog clears devices only, and leaves drives alone.

### Fixed
- The seed's cleanup of unused manufacturers stopped working once any device had
  no manufacturer.

### Investigated
- A drive stack with separate base, sled and top parts. One plate printed for each
  drive does the same job with one file.
- A footprint as the fan's guard. It was hard to make out and blocked more air than
  the plain one.

## 2026-12-27 — A first visit that explains itself

### Summary
Someone arriving with an empty rack now sees what the planner is for, and can
load an example to look around in.

### Added
- **Welcome** on the Build page: what the planner does, a button that loads an
  example rack, and a link to pick your own devices. It goes away once there's a
  rack.
- **Example rack:** 5U, with a bit of everything: two mini PCs, a switch with a
  cable pass-through, a patch panel with room to grow, and three small boards.
- A page description for search results and link previews.

## 2026-12-26 — Racks that survive a refresh, and a Filament page

### Summary
The rack being built is kept in the browser, the planner says how much filament
and print time it takes, and Cabling has pass-throughs and a blank. A shared
layout can be copied and edited.

### Added
- **Saved rack:** the layout, its name and its size come back after a refresh or
  a closed tab. Clear rack starts over, and can be undone until something new is
  placed.
- **Filament page,** with a card on the Build page: weight, print time and cost
  for every printed part. Parts already printed can be ticked off. Changing a
  faceplate's layout unticks it, since it's a new plate.
- PETG is recommended on the Filament page and the print list. PLA can soften
  against gear that runs warm. The Filament page also names the printer its
  numbers are for, a Bambu Lab A1.
- **Three cable pass-throughs,** windows in a faceplate or panel, so cables can
  run front to back: open, a clip for a bundle with thick-cable slots beside it,
  and combs that keep cables apart. Each is 37mm wide.
- **Keystone blank:** a snap-in cover for an opening nothing uses, with the
  footprint on its face. It has its own STL.
- **Edit a copy** on a shared layout puts it on the Build page. If a rack is
  already there, it can be brought back until the copy is changed.
- A copy button beside the link Save & Share makes.

### Changed
- Cabling parts have shorter names and a line saying what each is for. The
  keystone clips and the pass-through clip were easy to mix up.
- The tray downloads are only on the print list. The links under each tray on
  the Build page said the same thing twice.
- On a phone, the Build page's two cards sit side by side and the tabs are
  closer together.

### Investigated
- **Window sizes, from test prints:** 52mm was too big, so they're 37mm, the
  width of five thick slots. Thick cables hold best with a 4.75mm neck (4.5 and
  5.0 were tried beside it). A clip as deep as the snap-in one isn't needed; at
  5mm, flush with the plate, it holds as well.
- **Cutting a window's curves straight from the plate** left tiny open edges in
  the STL. Each window is drawn as a finished block and stitched in instead.
- **Estimating from three slices alone** would have meant guessing at the other
  16 fixed parts. A second slicer, matched to those three, sliced all of them
  instead. A test fails if a part's STL changes without being sliced again.

## 2026-12-26 — Licenses

### Summary
The code and the printable parts have licenses now. Both are free for
noncommercial use.

### Added
- **Code:** PolyForm Noncommercial 1.0.0, in `LICENSE.md`.
- **Parts:** CC BY-NC-SA 4.0, served beside the STLs. It covers generated
  faceplates and panels too. Two extra permissions: a print shop may charge to
  print a copy for someone who asked for it, and a business may use the parts
  in its own racks. Neither allows reselling.
- A short license note on the Build page, under the shelves and the print list.

### Investigated
- The turned keystone openings (below) passed a test print: Ethernet and HDMI
  jacks go in latch up with the port clear, and so does the cable clip.

## 2026-12-25 — Panels, cable clips, and a preview that shows every part

### Summary
The planner makes a flat panel and a cable clip, and the 3D preview shows where
each printed part goes. Keystone openings were upside down and are fixed.

### Added
- **Panel:** a flat 1U part that bolts to the posts, front or back. A patch
  panel with keystones, a blank cover without. It takes no devices.
- **Cable clips** that snap into a keystone opening, single or as a stacked
  pair. The plate is cut the same as for a jack.
- **Preview:** cable clips in place, and carrier plates on a see-through tray
  with a screw at each foothold that needs an insert. Front and Back buttons.
- **Cabling** is a category to pick in the Catalog. It starts with the jacks.
- "Top" in the nav on long pages. Pressing the page you're on does the same.

### Changed
- The faceplate download is the first line of the print list. The big Download
  STL button is gone, since it read as "download everything".
- Catalog categories start folded.

### Fixed
- **Keystone openings are turned 180 degrees**, so jacks go in latch up. Plates
  printed before this still work latch down.
- An item too wide for the space left could still be placed. It's refused now.
- Picking up a part could start it closer to its neighbor than the minimum gap.

## 2026-12-24 (night) — A color for each category, and a UPS drawing

### Summary
PCs, switches, routers, SBCs and everything else each have a color now, and
it means the same thing on every page. The UPS section has a drawing beside
its numbers.

### Added
- **UPS drawing:** how full the suggested UPS would be on a normal day and at
  the full estimate, with a line at half load, and one battery outlet for
  each device. It moves with the typical-load slider. On narrow screens it
  sits below the numbers.
- **Category colors** on placed devices, the parts list, the Catalog's
  category headings and the Power page. Keystones keep amber. Red stays
  reserved for "this won't fit".
- A category legend under the Power page's bar.

### Changed
- The Power page's bar is colored by category and grouped by it, so blue
  means PC there too. Every device gets its own segment; the gray "Other"
  is gone.
- Placed devices are drawn nearly solid instead of half see-through.

### Investigated
- Any two categories can sit side by side on a shelf, so every pair of colors
  was checked for color-blind readers. The bar's old eight colors were only
  checked against their neighbors, and several pairs were too close.

## 2026-12-24 (evening) — UPS sizing on the Power page, and a nav bar that stays put

### Summary
The Power page now helps size a UPS for a clean shutdown and shows how long
one real UPS held similar loads. The Build / Catalog / Power bar stays at the
top of the screen.

### Added
- **UPS sizing.** The suggested watts are twice the rack's busiest draw (the
  estimate plus 15%), so the battery is at half load or less. The battery
  outlet count is one for each device that draws power.
- **What to check before buying:** watts and not VA, battery outlets and not
  surge-only, room for the network switch, a data port that works with
  Network UPS Tools (NUT), and how to test it. Links NUT's hardware list; no
  models are recommended.
- **Runtime table** for the typical load and the full estimate, from battery
  tests on one CyberPower SX950U. It names the charge each test stopped at,
  and says "at least" or "under" when a draw is outside what was tested.
- `GET /api/power/runtime?watts=`, so an unsaved rack can use the measured
  data without a copy of it in the browser.

### Changed
- The nav bar sticks to the top while scrolling. The Build page's parts list
  and keyboard focus stop below it.
- Each page keeps its own scroll position, so going back to Build returns to
  the same spot.
- The faceplate note and README no longer say to turn supports on. The 45°
  slope under the tabs printed clean without them.

### Investigated
- **Why 15%.** Six real PCs under a full stress test drew 114% of their
  estimate.
- **Why half load.** The heaviest battery test ran at 47%: 2.5 minutes used
  about a third of the charge. Nothing heavier has been measured.

## 2026-12-24 (afternoon) — Faceplate tabs drawn in whole layers

### Summary
The extra thickness on the back of a faceplate's tabs is now 0.4mm, exactly
two 0.2mm layers, instead of 0.3mm. Any faceplate downloaded before this can
print tighter on one side than the other and is worth regenerating.

### Changed
- `FACEPLATE_TAB_BACK_FILL` is two layers of the new `FACEPLATE_LAYER_HEIGHT`
  (0.2mm), the same from top to bottom.
- The Build page and README say to print faceplates in 0.2mm layers.

### Fixed
- **Uneven fit.** Faceplates print face down, so their backs are built in
  whole layers, and 0.3mm is one and a half. One plate measured 5.1mm on the
  left tab and up to 5.3mm on the right: loose on one side, snug on the
  other. A 0.4mm plate measured 5.2mm everywhere and stayed flat bolted in.

### Investigated
- **Thinner at the bottom, thicker at the top.** Two end pieces had one layer
  all the way down and a second on the top 5mm or 12mm. Both snapped over the
  top of the tray's lip and damaged it. A third, two layers all the way,
  slid in easily and sat snug.
- **Older trays.** That third piece takes a little more force in a tray
  printed before the stiffer front.

## 2026-12-24 — A stiffer front on the leftfootLabs tray

### Summary
The tray's front edge was printing with an arch, which tipped the walls out
and changed how the faceplate fit from one print to the next. All four tray
depths now have a stiffer front. Faceplates still fit any tray.

### Added
- **A low beam across the tray**, 4mm deep and 2.5mm tall, just behind the
  faceplate. It sits below the tops of the mounting bosses, so nothing rests
  on it. It adds about 4g of filament.

### Changed
- The fillet along the inside foot of each side wall is 3mm, up from 1.5mm.
- The outer bottom edges are square again. The chamfer added on 12-22 cut
  how much of the ears touched the bed, and that tray arched the most.
- All four tray STLs regenerated.

### Fixed
- `validate.test.ts` had been overwritten with a copy of the faceplate
  tests since 12-17. Its 17 layout-checking tests are back, and all pass.

### Investigated
- **Printed in black PETG, 125mm deep.** The front arched about 0.6mm at the
  center and 0.3mm under the slots. The tray before it, in white, measured
  about 0.9mm and 0.5mm. An older black tray without the beam also measured
  about 0.6mm at the center, so some of the difference may be the filament.
- **Faceplate fit.** Plates with 0.3mm and 0.4mm of extra tab thickness both
  hold once this tray is bolted in. On the white tray, a 0.3mm test piece had
  to be forced.
- Thickening the tabs only toward the top, with the plate's ends trimmed, was
  too loose. Not used.

## 2026-12-23 (late night) — Electric bill on the Power page

### Summary
The Power page now estimates what the rack adds to the electric bill, a
month and a year.

### Added
- **Typical load slider**, 10% to 100% of the estimated watts. It starts at
  40%: a real six-PC rack, read from its UPS on normal days, ran at 36–41%
  of the planner's estimate for those PCs.
- **Price per kWh**, in cents. It starts at 18, about the 2026 US average
  for homes. A blank or impossible price asks for a new one and shows no
  bill.
- Both are saved in the browser.
- `frontend/src/lib/electricBill.ts` (the math and saved settings, with
  tests) and `frontend/src/components/ElectricBill.tsx`.

### Investigated
- The same rack under a full stress test drew about 114% of the estimate
  for its PCs, so the watts total isn't a hard maximum. UPS sizing will
  need headroom on top of it.

## 2026-12-23 (night) — Estimated watts and the Power page

### Summary
The Build page now shows what the rack could draw, updating as things are
placed. Clicking it opens a new Power page with the breakdown.

### Added
- **Estimated watts card** in the space beside "Build a rack".
- **Power page**, next to Catalog: the total, one stacked bar split by
  device, and a table with each device's quantity, watts and share. The
  table is the bar's legend and has every number, so nothing depends on
  color or hovering.
- `frontend/src/lib/power.ts`: the sum, the lines and the bar's segments,
  with tests. Repeats of a device share a line. It's the same sum
  `GET /api/layouts/:id/power` does for a saved layout.
- Eight chart colors, checked on this background for color-blind readers.
  With more than eight kinds of device, the smallest share a gray "Other".
- The page says what the numbers are: closer to a maximum than an average,
  and without PoE.

### Changed
- README: the Power page; the catalog tree is off the to-do list.

### Investigated
- A pie chart: hard to compare past five or six slices, so one bar.

## 2026-12-23 (evening) — Catalog: selected counts and Deselect all

### Summary
The Catalog now shows how many devices you've ticked in each category, and
one button unticks them all, with an Undo.

### Added
- **Selected count**: "(2)" in amber after a category's total, on the jump
  links and the category headings, only when something in it is ticked.
  Screen readers hear "2 selected". During a search it counts the devices
  shown, like the total beside it.
- **Deselect all**: unticks every device in the catalog, including any a
  search is hiding, so its label carries the full number. Tray picks stay:
  clearing those would put all four depths back on the Build page.
  Anything already placed in the rack stays placed.
- **Undo**: brings back what was cleared and keeps anything ticked since.
  Lasts until the page is reloaded.
- Keyboard focus moves to Undo after a clear, and back to Deselect all
  after an undo, since the button just pressed goes away.
- Tests for the count and the undo.

### Changed
- README: names the switch and router categories, and the new controls.

## 2026-12-23 — Snugger faceplate tabs

### Summary
Printed with the wedge, the faceplate went in cleanly but rocked front to
back in the tray's 2.5mm slots. Shimmed with paper, the slots took 0.45mm
(snug) to 0.54mm (tight) behind the tabs. A 0.4mm thicker tab stopped the
rock but went in a little too tight, so the tabs are now 0.3mm thicker,
all of it on their backs. The tray doesn't change.

### Changed
- `FACEPLATE_TAB_BACK_FILL` (0.3mm): each tab's back stands 0.3mm proud of
  the plate's back. The tab's front, the wedge, the key and the plate body
  stay where they were.
- The plate prints about 0.2mm thin (4.8mm measured against 5), so drawn,
  the filled tab reaches 0.05mm past the slot's back wall
  (`TAB_BACK_OVERHANG`). The assembled tray-and-plate check allows exactly
  that band and nothing else: slid forward by the overhang, the plate
  clears the tray.
- The wedges are exact triangular prisms instead of the hull of two thin
  boxes, and the chamfer along the front face's body edge runs the full
  width like the one along the keys. Together these stop an unclosed
  sliver triangle the booleans left at some tab depths (0.3 and 0.4mm of
  fill among them). The longer chamfer trims each wedge's front corner by
  a 0.02mm³ sliver.
- Tests: the thicker tab and untouched body, 0.2mm of drawn play, the
  overhang band in the assembly, and the plate's 5.3mm overall depth.

### Fixed
- The faceplate could export with three open edges for some tab depths;
  checked watertight from 0.2 to 0.6mm of fill.

### Investigated
- Caliper readings of the slot itself (1.7–1.8mm) didn't fit a 2mm tab
  that rocks in it; the jaw tips catch the slot's edge. Paper shims behind
  the seated tab measured the real play instead.
- The gap beside the keys is wider at the top than drawn: 2.0mm in total
  against 1.0mm, with the tray bolted in, while the bottom is snug and the
  plate measures about 217mm as drawn. The tray's side walls lean out
  toward the top. Likely cause: the floor shrinks as it cools and pulls
  the walls' feet in, and nothing ties their tops together. The ears'
  slotted holes have room to correct it: with the plate seated, squeezing
  the wall tops in while tightening the top bolts brought the gap to
  0.9mm, about as drawn. No geometry change.
- The 0.4mm plate's bottom strip bowed up in the middle when squeezed that
  way. To recheck on the 0.3mm plate, which sits looser at the bottom.
- Crush ribs on the tab backs were the alternative. Held back for if the
  0.3mm fill is still off or the fit varies between prints.
- The slight stringing under each tab's outer 1.5mm (the part the wedge
  doesn't reach) sits inside the slot and doesn't get in the way, so
  that's left for now. Supports on the plate only clean it up if wanted.

## 2026-12-23 — Catalog: 53 more devices; switches and routers split

### Summary
The Catalog grows from 45 placeable devices to 98, drawn from three lists
of commonly racked 10-inch gear and filtered to what fits a 1U tray
(203mm face, 192mm deep, 38.7mm tall) with a spec sheet behind it.
"Network devices" was getting long, so it is now two sections: Switches,
and Routers & firewalls.

### Added
- **PCs (34)**: Lenovo ThinkCentre M710q, M910q, M75q, M70q Gen 2/3/4/6,
  M75q Gen 5, M90q Gen 2/3/4/5; ThinkStation P330/P340/P350/P360 Tiny.
  Dell OptiPlex 3060, 3080, 3090, 5050, 7050, 7060, 7010 Micro, Micro
  7020, Micro Plus 7020; Wyse 5070. HP EliteDesk 800 G3 and 705 G4 (35W)
  Desktop Mini, Elite Mini 800 G9, ProDesk 600 G6 and 405 G6 Desktop
  Mini. ASUS NUC 12 Pro (slim), GEEKOM A8, ZOTAC ZBOX edge MI672.
- **Switches (12)**: NETGEAR GS108, GS108Tv3; TP-Link TL-SG108, TL-SG105,
  TL-SG108S-M2, TL-SG105S-M2; D-Link DGS-1100-08V2; Cisco CBS110-5T-D,
  CBS110-8T-D; QNAP QSW-1105-5T; Zyxel GS1200-5, GS1200-8.
- **Routers & firewalls (6)**: TP-Link Omada ER605, Ubiquiti UniFi
  Express, MikroTik hEX refresh, Firewalla Gold SE, GL.iNet Brume 2,
  Netgate 1100.
- **Miscellaneous (1)**: TP-Link Omada OC200 controller.
- New makers: Cisco, D-Link, GEEKOM, GL.iNet, Netgate, ZOTAC, Zyxel.
- Tests: the category migration, the new category order and search, the
  ThinkStation and Wyse dimensions turned flat.

### Changed
- Device categories: `network` becomes `switch`, and a new `router`
  (Routers & firewalls) holds the UniFi gateways, EdgeRouter X, hEX S and
  Firewalla Gold Plus. The devices table is rebuilt once to change its
  category check; ids don't change, so saved layouts still load.
- The Catalog search hint suggests "switches, firewalls".

### Investigated
- Left out for size: anything 39mm or taller (Protectli FW4C, Aruba
  1830, MikroTik CRS310/CSS610, Netgate 2100, most NUC-style mini PCs),
  wider than 203mm (TP-Link TL-SG108-M2/TL-SG105-M2, UniFi Flex 2.5G 8,
  MikroTik RB5009, FortiGate 40F/60F, Firewalla Gold Pro), or deeper
  than 192mm (Mac mini M1/M2).
- Left out for now, numbers not settled: NETGEAR GS305P and GS308EP/EPP
  (no power figure without PoE), UniFi Flex and Flex XG (which face has
  the ports), ZimaBlade (same), MikroTik CRS304 (dimensions only in a
  drawing), Lenovo M625q (processor wattage), Dell 5060/5070 Micro (one
  source each), and the budget 2.5G/10G brands with no maker spec sheet
  (Horaco, Keeplink, Hasivo, MokerLink).

## 2026-12-22 — Faceplate fit, supportless tabs, tray print quality

### Summary
The first keyed tray and faceplate bound where the key sits and cracked
the tray's corner coming out. The slots are wider, the key smaller with
more clearance, the corner keeps its flange, and a 45° wedge under each
tab lets the faceplate print face down without supports. Wall vents are
pointed, the insert lead-ins are big enough to print, and four small
shaping changes target print quality: roofed ear slots, chamfered bottom
edges, fillets inside the wall feet and chamfered faceplate front edges.

### Changed
- **Slots** 2.5mm front to back (were 2.3): printed slots measured 1.9 to
  2.1mm. The retaining lip behind is 0.1mm thinner, so it still ends 7.95mm
  back and the grid doesn't move.
- **Key** reaches 3mm past the face (was 4.5, into the slot's full depth)
  with 0.5mm clearance below and at its tip (was 0.3). The tray's key cut
  stops 0.5mm past it, leaving 3.5mm of flange in front of the slot's outer
  end, which ties the wall to the front where the corner cracked.
- **Wall vents** pointed at both ends (45°), so their tops print without a
  bridge.
- **Insert lead-ins** Ø4.9 × 0.4mm (were Ø4.7 × 0.25, too fine to print).
- **Ear slots** get a 45° roof over their round tops, capped 1mm above
  them (a 3.1mm flat bridge), so the top slot stays 1.8mm below the tray's
  top edge. The ears print standing, and the round tops sagged.
- All four tray STLs regenerated. Older faceplates still fit the new trays.

### Added
- **Wedge**: a 45° fill under each faceplate tab, front to tab, the full
  height. Printed face down, only the tab's last 1.5mm overhangs (it hung
  4.5mm over air, on supports whose rough side made one tab 2.2mm thick).
  The tray's flanges are cut to match at 45°, 0.25mm clear.
- **Bottom chamfer**: 0.5mm at 45° along the tray's outer bottom edges
  (front, back, side walls, ears), taking out the first layer's flare.
- **Wall fillets**: a 1.5mm 45° fillet along the inside foot of each side
  wall, from the retaining lip to the back, where flexing stresses gather.
- **Faceplate front chamfer**: 0.5mm at 45° along the front face's top and
  bottom edges (the face that prints on the bed).
- Tests: the wedge and its cut, the narrower key and the kept flange,
  pointed vents, the new lead-in, the ear roofs, both chamfers and the
  fillets; the assembled faceplate still seats with
  no overlap in all four depths and still won't go in upside down.

### Investigated
- **Printing the faceplate back face down**: would put the tabs on the bed,
  but keystone cages stand 5mm proud of the back, so the plate would sit
  on them in the air. Not used.

## 2026-12-22 (overnight) — Orange Pi 89mm boards and older Raspberry Pis

### Summary
Seven more boards: Orange Pi's 4 Pro, 5 Pro, 5 Max and 5 Ultra on one new
plate, and the Raspberry Pi 1 Model B+, 2 Model B and 3 Model B on the Pi
plate. Built overnight for review: the open questions are listed below.

### Added
- **Orange Pi 89mm layout** (`orange-pi-89`): Orange Pi's PCB drawings
  for all four put a Raspberry Pi's holes (58 × 49mm) exactly where a Pi
  has them from the port end (23.5mm back, 3.5mm in from the left), on a
  board 89mm long. 10mm standoffs for the M.2 drive each has underneath,
  5.6mm across. Plate 12.6g; stand-in 14.1g (the 4 Pro's ports).
- **Orange Pi 4 Pro**: holes and ports from Orange Pi's drawing, heights
  from a community model that matches it (16.44 above, 2.91 below). 15W
  (5V/3A supply), 58g.
- **Orange Pi 5 Pro, 5 Max, 5 Ultra**: holes and port positions from
  Orange Pi's drawings (the 5 Max and 5 Ultra share one: 57mm wide, the
  same ports). No usable model, so no heights, and the port cluster's
  height is the family envelope: up to 18.04mm (the 4 Pro's USB stacks),
  down to -2.6 (the Orange Pi 5's overhanging RJ45). 25W each (5V/5A).
- **Raspberry Pi 1 Model B+, 2 Model B, 3 Model B**: Raspberry Pi says the
  3B+ keeps the 2B's and 3B's footprint (and the 3B the B+'s), so they
  take the 3B+'s ports. No heights. 9, 9 and 12.5W (recommended supplies).

### Investigated
- The Orange Pi 5 Pro model ("usuar", 2024) is sparse and off-size (57.8
  × 90.3mm, missing the USB ports): not used. The 5 Ultra model (one
  community model, also as STL and OBJ) is simplified blocks whose USB
  stacks stand about 1.5mm lower than the 4 Pro's real ones: used only
  to confirm the drawing's port positions. The "Orange Pi 4" STEP is the
  4 Pro (its PCB is named OrangePi4pro, 89 × 56mm).
- Not built: the Orange Pi 4 LTS (no board model, only a community case)
  and the 3 LTS (one community model, holes 79 × 50mm, no Orange Pi
  drawing). The 4A and 3B V2.1 have drawings in the same family but no
  model yet.

## 2026-12-21 — Boards go live

### Summary
The M2.5 insert test passed, so all 28 boards are approved and listed in
the Catalog. The test also set the screw length for thin boards and a
minimum standoff size for inserts.

### Changed
- **Boards approved**: `BOARDS_STATUS` is now "approved". The pending flag
  (`RACKPLANNER_SHOW_PENDING_BOARDS`) stays in place for future boards.
- **Print list**: the M2.5 inserts are named by size (M2.5 × 3.5 × 4mm).
  Boards thinner than 1.2mm (the LattePanda IOTA and V1, 1.0mm) get
  M2.5 × 5mm screws; a 6mm screw would pass 5mm into a 4.8mm pilot and
  bottom out before clamping. Everything else keeps M2.5 × 6mm.
- Tests about devices that sit on the tray itself now leave the boards
  out explicitly, instead of relying on boards being hidden.

### Added
- A test that every standoff taking an insert is at least 5.6mm across.

### Investigated
- **M2.5 insert coupon** (PETG; inserts 3.5mm across, 4mm long): pilots
  of 3.0, 3.1, 3.2 and 3.3mm in 5.6mm standoffs, and 3.2mm in 5.0 and
  6.4mm standoffs. 3.0 distorted the standoff's top; 3.1 drew the
  standoff in around the insert; 3.2 drew it in only about 0.1mm; 3.3
  let the insert slip in too easily and sink below the top. **3.2 stays.**
  The 5.0mm standoff deformed (0.75mm of wall), which no insert standoff
  uses. An M2.5 × 6 screw through a 1.3mm board didn't bottom out.

## 2026-12-20 (evening) — Keyed faceplate and insert lead-ins

### Summary
The faceplate now only goes into the tray one way up, and each grid
boss's insert hole gets a shallow lead-in. Both come from a fit test where
a faceplate went in upside down.

### Added
- **Faceplate key**: the top 5mm of the tray's flange in front of each
  slot is cut away, and the faceplate carries that block instead, in
  front of each tab (4.7mm tall, the fit clearance short of the cut).
  Upside down, the keys meet the flanges and the plate can't drop in.
- **Insert lead-ins**: every grid boss's pilot hole opens to a Ø4.7 ×
  0.25mm lead-in at the top (0.1mm wider all round), to start the insert
  straight and take the plastic it pushes up, so the inserts stand proud
  by less varying amounts. The boss stays Ø9.

### Changed
- All four tray STLs regenerated. Faceplates made before the key still fit
  the new trays; new, keyed faceplates don't fit trays printed before
  this change.

## 2026-12-20 — LattePanda IOTA, V1, 2 Alpha, 2 Delta, Sigma and Sigma 2

### Summary
Six more LattePanda boards on three shared plates, from LattePanda's own
3D models and KiCad footprints: the IOTA and the original V1 on one, the
2 Alpha and 2 Delta on another, the Sigma and Sigma 2 on a third. All
seeded pending.

### Added
- **LattePanda IOTA / V1 layout** (`lattepanda-iota`): 88 × 70 × 1.0mm,
  corners 1.5mm round, Ø3.3 holes 63 × 81mm apart, 3.5mm in (LattePanda's
  IOTA and V1 models and its KiCad footprint agree; LattePanda says the
  IOTA keeps the V1's connector positions). 10mm standoffs, 6.4mm across
  with M2.5 inserts. Plate 15.1g, three slots; stand-in 11.2g (the IOTA's
  ports).
- **LattePanda 2 Alpha / 2 Delta layout** (`lattepanda-alpha`): 115 × 78 ×
  1.2mm, corners 3mm round, Ø3.2 holes 71 × 108mm apart, 3.5mm in (one
  KiCad footprint for both; both models agree). The RJ45's notch, 15 ×
  10.4mm, as on the 3 Delta. 10mm standoffs, 5.6mm across (an M.2 socket
  3.22mm from a hole). Plate 20.5g, four slots; stand-in 16.2g (the
  Alpha's ports).
- **LattePanda IOTA** (pending): RJ45 end to the front (LEDs, TF card,
  audio, USB-C power, RJ45), USB stack, USB-A and HDMI out the back; parts
  15.57mm above, 4.09 below; 15W, LattePanda's full-load figure.
- **LattePanda V1** (pending): RJ45 end to the front (micro-USB, audio,
  RJ45); parts 16.56mm above, 3.91 below; 6W, LattePanda's full-load
  figure.
- **LattePanda 2 Alpha** (pending): RJ45/HDMI end to the front (USB-C,
  audio, RJ45, HDMI), three USB-A out the back; parts 9.47mm above, 3.93
  below; 36W, the supply LattePanda specifies.
- **LattePanda 2 Delta** (pending): the same end to the front (USB-C,
  RJ45, HDMI); parts 8.49mm above, 4.78 below; 24W, the supply LattePanda
  specifies. Both need the 150mm tray (125.5mm on the tray).
- **LattePanda Sigma / Sigma 2 layout** (`lattepanda-sigma`): 146.07 ×
  101.62 × 1.6mm, corners 2mm round, a 10.5 × 2mm notch in the back edge.
  Ø3.5 holes, deliberately off-square (both models and LattePanda's metal
  plate drawing agree). 10mm standoffs, 5.6mm across (0.39mm inside the
  port edge at the nearest hole). Plate 35.6g, three slots; stand-in 38.8g
  (the Sigma 2's ports).
- **LattePanda Sigma** (pending): the RJ45 long side to the front (audio,
  USB stack, two RJ45s, HDMI, USB-C, DC jack, power connector); parts
  22.6mm above (the cooler), 6.64 below (the RJ45s sit down through the
  board); 60W, LattePanda's own full-load test. 112.1mm on the tray, so
  the 125mm tray works.
- **LattePanda Sigma 2** (pending): the same edge to the front; parts
  19.76mm above, 6.0 below; 95W, the burst limit LattePanda's BIOS sets
  on the DC jack (lower on USB-C).

### Investigated
- Some of these models build connectors as bare surface shells, not
  solids; reading only solids dropped the IOTA's USB and HDMI shells and
  the Alpha's RJ45, USB-A and HDMI. Measurements include them.
- The Sigma's cooler reaches 3.53mm past the port edge and 1.04mm past
  the right side. Its opening is cut to the 1mm past the side that every
  board's ports may use, which still clears the cooler by 0.42mm. Behind
  the board, the cooler reaches 10.3mm into the rear allowance.
- The Sigma 2's draw depends on its supply: its BIOS scales the power
  limits to how it's powered. Reviews put idle at 4.5-5.2W and peaks
  anywhere from 38 to 79W; the 95W DC-jack burst limit is the one figure
  from LattePanda itself.

## 2026-12-19 (late night, 4) — ROCK 5B and 5B+

### Summary
The Radxa ROCK 5B and 5B+ share one layout and plate (same holes, same
port edge), each with its own catalog entry (pending), from Radxa's own
models.

### Added
- **ROCK 5B layout** (`radxa-rock-5b`): 100.2 × 74.24 × 1.6mm, corners
  3mm round; holes 93.15 × 49.0mm apart, 3.5mm in from the sides and back,
  21.67mm back from the port edge: the same in Radxa's 5B v1.42 and v1.46
  models, its v1.3 drawing, and (21.64) its 5B+ v1.2 model. 10mm
  standoffs, 5.6mm across with M2.5 inserts. Plate 17.7g, two slots;
  stand-in 21.8g, with the 5B's ports.
- **Radxa ROCK 5B** (pending): ports along one long edge (audio, USB-C,
  two HDMI, two USB stacks, RJ45); parts 16.6mm above, 5.72mm below; 30W,
  the supply Radxa specifies.
- **Radxa ROCK 5B+** (pending): the same plate; parts 16.45mm above,
  3.93mm below; its RJ45 drops 2.11mm below the board where it overhangs;
  40W, the supply Radxa specifies.

### Investigated
- Earlier research put the 5B's holes about 19.4mm back from the port
  edge, from a community mount. Radxa's models give 21.67mm.

## 2026-12-19 (late night, 3) — Orange Pi 5 Plus

### Summary
The Orange Pi 5 Plus gets its layout, plate, stand-in and catalog entry
(pending), from Orange Pi's own model.

### Added
- **Orange Pi 5 Plus layout** (`orange-pi-5-plus`): 100 × 75 × 1.6mm,
  corners 1.5mm round, a 0.8mm notch in the back edge. Ø3.2 holes
  87.08 × 49.21mm apart, set inboard (19.63mm back from the port edge,
  9.81 and 3.11mm in from the sides), matching two community cases.
  10mm standoffs for the M.2 2280 SSD underneath, 5.6mm across with M2.5
  inserts. Plate 18.3g, two slots; stand-in 22.0g.
- **Orange Pi 5 Plus** in the catalog data (pending): ports along one long
  edge (a USB stack, three HDMI, the dual RJ45, a USB-C), the rest at the
  back, no cable room at the sides; parts 16.45mm above and 6.39mm below;
  the RJ45 pair drops 1.75mm below the board where it overhangs. 20W, the
  5V/4A supply.

## 2026-12-19 (late night, 2) — Orange Pi 5

### Summary
The Orange Pi 5 gets its layout, plate, stand-in and catalog entry
(pending), from Orange Pi's own model.

### Added
- **Orange Pi 5 layout** (`orange-pi-5`): 100 × 61.8 × 1.2mm, corners
  1.27mm round, Ø2.9 holes 55.89 × 93.86mm apart, about 3mm in (matching
  three community designs to 0.15mm). 10mm standoffs for the M.2 drive
  underneath, 5.6mm across with M2.5 inserts. Plate 14.8g, three slots;
  stand-in 12.9g.
- **Orange Pi 5** in the catalog data (pending): ports out of the RJ45/USB
  end (USB 3.0, RJ45, stacked USB 2.0), USB-C, HDMI and audio on the left
  side; parts 16.21mm above and 4.9mm below; the RJ45 drops 2.6mm below
  the board where it overhangs the edge. 46g; 20W, the 5V/4A supply.

## 2026-12-19 (late night) — Orange Pi Zero 3

### Summary
The Orange Pi Zero 3 gets its layout, plate, stand-in and catalog entry
(pending), all from Orange Pi's own model and PCB artwork.

### Added
- **Orange Pi Zero 3 layout** (`orange-pi-zero-3`): 55 × 50.2 × 1.2mm,
  corners 2mm round, Ø3 holes 49.9 × 45.1mm apart, 2.55mm in from every
  edge (Orange Pi's model; its PCB artwork's pads agree to 0.06mm). 5mm
  standoffs, 5.6mm across with M2.5 inserts; with the holes so near the
  edge they reach 0.25mm past it. Plate 7.1g, two slots; stand-in 6.9g.
- **Orange Pi Zero 3** in the catalog data (pending): ports along one
  55mm edge (USB-C, micro-HDMI, USB-A, RJ45), no cable room at the sides,
  parts 13.7mm above and 2.57mm below; 15W, the 5V/3A supply.

### Investigated
- Earlier research had the Zero 3 at 56.1 × 51.2mm: that was the model's
  PCB part with its small outside tabs. The outline itself is 55 × 50.2.
- Orange Pi's 89mm boards (5 Pro, 5 Max, 5 Ultra, 4A, 3B V2.1) share the
  Pi's holes from the port edge (58 × 49mm, 23.5mm back) and the Pi's
  port layout; most have M.2 underneath. Parked until models with heights
  turn up.

## 2026-12-19 (night) — LattePanda 3 Delta

### Summary
The LattePanda 3 Delta gets its layout, plate, stand-in and catalog entry
(pending). Its M.2 sockets sit too close to the holes for inserts, so its
standoffs take self-tapping M3 screws. It needs the 150mm tray or deeper.

### Added
- **Self-tapping standoffs.** A standoff layout can give its standoffs a
  plain pilot the whole standoff deep, and name the screw that cuts its
  own thread in it, where the parts under the board leave no room for an
  insert's wall. The print list shows that screw instead of M2.5 inserts
  and screws.
- **LattePanda 3 Delta layout** (`lattepanda-3-delta`), from LattePanda's
  own model: 125 × 78 × 1.2mm, Ø3.2 holes 118 × 71mm apart, 3.5mm in from
  every edge, matching its Eagle library and a community case. 10mm
  standoffs, 5mm across with Ø2.5 pilots: the M.2 sockets come within
  2.85 and 3.3mm of the back holes' centres and a B-key card within 2.76.
  M3 × 8mm button heads. Plate 22.3g; stand-in 17.8g, with the RJ45's
  notch in its port edge.
- **LattePanda 3 Delta** in the catalog data (pending), LattePanda as a
  manufacturer: ports out of the RJ45/HDMI end (USB-C, audio, RJ45, HDMI),
  USB-A out the back, no cable room at the sides. The cooler's posts
  stand 11.65mm above the board and the M.2 screws 5.7mm below it; the
  RJ45 sinks 1.69mm below the board. 18.2W: Tom's Hardware's stress-test
  measurement, as LattePanda publishes none.

### Changed
- **Wattage convention:** where a maker publishes no figure, a published
  full-load measurement now comes before the power supply's rating.

### Investigated
- LattePanda's model has no HDMI or USB-C shells, only their pads. Their
  edges come from a community case's openings (Printables), which agree
  with LattePanda's pads to within 0.7mm and its RJ45 and audio jack to
  within 0.2mm.
- M3 inserts: their Ø4.5 pilot needs a standoff about Ø7 across, which
  would hit the M.2 sockets at three of the four holes. LattePanda's
  community housing uses Ø6 standoffs with plain pilots too.

## 2026-12-19 (evening) — Hardware Under Each Plate

### Summary
The print list now puts each carrier plate's inserts and screws under that
plate, so each board's mounting can be settled on its own. A faceplate
holding an ODROID-N2+ and a Le Potato used to show one pile of hardware.

### Changed
- **Print list:** a carrier plate line for each board (two boards on the
  same layout get a line each), with that plate's hardware listed beneath
  it: 2 M3 inserts and 2 M3 × 6mm screws for the plate, then the board's
  own: M2.5 inserts and screws on standoffs, or the layout's longer screws
  on a heatsink. The separate Hardware list is gone.

### Fixed
- **The N2+'s screw line** read as if the M3 × 12mm screws went into
  inserts. It now says they self-tap into the posts' Ø2.5 pilot holes, no
  inserts.

## 2026-12-19 (afternoon) — ODROID-N2+ on Its Own Heatsink

### Summary
The first board that comes on its own heatsink. The ODROID-N2+'s heatsink
stands on the plate by itself, so its plate has posts instead of
standoffs, and raised strips for the heatsink's rails. Boards stay pending.

### Added
- **A second way to mount a board.** A layout now says how its board
  stands on the plate: on the plate's standoffs (every board so far), or
  on its own heatsink. For a heatsink, the layout's outline is the
  heatsink's, and the plate gets a post under each board hole with a plain
  Ø2.5 pilot instead of an insert, and no stand-in.
- **ODROID-N2+ layout** (`odroid-n2-plus`): the heatsink's 100 × 91mm,
  the 90 × 90mm board 5mm in from each side and 0.5mm back from its front.
  Posts 7.5mm tall, 6mm across, up to the heatsink's base; M3 × 12mm
  button heads replace the board's own screws, going through the board and
  the heatsink's threaded holes and cutting their own thread in the post.
  The rails stand on two 1.5mm strips along the plate's sides.
- **Hardkernel ODROID-N2+** in the catalog data (pending): 6.2W (CPU stress
  at 2.4GHz, Hardkernel's figure); ports along the whole front edge, no
  cable room at the sides; USB stacks 16.15mm above the board.
- **Print list:** a heatsink-mounted board lists its longer M3 screws
  instead of M2.5 inserts and screws.

### Investigated
- **Sources.** The heatsink: Hardkernel's N2_BODY drawing (2020-07-07),
  19mm tall, all eight holes M3 tapped through. The board's holes, ports
  and heights: the SBC Model Framework (hominoids), marked verified there,
  rendered with OpenSCAD and measured; its heatsink matches Hardkernel's
  drawing. The original N2 (25mm heatsink, community models only) is
  parked.
- **Why not M3 inserts in the posts.** The screw is already threaded into
  the heatsink, so an insert below would need its thread to line up with
  the heatsink's to a fraction of the 0.5mm pitch, at four posts at once.
  A plain pilot lets the screw cut a thread that lines up by itself.
- **Why the strips.** The heatsink's fins end 1.0mm above its rails' feet,
  less than an M3 button head (1.65mm), and the plate's own screws sit in
  slots under the fins. On 1.5mm strips the fins clear a head by 0.85mm;
  the strips also keep the rails from sliding sideways. The board sits
  13.5mm above the plate, so its opening's top is held 3mm under the
  faceplate's edge: 1.35mm above the USB stacks, not the usual 2mm.

## 2026-12-19 — La Frite

### Summary
The second proprietary layout: Libre Computer's La Frite, with its own
carrier plate and stand-in. Boards stay pending.

### Added
- **La Frite layout** (`libre-la-frite`): a 56 × 65mm board with its
  Ethernet, HDMI and micro-USB on a short edge facing out and its two
  USB-A ports at the back, so no cable room at the sides. Holes 58 × 49mm
  apart, 3.5mm in from every edge, on 5mm standoffs 5.6mm across. The
  stand-in carries the stepped cutout the Ethernet jack sinks into.
- **Libre Computer La Frite** in the catalog data (pending): 4W full
  load, from Libre's product page (no weight published); GPIO header
  8.6mm above the board, Ethernet jack 3.0mm below it.

### Investigated
- **Hole spacing.** Libre's product page gives 58 × 49mm, "the same as
  the Raspberry Pi 3 Model A+"; Libre's 3D model (PCB V03, 2019-12-28)
  puts Ø2.5 holes 3.2mm in (49.6 × 58.6). Went with the page: it's the
  spacing Libre promises fits A+ cases, and a Ø2.5 hole is too tight for
  an M2.5 screw, which suggests the model isn't exact there. The stand-in's
  holes are Ø2.7.
- **The two middle holes** (one Ø2.5, one Ø1.6, on the left as seen from
  the front) look meant for add-on boards. The plate doesn't use them and
  covers nothing a user would reach them from.
- **Standoff diameter.** A capacitor under the board sits about 3.0mm
  from the centre of one corner hole at the page's spacing (3.4mm at the
  model's), so 6.4 or 6.0mm standoffs could press on it; 5.6mm clears it
  and leaves a 1.2mm wall round the M2.5 insert's pilot.

## 2026-12-18 — The First Proprietary Layout: ODROID-M1S

### Summary
Phase 4 of doc 19 begins. The ODROID-M1S gets its own layout and carrier
plate, built from Hardkernel's mechanical drawing and 3D model, and the
plate generator learns what a board that isn't Pi-shaped needs: taller
standoffs, a notched outline on its stand-in, and slots that make room
for standoffs. Plate screws are now M3 button heads on every plate. Boards
stay pending.

### Added
- **ODROID-M1S layout** (`odroid-m1s`): 90 × 65mm, 1.22mm board, Ø3.3
  holes that don't form a rectangle, and a 13.6 × 7.9mm notch in the port
  edge under the Ethernet jack. Its plate and stand-in are in
  `public/downloads`.
- **Hardkernel ODROID-M1S** in the catalog data (pending): ports along
  the whole long edge (Ethernet, USB-C power, USB 2.0, HDMI, USB 3.0),
  cables right; 3.7W, Hardkernel's highest published figure (boot peak);
  52g with heatsink; heatsink 9.36mm above the board, M.2 socket 5.52mm
  below.
- **Per-layout standoffs:** 5mm or 10mm high (only those two, so every
  stack is one of two sizes) and a diameter of their own. The faceplate
  opening, the backend's height check and the plate all follow the
  layout's height.
- **Notches:** a layout can cut rectangles out of its board's outline,
  and the stand-in follows them. The plate doesn't: what drops through
  the M1S's notch (its Ethernet jack, 1.68mm) is nowhere near a plate
  10mm below.

### Changed
- **Slots make room for standoffs.** In a row where a standoff is in the
  way, the slot takes the longest clear stretch,
  keeping 2.5mm of plate round each standoff. It has to stay at least
  34.7mm long, to be sure of reaching a foothold; a row without such a
  stretch gets no slot, and the plate screws down at the first and last
  rows that have one. On the M1S the front slot is 40.9mm, between two
  standoffs; on the Pi nothing changes (its plate is byte-identical).
- **Plate screws are M3 × 6mm button heads**, on every plate, and the
  print list says so. Their heads sit in the plate's slots under the
  board: 1.65mm against a socket head's 3mm, which leaves the most room
  under the M1S's NVMe drive.

### Investigated
- **Why the M1S needs 10mm standoffs.** Hardkernel's model puts the M.2
  socket 5.52mm under the board, past the 5mm standoffs before any drive
  is fitted. A drive sits in the socket between its contact rows, about
  3.8–4.6mm below the board, its chips to about 6mm (no drive is in the
  model), right over the second row of slots. On 10mm standoffs that's
  about 4mm above the plate: 2.3mm over a button head.
- **The M1S's standoff diameter.** A part under the board sits 3.19mm
  from the centre of the hole at (22.8, 9.9); a 6.4mm standoff reaches
  3.2mm. 6.0mm leaves a 1.4mm wall round the M2.5 insert's pilot.

## 2026-12-17 (late) — Board Openings and the Print List

### Summary
Phase 3 of doc 19: a placed board now gets its opening in the generated
faceplate, and every generated faceplate comes with a print list: the
tray, a carrier plate per board, and the inserts and screws that hold
them. Boards stay pending (local copies only) until a faceplate with a
board opening has been test-printed.

### Added
- Each board's port cluster (`ports_from_mm`, `ports_to_mm`,
  `ports_bottom_mm`, `ports_top_mm`), measured from the same maker's
  models as its heights: the connectors at the board's front edge,
  across the face from the board's centre and up from its underside.
  All 13 are about 52mm wide. The Orange Pi 3B, with no model, gets the
  envelope of all the others.
- Faceplate openings for boards: the port cluster plus 0.5mm all round,
  as for devices, placed past the cable room. A Pi's opening starts
  12.1mm up the plate (board underside 11mm up: the bosses' 3mm lift,
  the 3mm plate, the 5mm standoffs) and ends about 30.2mm up.
- The print list, above the faceplate preview: 1 × the faceplate, 1 ×
  the tray, n × carrier plate per layout (naming the boards on it), then
  hardware: M3 heat-set inserts and M3 × 6mm screws, 2 per plate (plate
  to tray), and M2.5 heat-set inserts and M2.5 × 6mm screws, one per
  board mounting hole (board to plate).
- Tests: the opening's position and size, the cable side moving it, no
  opening for unmeasured ports, the volume actually cut, and the print
  list's lines and counts.
- The stand-in board carries a port block where the Raspberry Pi 5's
  connectors are (52.2mm across, up to 18.74mm above the board's
  underside, 3.89mm past its port edge; from Raspberry Pi's model), as a
  hollow shell open at the back and underneath, in place of the 1mm
  ridge. On its plate in a tray it should pass through a generated
  faceplate's Pi 5 opening with 0.5mm of play all round: a test of the
  whole height stack without the board. Prints with supports on, build
  plate only (the front wall hangs 3.9mm past the board's edge). Each
  layout names the board its block copies (`standInPorts`).

### Changed
- Plate thickness, standoff height and the download paths moved from
  `scripts/carrierPlate.ts` to `src/lib/boardFootprint.ts` and
  `src/lib/boardLayouts.ts`, so the app can use them without the plate
  generator's geometry library. `carrierPlate.ts` re-exports them;
  plates unchanged.

### Fixed
- **Board openings get 2mm above the ports, not 0.5.** Test fit with the
  stand-in's Pi 5 port block: even play at the sides and bottom, none at
  the top. A board goes in after its faceplate, tilted ports-first and
  then nudged to line up with the plate's inserts, and with 0.5mm the
  block pressed on the top of the opening throughout: harmful to a real
  board's connectors. Sides and bottom stay at 0.5mm, as for devices.
  That test also seemed to show the board sitting about 0.5mm high
  against the opening; it was the faceplate in upside down. The right
  way up, both the 0.5mm and 2mm faceplates fit with the play modelled.
- **Carrier plates no longer rest on the M3 inserts.** Inserts pressed by
  hand stand slightly proud of their bosses, by differing amounts, and
  the plate sat on them: high and uneven. Every grid row the plate covers
  now has a slot, the middle row included, and each slot runs to 3mm from
  the plate's sides (50mm on a Pi), since a board can sit anywhere across
  the tray and any boss in those rows can end up under the plate. Under
  each slot is a channel in the plate's underside, 6mm wide (wider than
  the 5mm insert, narrower than the 9mm boss), its roof sloping at 45° up
  to the slot's edge 1.3mm above and closing round the slot's ends. Over
  an insert it clears 0.5mm at the insert's outer edge and more towards
  the screw. The plate rests on the ring of boss plastic round each
  insert, and the screw clamps it onto that ring. Two versions failed in
  print, both because the plate prints channel-side down: a flat roof
  0.8mm deep frayed at the ledges either side of the slot, and a 45°
  channel running past the slots' ends to the plate's sides went flat
  where there was no slot, and printed as spaghetti. The plate's footprint
  window is gone, to make room for the middle slot (the tray already
  carries the footprint). Devices sitting directly on the bosses are
  unaffected (an M920q on uneven inserts only used part of its 0.5mm).

### Investigated
- **Whether ports hang below the board's top at the faceplate.** The
  connectors overhang the board edge by 1.5–4mm, into the faceplate, so a
  shell dipping below the board's top would hit the plate under the
  opening. Measured on every model: the front faces of the connectors
  stop within 0.15mm of the board's top, so an opening starting 0.5mm
  below it clears them.

## 2026-12-17 (evening) — Placing Boards

### Summary
Phase 2 of doc 19: the planner can place single-board computers. A board
takes its own width plus 25mm of cable room on its cable side, drawn
hatched on the shelf face; nothing else may sit there. It reaches
0.5 + its depth + 10mm into the tray, and mounts only on a leftfootLabs
tray, whose grid its carrier plate bolts to. Boards stay hidden on the
live site; a local copy shows them with
`RACKPLANNER_SHOW_PENDING_BOARDS=1`.

Checked in a browser on a local copy: the Pi 5 and Le Potato placed on a
125mm tray, cable room hatched, a board held over another's cable room
refused, 4mm clear of it accepted. The generated faceplate has no board
openings yet (phase 3).

### Added
- `boardFootprint` helpers on both sides (frontend `src/lib`, backend
  `src/lib`): face width with cable room, depth on the tray, the board's
  offset inside its footprint, and the grid check. Same numbers both
  sides, pinned by tests.
- A new validation error, `needs_mounting_grid`, from both the planner
  and the server. Dropping a board on a shelf without the grid is
  blocked outright.
- Catalog and Build page: a board's line reads "board 56 × 85mm on a
  carrier plate · cables left, +25mm"; a placed board's label says where
  its cable room is.
- `RACKPLANNER_SHOW_PENDING_BOARDS=1` (local only): the Catalog lists
  the pending boards and a layout may use them. Without it, a pending
  board is "not in the library" to the Catalog, the device route and the
  layout check alike.
- Board heights: BPI-M5 from Banana Pi's model (15.6 / 2.3); ODROID-C4
  from a community model (16.4 / 4.1, the heatsink's push pins below).
- Tests: footprint numbers, cable room on either side, the depth sum,
  the grid check, spacing against the cable room, the blocked drop, and
  the local-only setting through the real route.

### Changed
- Face width everywhere the planner and server measure a device on the
  face (placement, drop preview, clearance spots, validation) now comes
  from the footprint helper, so boards and devices share one path.
- The depth check counts a board's gap and rear room; the message says
  "with its cable room".

## 2026-12-17 (afternoon) — Boards in the Catalog Data

### Summary
Phase 1 of doc 19: the catalog can now hold bare single-board computers.
A board names the carrier-plate layout it screws to, the side its power
and HDMI ports face, and how far its parts reach above and below it.
Thirteen boards that share the Raspberry Pi plate are seeded, every one
checked against its maker's own model or drawing. They stay out of the
Catalog (seeded as pending) until the planner can place them on their
plates and cut their faceplate windows.

### Added
- Devices: `board_layout_id`, `cable_side` (left / right / none),
  `parts_above_mm` and `parts_below_mm`, all null for anything that sits
  on the tray itself. The API returns them as one `board` object, or
  `null`.
- Six manufacturers (Banana Pi, Hardkernel, Libre Computer, Orange Pi,
  Radxa, Raspberry Pi) and 13 boards on the Raspberry Pi Model B layout:
  Banana Pi BPI-M5; ODROID-C4; Libre Alta, Le Potato, Renegade and Sweet
  Potato; Orange Pi 3B; Radxa ROCK 4C+, 5A and 5C; Raspberry Pi 3B+, 4
  and 5. Heights measured from each maker's model; the Pi 3B+'s and
  ODROID-C4's from community models whose USB stacks agree with the
  makers' own boards. Unmeasured for the Orange Pi 3B.
- A check when a board is added: its layout has a plate, its parts clear
  the next tray (29.1mm above a 1.6mm board) and its standoffs (5mm), and
  the board fits the face and a tray.
- `frontend/src/lib/boardLayouts.ts`: the board layouts, shared by the
  plate generator and (next) the planner.
- Tests on both sides for the layout ids, the seeded boards, the height
  check, the API shape and the migration of an older database.

### Changed
- The Raspberry Pi layout moved out of `scripts/carrierPlate.ts` into
  `boardLayouts.ts`. Plate and stand-in STLs regenerated: identical
  geometry, only the name in the file header changed.
- The device upsert now also updates `status`, so boards can be switched
  to approved later on databases that already have them.

### Investigated / Did Not Proceed
- **A `board_layouts` table (doc 19's plan).** The plate generator runs
  in the frontend package, and the frontend's Docker build can't see the
  backend's files, so a table would have meant two copies of every
  layout's geometry. The geometry lives in the frontend only; the
  backend keeps just the list of layout ids and each layout's board
  thickness, checked by tests on both sides.
- **Port windows in this phase.** Moved to phase 3 with the faceplate
  work: they need each board's port span, which only some of the models
  give so far.

## 2026-12-17 — Natural Order in the Catalog

### Summary
Within each manufacturer, the Catalog now sorts numbered models by their
numbers rather than digit by digit, ahead of single-board computers
joining it. Raspberry Pi 3, 4 and 5 come before Zero 2 W, and ROCK 4C+
comes before 5A. Boards with no numbers, like Libre Computer's, sort
alphabetically.

### Changed
- Catalog name comparison uses numeric collation (still ignoring case).
  It applies in every category, so a switch's GS105E sorts before its
  GS1008.

### Added
- Tests for natural order: Raspberry Pi and Radxa models, Libre's
  unnumbered boards, and multi-digit model numbers.

## 2026-12-16 (night) — Folding Categories, Keystones in the Catalog, Right Foot Inside, Wider Insert Holes

### Summary
Catalog categories fold shut and open again, and the keystones, which
only appeared on the Build page, now have a section in the Catalog too.
Each tray wall gets a second footprint on its inside face: a left foot
outside, a right foot inside.

### Added
- The footprint debossed 0.8mm into the inside face of each side wall,
  the same outline as the outside mark. Seen from inside the tray it
  reads as a right foot, toes forward. 2.4mm of solid wall stays between
  the two marks.
- Catalog:
  - Each category folds: click its heading, or focus it and press Enter.
    A category's jump link opens it, and a search opens every category
    it matches.
  - A Keystones section listing every keystone with its face size. They
    stay always available on the Build page, so there's nothing to tick.
- Tests: the inside mark, its depth and the wall left between the marks.

### Changed
- The stand-in board's holes print 0.3mm over the Pi's Ø2.7mm. The first
  stand-in's printed holes came out undersized, as small printed holes
  do: they took an M2 screw only just and an M2.5 not at all, where a
  real Pi takes M2.5. Its hole positions lined up with the plate's
  standoffs. The board's data keeps the true 2.7mm.
- Footholds' insert pilot holes widened from 4.3 to 4.5mm, with the
  bosses still 9mm across (a 2.25mm wall). Pressing inserts into a full
  grid tray at 4.3mm, the melted plastic gathered unevenly round some of
  them.
- Regenerated all four tray STLs.
- Shorter search hint, so it isn't cut off.

## 2026-12-16 (evening) — Catalog Categories, ZimaBoards, Longer Plate Slots

### Summary
The Catalog groups devices by category first (PCs, network devices,
SBCs, miscellaneous), then by manufacturer A to Z, with jump links to
each category. Both ZimaBoards join as PCs. The carrier plate's slots
are longer, after the first print was too tight with inserts in.

### Added
- A `category` on every device (`pc`, `network`, `sbc`, `misc`), in the
  database, the API and the seed. An existing database gains the column
  on start: seeded devices get their real category on the next seed, and
  any hand-added device starts as miscellaneous.
- Catalog: a section per category, each holding its manufacturers'
  tables, and a row of links to jump to a category. Categories with no
  devices, like SBCs for now, don't show. Search matches the category
  name too ("network netgear").
- IceWhale (Zima), ZimaBoard line:
  - ZimaBoard 832: 81.4 × 138.7 × 34.9mm, 278g, 6W.
  - ZimaBoard 2: 83 × 140 × 31mm, weight unpublished, 6W.

  Zima lists the long side first, but the ports are on the short face:
  three published ZimaBoard rack mounts cut their openings there.
  Wattage is the processor's TDP from Intel (N3450 6W, N150 6W).
- Tests: categories for every device, the ZimaBoards, the migration
  adding the column (and refusing an unknown category), category
  grouping and search.

### Changed
- Carrier plate slots run from one foothold's outer edge to the next
  one's: 34.7mm (25.7mm pitch + 9mm boss), up from 29.1mm. On the first
  print, a board placed with a foothold at each end of its slots was too
  tight once the inserts were pressed in.
- Catalog search hint mentions categories.

### Investigated
- First carrier plate print: the slots on grid rows 1 and 3 lined up
  exactly with the footholds.

## 2026-12-16 — Carrier Plates: Raspberry Pi Model B

### Summary
The first carrier plate: the part a bare board screws to, which in turn
bolts to a tray's grid. It's for the Raspberry Pi Model B layout (3B,
3B+, 4B and 5 share it). A plate is the same wherever its board sits and
on every tray depth, so plates are generated once per board model and
served as files, like the trays. A printable stand-in board comes with
it for test-fitting without a Pi on hand. Boards aren't placeable in the
planner yet.

### Added
- `scripts/carrierPlate.ts` and `npm run generate:plates`:
  - The plate: the board's outline, 3mm thick, with a 6.4mm standoff
    rising 5mm under each board hole. Each standoff has a blind pilot
    for an M2.5 heat-set insert: 3.2mm, provisional until an M2.5
    coupon is printed.
  - Two M3 slots, each one grid column (25.7mm) long. They sit on the
    first and third grid rows under the board (59.3mm apart), so a boss
    lands in each slot wherever the board sits across a tray.
  - The board's port edge sits 0.5mm behind the faceplate, so its ports
    reach into the faceplate's opening.
  - Windows through the plate, to save filament and let air rise past
    the tray's honeycomb under the board:
    - the leftfootLabs footprint in the middle, toes toward the ports,
      sized to the largest that fits (50.5mm on the Pi plate);
    - the tray's honeycomb (3.5mm cells, 2.5mm walls) everywhere else
      there's room.

    Every window keeps 2.5mm of plate round each standoff, slot and the
    footprint, and a 3mm frame round the edge.
  - A stand-in board: the board's outline at 1.6mm, its holes, and a
    ridge marking the port edge.
- Raspberry Pi Model B layout from the Pi 5 mechanical drawing: 85 × 56mm,
  Ø2.7mm holes 58 × 49mm apart, 3.5mm in from the end away from the
  ports. PCB thickness isn't on the drawing; 1.6mm stands in.
- `GRID_PITCH_X`, `GRID_PITCH_Y`, `GRID_FIRST_ROW_Y` and `GRID_TOP_Z` in
  `trayFit.ts`. A test checks the tray's bosses land on them at every
  depth.
- Tests:
  - the plate is one closed solid;
  - its standoffs and pilots are where the board's holes are;
  - its slots sit on grid rows and are cut through, one column long;
  - the footprint window is a left foot with its toes forward, and every
    window stays clear of the standoffs, slots, footprint and frame;
  - a boss lands in the slots at every position across the tray;
  - the stand-in board has the right outline and holes.
- STLs: `leftfootlabs-carrier-plate-raspberry-pi-model-b.stl` (≈ 11.1g,
  down from 18g solid; a published hex-pattern Pi plate is about 12.6g)
  and `leftfootlabs-stand-in-raspberry-pi-model-b.stl` (≈ 10g).

### Changed
- `toBinarySTL` takes an optional header title, so plates aren't
  labelled as trays.

### Investigated
- Building plates in the browser with `@jscad/modeling`, alongside the
  faceplate. Its booleans left 362 open edges where the plate's rounded
  corners and standoffs met the cuts. Since a plate never changes per
  layout, it moved to a build-time `manifold-3d` script, whose output
  is always a closed solid.
- A first print used two long side windows instead of the honeycomb:
  lighter, but neither useful nor good-looking, so they were replaced.
- Placed in the 125mm tray at four positions across it, the plate never
  overlaps the tray, and both slots land on bosses each time.

## 2026-12-16 — Faceplate: Thicker Top Strip

### Summary
First print of the grid tray with an M920q faceplate: the bottom of the
opening lines up with the boss tops and the side clearance is right, but
a visible gap was left above the PC. A 1-litre PC lifted 3mm reaches the
top strip, so the strip sets that gap; it is now 3mm instead of 2.

### Changed
- `DEVICE_CUTOUT_TOP_STRIP` 2 → 3mm: device openings end at most 38.7mm
  up the plate (was 39.7mm). Shorter devices, whose openings stop 0.5mm
  above them, are unchanged.

### Investigated
- Load test on the grid tray, rack-mounted: 10 lb at the centre easily,
  12.5 lb shifted side to side — stronger than the tray before the grid.
- The wall footprint deboss printed cleanly.

## 2026-12-15 — Tray Mounting Grid

### Summary
Every tray now has a grid of bosses for M3 heat-set inserts, the first
step toward a reusable tray: boards like Raspberry Pis will mount on
carrier plates bolted to the grid and move without reprinting the tray.
The footprint mark moved off the floor to make room, debossed into the
outside of each side wall, walking out of the rack. Devices now rest on
the boss tops, 3mm up, so faceplate openings rise to match and the
tallest device a tray takes drops to 38.7mm.

### Added
- Grid bosses on all four tray depths: 9mm across, rising 3mm above the
  floor, every 3rd honeycomb cell across (25.7mm, 7 columns) and every
  4th row deep (29.7mm; 4 rows on the 125mm tray up to 6 on the 200mm).
  Each has a blind 4.3mm pilot hole, 4.8mm deep, for an M3 × 5mm OD ×
  4mm insert. The pilot size came from a printed coupon of five sizes.
- The footprint mark debossed 0.8mm into the outside of each side wall:
  45mm heel to toe, toes toward the front, the same on every depth. Each
  wall's mark reads as a left foot from outside.
- `DEVICE_LIFT` and `MAX_DEVICE_HEIGHT` in `trayFit.ts`, shared by the
  tray and the faceplate generator.
- Tests: the grid's layout and lattice, each boss's wall, pilot hole and
  solid floor beneath it, the wall marks and the vents kept clear of
  them, lifted faceplate openings, and an older database losing the
  Protectli.

### Changed
- Faceplate device openings start 2.5mm up the plate and run to 0.5mm
  above the lifted device, still capped by the 2mm top strip.
- The seed's height limit is 38.7mm (was 41.7mm).
- The first four wall vents give way to the footprint mark.
- Regenerated all four tray STLs.

### Removed
- The footprint outline in the tray floor.
- The Protectli Vault FW4B (39mm tall) from the catalog. Databases that
  already have it lose the row, along with Protectli's now-empty
  manufacturer and product line.

### Investigated
- Shorter bosses (1.5mm rise, holes through the floor) would have kept
  the 41.7mm limit, but plastic pushed out by an insert would bulge the
  tray's underside toward the gear below. The 3mm rise was chosen; a
  later option is a 2U mode for devices too tall for one tray.

## 2026-12-15 — Catalog: Commonly Racked 10-inch Gear

### Summary
Twenty-six more devices from a list of the gear most often racked in
10-inch builds, bringing the catalog to 44 placeable devices from eleven
manufacturers. Only gear that fits a 1U tray and has a manufacturer spec
sheet behind every number went in. Single-board computers, NAS units,
UPSes, PDUs, patch panels and KVMs were left for later. The seed now
refuses a device too deep or too tall for a tray, as it already did for
one too wide.

### Added
- Manufacturers: Ubiquiti, MikroTik, QNAP, Protectli, Firewalla, ASUS,
  each with product lines.
- Devices:
  - Ubiquiti: USW-Lite-8-PoE, Flex Mini, Flex Mini 2.5G, Switch Ultra
    (203mm, exactly the face limit), UCG-Ultra, UCG-Max, UXG-Lite, ER-X.
  - MikroTik: CRS305-1G-4S+IN, CSS106-5G-1S (RB260GS), hEX S.
  - TP-Link TL-SG108PE; NETGEAR GS108PE, GS105Ev2; QNAP QSW-2104-2T.
  - Protectli Vault FW4B; Firewalla Gold Plus.
  - Lenovo M920x, M75q Gen 2, M90q; Dell OptiPlex 3050 and 7090 Micro;
    HP EliteDesk 800 G5 and G6, ProDesk 400 G6 Desktop Mini; ASUS NUC 14
    Pro (slim chassis).
- `MAX_DEVICE_DEPTH_MM` (192, the deepest tray's floor) and
  `MAX_DEVICE_HEIGHT_MM` (41.7, a 1U tray's room above its floor), with
  `assertFitsATray` run on every seeded device.
- Tests: every placeable device within the depth and height limits,
  refusals for too-deep and too-tall gear, the Switch Ultra at exactly
  the width limit, null weights for MikroTik.

### Changed
- leftfootLabs' manufacturer website is set to https://leftfootlabs.com.
- Network gear's wattage is its maximum without PoE output, matching the
  TL-SG1005P. The ASUS NUC uses its 40W processor cTDP.

### Investigated
- Left out as too large for a 1U tray: Ubiquiti USW-Lite-16-PoE (43.7mm
  tall) and Enterprise 8 PoE (44mm tall, 248mm deep); MikroTik CSS610 and
  CRS310 (44mm tall); Protectli VP2420 (50mm tall); ASUS NUC 14 Pro tall
  chassis (54mm). Too wide: MikroTik RB5009 (220mm), NETGEAR MS108UP
  (210mm), Zyxel MG-108 (240mm), GL.iNet Flint 2 (233mm), Ubiquiti ER-4,
  TP-Link SG2210P, MikroTik CRS309/CSS318.
- Left out for want of a manufacturer spec sheet: Beelink EQ12, EQ13 and
  SER5 MAX and the GMKtec NucBox G3 (reseller and review figures only,
  and they disagree; the SER5 MAX and G3 are also 42–44mm tall),
  generic N100 firewall boxes, and the Dell OptiPlex 5070 Micro (Dell's
  pages give no dimensions).
- Not attempted, needing a decision first: single-board computers and
  hubs (no published heights), NAS units, UPSes and PDUs, patch panels,
  KVMs, and the Arris modem.

## 2026-12-14 (evening) — Device Catalog Hierarchy and Starter Catalog

### Summary
Devices now sit under manufacturers and product lines in their own
tables, each with a cited spec sheet, and the Catalog gained a search box
with results grouped by manufacturer. The catalog grew from four placeable
devices to eighteen: Lenovo ThinkCentre Tiny, Dell OptiPlex Micro and HP
Desktop Mini PCs, plus more NETGEAR and TP-Link switches. Anything wider
than 203mm is refused when it's added. The expandable tree is deferred
until the catalog is big enough to need it.

### Added
- `manufacturers` and `product_lines` tables; `devices.manufacturer_id`,
  `product_line_id`, `source_url`. API `Device` adds `productLine` and
  `sourceUrl`; `manufacturer` is still the name (now joined).
- Devices: Lenovo M720q, M70q, M70q Gen 5; Dell OptiPlex 3070, 7070,
  7080 Micro; HP EliteDesk 800 G4 (35W), ProDesk 600 G4 and G5 Desktop
  Mini; NETGEAR GS305, GS308 (v3), GS108E; TP-Link TL-SG105E, TL-SG108E.
  Every device cites the spec sheet its numbers came from.
- `MAX_DEVICE_WIDTH_MM` (203) and `assertFitsTheFace` in the seed.
- Catalog search (`catalogSearch.ts`): every word must appear in the
  name, manufacturer or product line, any order or case. Results grouped
  under manufacturer headings, match count announced to screen readers,
  "no cutout" shown for a device with no width.
- Tests: migration from the old devices table (a device the seed doesn't
  know keeps its id and manufacturer), catalog contents and sources,
  width limit (NETGEAR's 286mm GS316 as the refused example), Dell's
  standing dimensions turned flat, null weights, search and grouping.

### Changed
- `devices.weight_kg` is nullable: unpublished weights are null, not 0
  (TP-Link switches, the rack kit). Weight totals leave them out and say
  so in the message.
- Older databases rebuild the devices table once: each free-text
  manufacturer becomes a row, every id is kept.
- Devices are upserted from the seed, so corrected numbers and sources
  reach existing databases.
- Wattage for the PCs is their 35W processor class, the same convention
  the M920q already used.
- The Catalog no longer lists the leftfootLabs rack kit: it's a product
  record, not something placed on a shelf. It stays in the data and the
  API.

### Investigated
- Raspberry Pi 4 and 5: the official product briefs give the board
  outline but no height or weight, so a bare Pi would have no faceplate
  cutout. Left out until one is measured in the case it would be racked in.

## 2026-12-14 (later) — Tray Depths, Shelf Picking, Delete Key

### Summary
The leftfootLabs tray now comes in four depths — 125, 150, 175 and
200mm — as four catalog shelves, each with its own STL. Only front to
back changes, so every faceplate fits every depth, and the existing
device-depth check flags anything too deep for its tray. Shelves get the
same "pick what you use" checkboxes in the Catalog as devices. The nine
reference shelves are retired: hidden from the Catalog and Build page,
but kept so saved and shared layouts that use them still load. Delete
now removes a placed item, and clicking × on a picked-up item no longer
leaves the planner holding something that's gone.

### Added
- Tray shelves `leftfootlabs-tray-10in-1u-{125,150,175}mm` (max depth =
  floor behind the slots: 117 / 142 / 167), all `is_standard`.
- `shelves.is_retired` (PRAGMA guard); `Shelf.isRetired` on the API. GET
  /api/shelves still returns retired shelves, flagged.
- `TRAY_DEPTHS`, `trayShelfId`, `trayDownloadPath`, `trayDepthOf` in
  `trayFit.ts`; tray geometry functions take the depth.
- `public/downloads/leftfootlabs-tray-10in-1u-{125,150,175}mm.stl`.
- Shelf selection in the Catalog (`useShelfSelection`, key
  `rackplanner.buildShelves`). Never picked → the standard shelves are
  offered; picked → exactly those; retired → never offered.
- Delete/Backspace on a focused placed item removes it, and on a
  picked-up placed item removes it; on a part picked up from the list it
  just puts it back. Ignored while typing in a text field. Focus moves to
  the next item on that shelf. Announced in the live region.
- Tests: every tray depth checked for size, watertight, genus, slots,
  floor, footprint, wall slope and ears; the assembly fit test runs
  against all four; shelf selection; depths, retirement and standard
  flags in the seed.

### Changed
- The footprint mark scales with the tray: depth − 50mm long
  (75 / 100 / 125 / 150).
- Build page shelf picker lists the picked trays, each with its own
  download link and the depth of devices it takes; the faceplate panel
  links the tray of the shelf it was generated for.
- Removing an item first puts down anything held, without placing it.
- The holding banner says "Moving" for a placed item and mentions Delete.
- The 200mm tray STL's header names its depth (geometry unchanged).

### Fixed
- Clicking × on an item while it was picked up removed it but left the
  planner holding it, so the next click tried to place an item that no
  longer existed.

## 2026-12-14 — Keystone Cage Faceplates (16) and the Gap Table

### Summary
The keystone design settled by test prints is now what the planner
generates. Faceplates come out front-face-down, with a 10mm cage behind
the plate around keystones only: a 1.7mm front panel for the latch, a
cavity, and rear lips ending in a 0.4mm flat land at 10mm. A keystone's
catalog size is now its cage footprint, and the single 8mm spacing rule
became a gap table by neighbour type, because the gap is really the
plastic wall left between two openings. Mike's M920q layout (stacked pair
+ M920q on the 208mm face) fits with zero slack and generates watertight.
A full printed faceplate then showed device openings had more play than
needed, so their clearance dropped from 1mm to 0.5mm a side, with the
space going into thicker walls.

### Added
- `frontend/src/lib/faceGaps.ts` — `gapBetween` / `edgeMarginFor`, shared
  by `validateLayoutClient` and `previewDrop` so they can't disagree.
- `rack_profiles.device_keystone_gap_mm` (3), `keystone_gap_mm` (2),
  `keystone_edge_margin_mm` (1.3) — PRAGMA guards + backfill.
- Magnetic snapping (`clearanceAnchors` in `dropPreview.ts`): within half
  a grid step of a spot where the item exactly clears an edge or a
  neighbour, a drop snaps to that spot instead of the 0.5mm grid. The
  smart start position tries those spots first.
- Keystone cage generation: per-opening profile (`keystoneCut`), a cage
  block per keystone clamped to the plate body and unioned (neighbours
  share a wall), stacked pairs mirrored so the lip end faces the nearer
  edge.
- Tests: gap table at each boundary (backend + frontend), magnetic snap,
  the M920q layout valid at 208 and landing at exactly 26.5; generator
  watertight for single / pair / mirrored pair / merged cages / M920q
  layout, depth probes for the opening, panel, lip-end ramp, rear lip and
  flat land, cage only around keystones, tab never cut.
- Scope doc `16-Keystone-Cage-Faceplates` (vault).

### Changed
- Faceplate output is in print orientation: front face down (z = 0 is the
  front), plate upside down — a 180° turn about X, so it isn't mirrored.
  Tabs sit at the back of the plate (supports: build plate only).
- Faceplate preview turns the geometry back to a front view.
- Keystone catalog sizes are cage footprints: single 15.0 × 22.2 (was
  14.5 × 16), pair 22.2 × 34.7 (was 16 × 14.5); backfilled.
- `min_spacing_mm` 8 → 4 (device–device). Validation and drop preview use
  the gap by neighbour type; messages name the gap.
- Keystone edge margin 1.3mm: the plate body sits 0.15mm inside the face
  edge for fit play, so 1.3 leaves the 1.15mm wall that was printed and
  tested.
- Validators and the drop preview compare with a 0.001mm allowance, so an
  exact fit isn't failed by float rounding.
- Tray assembly test uses the front-down frame and places cages at both
  ends of the face and in the middle.
- Download note: print front face down, supports on build plate only.
- Device opening clearance 1mm → 0.5mm on each side
  (`DEVICE_CUTOUT_CLEARANCE`): the M920q opening is now 180 × 35.5mm
  (was 181 × 36). Gaps unchanged, so walls between openings are 0.5mm
  thicker beside every device (3mm device–device, 2.5mm device–cage).

### Fixed
- `backend/src/db/validate.test.ts` in the repo held the shelf tests (a
  same-name mix-up with `shelves.test.ts` in the 12-12 commit), so 13
  validation tests weren't running. Restored.

### Investigated
- **Footprint including a fixed cage wall** (the first choice): the wall a
  keystone needs differs by neighbour (edge 1.15, keystone 2, device 2 + the
  device's 1mm clearance), so a fixed wall must be the largest — the M920q
  layout would need 212.2mm on a 208mm face. Replaced by the gap table.
- **1.15mm keystone edge margin:** measured from the face edge it leaves a
  1.0mm wall (0.15 of fit play), thinner than tested; 1.3 keeps the tested
  1.15mm wall.
- **Grid-only snapping:** the M920q layout only fits at exact positions
  (1.3 and 26.5) — off the 0.5mm grid by up to 0.3mm. Hence magnetic
  snapping.
- **Lip-end ramp at the face:** the ramp's slope starts at the cutter's
  1mm overcut, as on the printed coupons, so the lip end is 1.09mm wider
  at the face (17.5 along the latch axis). Kept — it's the printed,
  approved geometry; now documented in code.

### Verified
- Backend 75/75, frontend 102/102, `tsc` clean.
- Upgrade on a copy of an existing database: keystone footprints, gaps
  and margins backfilled.
- Browser (Playwright): keyboard-only build — pair smart-started at 1.3,
  M920q at 26.5, both "fits", no issues; generated STL downloaded:
  watertight (0 open edges), 0–10mm deep, front view correct, cross-section
  matches the tested coupon.
- Edge-wall coupon (1.15mm) printed 12-14: strong through repeated jack
  insertion and removal.
- Full planner-generated M920q faceplate printed 12-14: both jacks (CAT6A
  and HDMI) seat flush in the stacked pair, the tray fit holds, and the
  M920q fits — with a dime (1.35mm) sliding into the gap beside it but not
  a quarter (1.75mm), which is what led to the 0.5mm clearance.

## 2026-12-13 — Keystone Fit Testing (Cage Design Settled, Not Yet in the Planner)

### Summary
The 12-12 test print confirmed the faceplate-to-tray fit, but keystone jacks
didn't fit the faceplate: openings cut to the exact jack size (14.5 × 16) were
too small, and the back-down print bridged the thinned pocket across the
openings. Eight test coupons later, the keystone design is settled: print the
faceplate front-down, add a 10mm cage behind the plate around keystones only,
and catch the jack on a rear lip with a 0.4mm flat land. No planner code
changed today; the spec is recorded for the generator work.

### Added
- Keystone cage spec (Home Lab project doc `claude/keystone-cage-spec.md`):
  opening 16.4 × 15.0, 1.7mm front panel, 10mm cage, rear lips, stacked pair
  4.7mm apart, print orientation and supports.

### Changed
- Nothing in the repo. Test geometry was generated outside it.

### Fixed
- Nothing shipped. The faceplate generator still produces the old keystone
  pocket; replacing it is the next planner task.

### Investigated
- **Exact-size opening (14.5 × 16):** too small. References and the working
  mount are about 0.5mm larger on each axis.
- **Back-down print with a thinned pocket:** bridges cross the openings and
  string. Every back-down variant either bridged or had no rear support.
- **16-port reference profile (symmetric 45° slopes):** printed cleanly, but
  jacks pulled straight out (no square edge for the latch).
- **Opening + pocket copied from the M920q mount 3MF:** held the jack but
  rocked; it held only at the front panel.
- **Blend (tight straight opening, catch ledge, slopes):** fitted, never clicked.
- **Cage profile measured from the working mount (`m920q_full2.stl`):**
  front-down, 10mm cage, rear lip from 8.55mm — snug and flush. The square
  latch-side rear lip broke on removal (pried along layer lines).
- **Rear lip variants:** 45° ramp to 11mm → good hold, 1mm recessed;
  no latch-side lip → pops out; ramp ending at the 10mm back face → flush but
  loose; steep ramp + flat land → 0.7mm firm, **0.4mm chosen** (snug,
  removable, holds when a cable is inserted).
- **Whole-plate thickness:** not needed. The cage is local to keystones; the
  plate and device openings stay 5mm.

### Verified
- Every coupon checked watertight (0 open edges) and cross-sectioned before
  printing; one set of open edges (coplanar cut walls) caught and fixed before
  it printed.
- Physical tests with a real CAT6A jack: click, flush, hold with a cable
  inserted, removal without breakage.
- Pending: local-cage coupon (2mm cage wall beside a device opening, 10mm →
  5mm step, supported tab in the tray slot); M920q layout is ~1.35mm over the
  2.5mm right-edge margin with these cage walls.

## 2026-12-12 — Click/Keyboard Placement (11), leftfootLabs Tray (13), Real Devices, Faceplate Fit, and Catalog Device Selection (15)

### Summary
Closed the accessibility gap left open on 12-10: every drag now has a
click and a keyboard alternative (`11`). Then the planner met real
hardware. Devices and shelves were seeded from manufacturer specs and
measured 3MF files, a one-time leftfootLabs tray was generated with a
groove the faceplate slides into (`13`), and the faceplate was reworked
to fit it. Mike's real M920q mount showed the planner's clearances
couldn't represent a layout that works in his rack. That led to a wider
face, a separate edge margin, a stacked keystone pair and real device
cutouts. Last, devices are now picked in the Catalog and only those are
offered on the Build page (`15`, the precondition to `14`), and switching
tabs no longer clears the build.

### Added
- Click and keyboard placement (`11`, WCAG 2.2 2.5.7 + 2.1.1): click a
  part or press Enter to pick it up; click a spot, or ←/→ 2mm (Shift
  10mm), ↑/↓ shelf, Enter to place, Esc/Cancel to put back. Placed items
  move the same way. `lib/placementCursor.ts` holds the pure cursor
  rules; `previewDrop` still decides fit, so cursor, drag and drop
  agree. Each step is announced through an `aria-live` region.
- Smart start position: a picked-up item starts at the first free spot
  after the edge margin (e.g. an M920q starts right after a keystone
  pair).
- `lib/cameraFit.ts` — the 3D preview camera is placed by checking all
  8 corners of the plate's bounding box against both fields of view;
  FOV 30°.
- leftfootLabs tray STL (`13`): 254 × 200 × 44.2mm, 2.5mm honeycomb
  floor in the panel-foot cell style with the leftfootLabs footprint
  traced through it, side walls sloping from full height at the front to
  15mm at the back, three slotted ear holes per side, faceplate slots
  with 0.3mm clearance. Generated by `frontend/scripts/trayGeometry.ts`
  (`npm run generate:tray`), served from
  `public/downloads/leftfootlabs-tray-10in-1u-200mm.stl`, linked from the
  standard shelf and the faceplate panel.
- `manifold-3d` as a frontend **devDependency** (tray script only; not in
  the app bundle).
- `lib/trayFit.ts` — one set of fit constants shared by the tray script
  and the faceplate generator.
- Tray tests: size, watertight edges, genus, slot probes, floor plan,
  footprint outline, wall slope, and an assembly test that stands a
  generated faceplate in the tray (zero overlap, flush front/top,
  collides when shifted 0.6mm).
- Seeded devices from manufacturer specs: Lenovo ThinkCentre M920q,
  NETGEAR GS308E, NETGEAR GS308T (S350), TP-Link TL-SG1005P (weight
  unknown, 0 placeholder). Seeded shelves measured from 3MF files: the
  leftfootLabs tray, an SSD mount and an HDD mount.
- `devices.height_mm` (M920q 37, GS308E 29, GS308T 30, TL-SG1005P 25).
- `rack_profiles.edge_margin_mm` (2.5mm), separate from
  `min_spacing_mm` (8mm, between items).
- `keystones.stack_count` and the `keystone-stacked-pair` row: two jacks
  turned sideways, 16 × 14.5mm openings, 3.2mm apart (measured from the
  M920q mount).
- Faceplate device cutouts: device width + 1mm each side, from a 2mm
  bottom strip up to device height + 1mm. Unmeasured devices get no
  cutout.
- Catalog device selection (`15`): an "In build" checkbox per placeable
  device (24 × 24px), saved in localStorage
  (`rackplanner.buildDevices`); the Build page lists only picked
  devices, with an empty state and links back to the Catalog.
  `lib/buildSelection.ts` + 5 tests.
- Scope docs `13` (updated with "As built") and `15` (new) in the vault.

### Changed
- Faceplate: 208mm body, 41.7mm tall (stands on the tray floor), 5mm
  thick, 2 × 4.5mm tabs on the back; keystone pockets thin the panel to
  2mm for clip-in.
- Tray face widened 200 → 208mm so the real M920q layout fits (stacked
  pair + M920q ≈ 207.7mm); slots moved to ±104–109mm with a 2mm wall
  before the ±111mm outer face.
- Validation and drop preview check the 2.5mm edge margin at each end of
  the face ("Needs Xmm from the left/right edge") instead of the 8mm
  item spacing.
- Drops snap to 0.5mm (was 2mm); the real layout only lines up exactly
  on a 0.5mm grid. Arrow keys still move 2mm.
- leftfootLabs tray is the Build page's standard shelf (usable width
  208); community universal tray corrected 214 → 200 and no longer
  standard.
- `generateFaceplateGeometry` takes `devicesById`.
- Build and Catalog stay mounted and are `hidden` when out of view;
  leaving Build puts down a held item.

### Fixed
- Switching to the Catalog cleared the build in progress.
- Devices placed on a shelf didn't change the faceplate STL.
- "Placing…" banner pushed the layout ~50px when it appeared, causing
  misclicks — now fixed-position.
- Preview camera clipped the near end of the plate at an angle.
- Generated faceplate collided with the tray floor (796mm³ at 42.5mm
  tall) — plate height now 41.7mm.
- A keystone at the 2.5mm edge margin had its pocket cut into the tab;
  the pocket now stops at the plate body's edge.
- Stale `netgear-gs308` row on deployed databases (INSERT OR IGNORE
  never removes renamed rows) — deleted by the seed.

### Investigated
- JSCAD for the tray — its booleans left ~4,800 open edges (near
  T-junctions) on the honeycomb; generalize/snap and 2D-extrude didn't
  fix it. Switched the tray to manifold-3d; the faceplate stays on JSCAD
  (simple boxes, watertight).
- Two manifold-3d WASM instances can't share objects (BindingError) —
  one shared `loadManifold()`.
- Corner feet from the reference faceplate — dropped; tabs alone.
- Keeping 8mm at the face edges — it protected rack ears that the tray's
  flanges already clear, and it ruled out a layout that works in the
  real rack.
- Saving the build itself across reloads (sessionStorage) — not done;
  keeping the page mounted fixes the reported problem, and Save
  already exists.

### Verified
- Backend 71/71, frontend 97/97, `tsc` clean.
- Upgrade path on a copy of an existing database: stale GS308 removed,
  heights/edge margin/stacked pair/208 backfilled.
- Browser (Playwright): empty Devices state → Catalog → tick → saved →
  Build lists picks; real M920q layout (pair at 2.5mm, M920q at 26.5mm)
  places with zero issues and survives Build → Catalog → Build;
  downloaded faceplate STL is watertight (222 tris, 0 open edges).
- Pending: test print of tray + faceplate (0.3mm clearance, 2mm keystone
  panel, PETG on the A1).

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
