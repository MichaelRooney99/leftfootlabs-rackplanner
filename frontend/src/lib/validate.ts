import { isPanel } from "./trayFit";
import type { Device, Keystone, PlacedShelf, RackProfile, Shelf, ValidationError, ValidationResult } from "./api";
import { edgeMarginFor, gapBetween, type ItemKind } from "./faceGaps";
import { depthOnTrayOf, faceWidthOf, shelfHasMountingGrid } from "./boardFootprint";
import { driveMountOf } from "./drives";
import { isFan } from "./fan";

// Positions are rounded to 0.01mm; an exact fit (an item ending right on
// the edge margin) must not fail by a float hair.
const EPS = 0.001;

// Faithful client-side port of backend/src/db/validate.ts's validateLayout
// — same checks, same order, same messages — but reading from fetched
// data (shelvesById/devicesById/keystonesById/rackProfile) instead of
// database lookups. This exists specifically so the pre-check the person
// sees while building a layout matches what the server will actually
// enforce at save time, rather than a second, hand-approximated set of
// rules that could quietly drift from the real one. Any change to the
// backend's validateLayout should be mirrored here — there's no way to
// share the implementation directly across a database-backed function
// and a fetched-data function without a much bigger refactor than this
// warrants right now.
export function validateLayoutClient(
  rackSizeU: number,
  placedShelves: PlacedShelf[],
  shelvesById: Map<string, Shelf>,
  devicesById: Map<string, Device>,
  keystonesById: Map<string, Keystone>,
  rackProfile: RackProfile
): ValidationResult {
  const errors: ValidationError[] = [];
  const occupied: { shelfId: string; startU: number; endU: number }[] = [];

  for (const placement of placedShelves) {
    const shelf = shelvesById.get(placement.shelfId);
    if (!shelf) {
      errors.push({
        deviceId: placement.shelfId,
        kind: "collision",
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

    let shelfWeightTotal = 0;
    let unweighed = 0;
    for (const devicePlacement of placement.placedDevices) {
      const device = devicesById.get(devicePlacement.deviceId);
      if (!device) {
        errors.push({
          deviceId: devicePlacement.deviceId,
          kind: "collision",
          message: `Device ${devicePlacement.deviceId} not found in library.`,
        });
        continue;
      }

      // A panel has nothing behind its face to stand on, so one message says
      // that, in place of a 0mm depth limit or a missing grid.
      const drive = driveMountOf(device.id);
      const onPanel = isPanel(shelf.id);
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

      const depthOnTray = depthOnTrayOf(device);
      if (!onPanel && depthOnTray > shelf.maxDepthMm) {
        const what = device.board || drive ? `${depthOnTray}mm deep with its cable room` : `${device.depthMm}mm deep`;
        errors.push({
          deviceId: devicePlacement.deviceId,
          kind: "depth_exceeds_shelf",
          message: `${device.name} (${what}) exceeds ${shelf.name}'s ${shelf.maxDepthMm}mm depth limit.`,
        });
      }

      // No published weight: left out of the total, and the message says
      // so, rather than counted as 0kg. Same as the backend.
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
      const device = devicesById.get(devicePlacement.deviceId);
      if (!device || devicePlacement.xPositionMm === undefined) continue;
      // A board's width here includes its cable allowance.
      faceItems.push({ id: device.id, name: device.name, kind: "device", xPositionMm: devicePlacement.xPositionMm, widthMm: faceWidthOf(device) });
    }
    for (const keystonePlacement of placement.placedKeystones ?? []) {
      const keystone = keystonesById.get(keystonePlacement.keystoneId);
      if (!keystone) {
        errors.push({
          deviceId: keystonePlacement.keystoneId,
          kind: "collision",
          message: `Keystone ${keystonePlacement.keystoneId} not found in library.`,
        });
        continue;
      }
      if (isFan(keystone.id) && !isPanel(shelf.id)) {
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

      const edgeMargin = edgeMarginFor(item.kind, rackProfile);
      if (i === 0 && item.xPositionMm < edgeMargin - EPS) {
        errors.push({
          deviceId: item.id,
          kind: "insufficient_ear_clearance",
          message: `${item.name} sits ${item.xPositionMm}mm from ${shelf.name}'s left edge — needs at least ${edgeMargin}mm.`,
        });
      }

      if (item.widthMm === null) continue;

      const itemEndMm = item.xPositionMm + item.widthMm;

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
