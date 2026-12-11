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
