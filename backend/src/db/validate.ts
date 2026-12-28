import { getShelf, getRackProfile } from "./shelves.js";
import { getPlaceableDevice } from "./devices.js";
import { FAN_ID, shelfHasMountingGrid, shelfIsPanel } from "./seed.js";
import { depthOnTrayOf, faceWidthOf } from "../lib/boardFootprint.js";
import { driveRoomOf } from "../lib/drives.js";
import { getKeystone } from "./keystones.js";
import type { PlacedShelf, RackProfile, ValidationError, ValidationResult } from "../types/index.js";

type ItemKind = "device" | "keystone";

// Positions are rounded to 0.01mm; an exact fit (an item ending right on
// the edge margin) must not fail by a float hair.
const EPS = 0.001;

// The gap two neighbours need is the wall of plastic left between their
// openings in the printed faceplate, so it depends on what both of them
// are (see RackProfile in types/index.ts for the numbers and why).
function gapBetween(a: ItemKind, b: ItemKind, profile: RackProfile): number {
  if (a === "device" && b === "device") return profile.minSpacingMm;
  if (a === "keystone" && b === "keystone") return profile.keystoneGapMm;
  return profile.deviceKeystoneGapMm;
}

function edgeMarginFor(kind: ItemKind, profile: RackProfile): number {
  return kind === "keystone" ? profile.keystoneEdgeMarginMm : profile.edgeMarginMm;
}

// Occupied-U tracking is the whole collision check — two shelves whose
// [startU, startU + uHeight) ranges overlap is a collision, full stop.
// This is the same algorithm that used to run directly against placed
// devices; it now runs one level up, against placed shelves, since a
// device no longer occupies its own rack position — it inherits one from
// whichever shelf it's nested under. Kept as a flat loop rather than a
// fancier interval-tree structure: layouts top out around a couple dozen
// shelves, so O(n^2) here is not a real cost, and a flat loop is easier
// to reason about and test than premature optimization would be.
//
// One universal-standard lookup for the whole layout, not per shelf —
// there's only ever one rack_profiles row, so fetching it once up front
// avoids a redundant database round trip inside the loop below.
export function validateLayout(rackSizeU: number, placedShelves: PlacedShelf[]): ValidationResult {
  const errors: ValidationError[] = [];
  const occupied: { shelfId: string; startU: number; endU: number }[] = [];
  const rackProfile = getRackProfile();

  for (const placement of placedShelves) {
    const shelf = getShelf(placement.shelfId);
    if (!shelf) {
      errors.push({
        deviceId: placement.shelfId, // ValidationError's field name predates shelves; the id it carries is whatever failed the check
        kind: "collision", // unknown shelf id — treat as a hard error, not a silent skip
        message: `Shelf ${placement.shelfId} not found in library.`,
      });
      continue;
    }

    const endU = placement.startU + shelf.uHeight;

    if (endU > rackSizeU + 1) {
      errors.push({
        deviceId: placement.shelfId,
        kind: "exceeds_rack_height",
        message: `${shelf.name} extends past the top of a ${rackSizeU}U rack.`,
      });
    }

    // Inclusive at the tolerance boundary on purpose — a shelf measured
    // at exactly rack width ± tolerance is a real, physically compliant
    // part, not a borderline failure. Math.abs so it doesn't matter which
    // direction the shelf's width drifts from the standard.
    const widthDelta = Math.abs(shelf.widthMm - rackProfile.widthMm);
    if (widthDelta > rackProfile.toleranceMm) {
      errors.push({
        deviceId: placement.shelfId,
        kind: "exceeds_rack_width",
        message: `${shelf.name} (${shelf.widthMm}mm) is outside the ${rackProfile.widthMm}mm ±${rackProfile.toleranceMm}mm rack-width standard.`,
      });
    }

    for (const other of occupied) {
      const overlaps = placement.startU < other.endU && endU > other.startU;
      if (overlaps) {
        errors.push({
          deviceId: placement.shelfId,
          kind: "collision",
          message: `${shelf.name} overlaps another shelf at U${placement.startU}.`,
        });
      }
    }

    // Depth is checked per device — each device on this shelf must
    // individually fit its maxDepthMm. Not a running total; shelf
    // surface area / 2D packing isn't modeled. Weight is the opposite:
    // a running total across every device on this shelf, since weight
    // capacity is a real physical limit on the shelf as a whole, not
    // per item. Skipped entirely when maxWeightKg is null (unmeasured
    // for several real seeded shelves) — a missing number should never
    // silently fail or silently pass as if it were zero.
    // A device whose maker doesn't publish a weight is left out of the
    // total, and the message says so, rather than counting as 0kg.
    let shelfWeightTotal = 0;
    let unweighed = 0;
    for (const devicePlacement of placement.placedDevices) {
      const device = getPlaceableDevice(devicePlacement.deviceId);
      if (!device) {
        errors.push({
          deviceId: devicePlacement.deviceId,
          kind: "collision", // unknown device id — same hard-error treatment as an unknown shelf id above
          message: `Device ${devicePlacement.deviceId} not found in library.`,
        });
        continue;
      }

      // A bare board or drive screws to a printed plate, and the plate bolts
      // to the grid of footholds only the leftfootLabs trays have.
      const drive = driveRoomOf(device.id);
      // A panel has nothing behind its face to stand on, so one message says
      // that, in place of a 0mm depth limit or a missing grid.
      const onPanel = shelfIsPanel(shelf.id);
      if (onPanel) {
        errors.push({
          deviceId: devicePlacement.deviceId,
          kind: "depth_exceeds_shelf",
          message: `${device.name} needs a tray to stand on — ${shelf.name} has nothing behind its face.`,
        });
      }

      if (!onPanel && (device.board || drive) && !shelfHasMountingGrid(shelf.id)) {
        errors.push({
          deviceId: devicePlacement.deviceId,
          kind: "needs_mounting_grid",
          message: `${device.name} mounts on a ${drive ? "printed" : "carrier"} plate, which bolts to a leftfootLabs tray's grid — ${shelf.name} has none.`,
        });
      }

      // A board's or drive's depth counts its gap behind the faceplate and
      // the room its cables need behind it.
      const depthOnTray = depthOnTrayOf(device);
      if (!onPanel && depthOnTray > shelf.maxDepthMm) {
        const what = device.board || drive ? `${depthOnTray}mm deep with its cable room` : `${device.depthMm}mm deep`;
        errors.push({
          deviceId: devicePlacement.deviceId,
          kind: "depth_exceeds_shelf",
          message: `${device.name} (${what}) exceeds ${shelf.name}'s ${shelf.maxDepthMm}mm depth limit.`,
        });
      }

      if (device.weightKg === null) {
        unweighed++;
        continue;
      }
      shelfWeightTotal += device.weightKg;
      if (shelf.maxWeightKg !== null && shelfWeightTotal > shelf.maxWeightKg) {
        const note = unweighed > 0 ? ` (not counting ${unweighed} device${unweighed === 1 ? "" : "s"} with no published weight)` : "";
        errors.push({
          deviceId: devicePlacement.deviceId,
          kind: "weight_exceeds_shelf",
          message: `Adding ${device.name} brings ${shelf.name}'s total to ${shelfWeightTotal}kg, over its ${shelf.maxWeightKg}kg limit${note}.`,
        });
      }
    }

    // Width-fit across the shelf's face — devices and keystones together,
    // sorted by real position. Each of the three real checks below is
    // independently gated on what's actually known, not skipped as a
    // whole item the way depth/weight are: an item's OWN width being
    // unmeasured (true for every real seeded device today) doesn't mean
    // nothing about it can be checked — its left-ear clearance only
    // needs its position, not its width, so that stays checkable even
    // when the item's width is a real, honest unknown.
    type FaceItem = { id: string; name: string; kind: ItemKind; xPositionMm: number; widthMm: number | null };
    const faceItems: FaceItem[] = [];

    for (const devicePlacement of placement.placedDevices) {
      const device = getPlaceableDevice(devicePlacement.deviceId);
      if (!device || devicePlacement.xPositionMm === undefined) continue; // already reported above, or not yet positioned
      // A board's width on the face includes its cable allowance: nothing
      // else may sit there.
      faceItems.push({ id: device.id, name: device.name, kind: "device", xPositionMm: devicePlacement.xPositionMm, widthMm: faceWidthOf(device) });
    }
    for (const keystonePlacement of placement.placedKeystones ?? []) {
      const keystone = getKeystone(keystonePlacement.keystoneId);
      if (!keystone) {
        errors.push({
          deviceId: keystonePlacement.keystoneId,
          kind: "collision",
          message: `Keystone ${keystonePlacement.keystoneId} not found in library.`,
        });
        continue;
      }
      if (keystone.id === FAN_ID && !shelfIsPanel(shelf.id)) {
        errors.push({
          deviceId: keystone.id,
          kind: "needs_panel",
          message: `${keystone.name} goes on a panel — behind ${shelf.name}'s faceplate, the tray is in its way.`,
        });
      }
      faceItems.push({ id: keystone.id, name: keystone.name, kind: "keystone", xPositionMm: keystonePlacement.xPositionMm, widthMm: keystone.widthMm });
    }

    faceItems.sort((a, b) => a.xPositionMm - b.xPositionMm);

    for (let i = 0; i < faceItems.length; i++) {
      const item = faceItems[i];

      // Left-ear clearance — needs only the item's real position, not its
      // width, so this runs even for an item whose width is unmeasured.
      const edgeMargin = edgeMarginFor(item.kind, rackProfile);
      if (i === 0 && item.xPositionMm < edgeMargin - EPS) {
        errors.push({
          deviceId: item.id,
          kind: "insufficient_ear_clearance",
          message: `${item.name} sits ${item.xPositionMm}mm from ${shelf.name}'s left edge — needs at least ${edgeMargin}mm.`,
        });
      }

      if (item.widthMm === null) continue; // can't check anything that needs this item's own width

      const itemEndMm = item.xPositionMm + item.widthMm;

      // Right-ear clearance and the harder "doesn't fit at all" case both
      // need a real usable_width_mm — unmeasured for six of the seven
      // real seeded shelves, so both are genuinely unchecked rather than
      // guessed for most shelves today, same treatment maxWeightKg's
      // null already gets above.
      if (shelf.usableWidthMm !== null) {
        if (itemEndMm > shelf.usableWidthMm + EPS) {
          errors.push({
            deviceId: item.id,
            kind: "exceeds_shelf_face_width",
            message: `${item.name} (ending at ${itemEndMm}mm) doesn't fit within ${shelf.name}'s ${shelf.usableWidthMm}mm usable width at all.`,
          });
        } else if (itemEndMm > shelf.usableWidthMm - edgeMargin + EPS) {
          errors.push({
            deviceId: item.id,
            kind: "insufficient_ear_clearance",
            message: `${item.name} ends ${(shelf.usableWidthMm - itemEndMm).toFixed(1)}mm from ${shelf.name}'s right edge — needs at least ${edgeMargin}mm.`,
          });
        }
      }

      // Neighbor spacing — only needs this item's own end position and
      // the next item's real start position, not the next item's width.
      const next = faceItems[i + 1];
      const gap = next ? gapBetween(item.kind, next.kind, rackProfile) : 0;
      if (next && itemEndMm + gap > next.xPositionMm + EPS) {
        errors.push({
          deviceId: next.id,
          kind: "insufficient_spacing",
          message: `${next.name} is too close to ${item.name} — needs at least ${gap}mm between them.`,
        });
      }
    }

    occupied.push({ shelfId: placement.shelfId, startU: placement.startU, endU });
  }

  return { valid: errors.length === 0, errors };
}
