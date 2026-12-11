import type { PlacedShelf } from "./api";

// Pulled out of RackBuilder as a pure function so it can be tested
// without rendering the page — the bug it fixes (12, #1) was invisible
// to every existing test because the removal logic lived inline in a
// component.
//
// The bug: removal filtered on id alone, so removing one of three
// identical keystones removed all three. Matching on id + xPositionMm
// fixes the normal case, but not all of it — every seeded device has
// widthMm = null, and the overlap guard deliberately doesn't guess about
// unmeasured widths, so two identical devices CAN sit at the same
// position. Removing only the first match (by index) is the version
// that's correct in every case: one click, one item.
export function removePlacedItem(
  placedShelves: PlacedShelf[],
  startU: number,
  kind: "device" | "keystone",
  id: string,
  xPositionMm: number
): PlacedShelf[] {
  return placedShelves.map((p) => {
    if (p.startU !== startU) return p;

    if (kind === "device") {
      const index = p.placedDevices.findIndex(
        (pd) => pd.deviceId === id && (pd.xPositionMm ?? 0) === xPositionMm
      );
      if (index === -1) return p;
      return { ...p, placedDevices: p.placedDevices.filter((_, i) => i !== index) };
    }

    const keystones = p.placedKeystones ?? [];
    const index = keystones.findIndex((pk) => pk.keystoneId === id && pk.xPositionMm === xPositionMm);
    if (index === -1) return p;
    return { ...p, placedKeystones: keystones.filter((_, i) => i !== index) };
  });
}

// Identifies one placed item: which shelf, what it is, and where it sits.
// Position is part of the identity for the same reason it is in
// removePlacedItem — id alone can't tell identical keystones apart.
export interface PlacedItemRef {
  startU: number;
  kind: "device" | "keystone";
  id: string;
  xPositionMm: number;
}

// Moves one item to a new position, on the same shelf or a different one
// (12, #2). Built as remove-then-add on purpose, reusing removePlacedItem,
// so a move can never remove more than the one item it was asked to —
// the exact bug 12 #1 just fixed. If the item isn't found, nothing
// changes: a move must never duplicate an item by adding without removing.
export function movePlacedItem(
  placedShelves: PlacedShelf[],
  from: PlacedItemRef,
  toStartU: number,
  toXPositionMm: number
): PlacedShelf[] {
  const removed = removePlacedItem(placedShelves, from.startU, from.kind, from.id, from.xPositionMm);
  const sourceIndex = placedShelves.findIndex((p) => p.startU === from.startU);
  if (sourceIndex === -1 || removed[sourceIndex] === placedShelves[sourceIndex]) return placedShelves;
  if (!removed.some((p) => p.startU === toStartU)) return placedShelves;

  return removed.map((p) => {
    if (p.startU !== toStartU) return p;
    return from.kind === "device"
      ? { ...p, placedDevices: [...p.placedDevices, { deviceId: from.id, xPositionMm: toXPositionMm }] }
      : { ...p, placedKeystones: [...(p.placedKeystones ?? []), { keystoneId: from.id, xPositionMm: toXPositionMm }] };
  });
}
