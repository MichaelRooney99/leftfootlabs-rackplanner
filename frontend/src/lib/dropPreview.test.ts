import { describe, it, expect } from "vitest";
import { firstCleanSpot, previewDrop, type DropPreviewInput } from "./dropPreview";
import type { FaceGaps } from "./faceGaps";

// The rack profile's real gaps.
const GAPS: FaceGaps = { minSpacingMm: 4, edgeMarginMm: 2.5, deviceKeystoneGapMm: 3, keystoneGapMm: 2, keystoneEdgeMarginMm: 1.3 };

// A 214mm face, a 14.5mm-wide device, 2mm grid. Positions in these tests
// are picked more than a millimetre (half a grid step) from any exact
// clearance spot, so plain grid snapping applies — the magnetic snap has
// its own tests below.
function input(overrides: Partial<DropPreviewInput> = {}): DropPreviewInput {
  return {
    rawMm: 50,
    gridMm: 2,
    faceWidthMm: 214,
    usableWidthMm: 214,
    gaps: GAPS,
    kind: "device",
    widthMm: 14.5,
    existingItems: [],
    ...overrides,
  };
}

describe("previewDrop", () => {
  it("snaps to the same 2mm grid the real drop uses", () => {
    expect(previewDrop(input({ rawMm: 50.9 })).xPositionMm).toBe(50);
    expect(previewDrop(input({ rawMm: 51.1 })).xPositionMm).toBe(52);
  });

  it("is ok in open space with clearance on every side", () => {
    expect(previewDrop(input()).status).toBe("ok");
  });

  it("blocks a device over a panel, and says why", () => {
    const result = previewDrop(input({ needsTray: true }));
    expect(result.status).toBe("blocked");
    expect(result.reason).toMatch(/needs a tray/i);
  });

  it("blocks an item that would run past the usable width: 208 + 14.5 = 222.5", () => {
    const result = previewDrop(input({ rawMm: 208 }));
    expect(result.status).toBe("blocked");
    expect(result.reason).toContain("222.5mm");
  });

  it("blocks a drop past the rendered face entirely", () => {
    expect(previewDrop(input({ rawMm: 230 })).status).toBe("blocked");
  });

  it("blocks a drop that overlaps an existing item", () => {
    const existing = [{ kind: "device" as const, xPositionMm: 40, widthMm: 14.5 }];
    expect(previewDrop(input({ rawMm: 46, existingItems: existing })).status).toBe("blocked");
  });

  it("warns about the left edge margin only for the leftmost item", () => {
    expect(previewDrop(input({ rawMm: 1 })).status).toBe("warning"); // snaps to 2mm, under the 2.5mm margin
    expect(previewDrop(input({ rawMm: 4 })).status).toBe("ok");
  });

  it("warns about the right edge margin when it fits but sits too close to the edge", () => {
    const result = previewDrop(input({ rawMm: 198.2 })); // snaps to 198, ends 212.5, only 1.5mm from 214
    expect(result.status).toBe("warning");
    expect(result.reason).toContain("right edge");
  });

  it("warns when too close to a neighbor on either side", () => {
    const existing = [{ kind: "device" as const, xPositionMm: 40, widthMm: 14.5 }]; // occupies 40–54.5
    expect(previewDrop(input({ rawMm: 56.6, existingItems: existing })).reason).toContain("left"); // 56: 1.5mm gap
    expect(previewDrop(input({ rawMm: 24, existingItems: existing })).reason).toContain("right"); // ends 38.5: 1.5mm gap
  });

  it("uses the gap for what's on each side: 3mm between a device and a keystone, 2mm between keystones", () => {
    const keystone = [{ kind: "keystone" as const, xPositionMm: 40, widthMm: 15 }]; // occupies 40–55
    // A device needs 3mm from a keystone: 57 (2mm) warns, 58 (3mm) is fine.
    expect(previewDrop(input({ rawMm: 56.6, existingItems: keystone })).reason).toBe("Needs 3mm from the item to its left");
    expect(previewDrop(input({ rawMm: 58, existingItems: keystone })).status).toBe("ok");
    // A keystone needs only 2mm from another keystone.
    expect(previewDrop(input({ kind: "keystone", widthMm: 15, rawMm: 57, existingItems: keystone })).status).toBe("ok");
  });

  it("a keystone's edge margin is 1.3mm, a device's 2.5mm", () => {
    expect(previewDrop(input({ kind: "keystone", widthMm: 15, rawMm: 1.4 })).xPositionMm).toBe(1.3);
    expect(previewDrop(input({ kind: "keystone", widthMm: 15, rawMm: 1.4 })).status).toBe("ok");
    expect(previewDrop(input({ kind: "device", rawMm: 1.6 })).xPositionMm).toBe(2.5); // snaps to the device's own margin
  });

  it("snaps to an exact clearance spot within half a grid step, instead of the grid", () => {
    const existing = [{ kind: "device" as const, xPositionMm: 40, widthMm: 14.5 }]; // ends 54.5; 4mm gap → 58.5
    expect(previewDrop(input({ rawMm: 58, existingItems: existing })).xPositionMm).toBe(58.5);
    expect(previewDrop(input({ rawMm: 58, existingItems: existing })).status).toBe("ok");
    // Further than half a grid step away, the grid wins.
    expect(previewDrop(input({ rawMm: 60, existingItems: existing })).xPositionMm).toBe(60);
  });

  it("lands the real M920q layout on a 208mm face with zero slack: pair at 1.3, M920q at exactly 26.5", () => {
    const pair = [{ kind: "keystone" as const, xPositionMm: 1.3, widthMm: 22.2 }];
    const m920q = (rawMm: number) => previewDrop(input({ faceWidthMm: 208, usableWidthMm: 208, widthMm: 179, rawMm, existingItems: pair }));
    // 26.5 is both 3mm clear of the pair and 2.5mm clear of the right edge —
    // the one spot that fits, and the drop snaps to it from either side.
    expect(m920q(26.3)).toMatchObject({ xPositionMm: 26.5, status: "ok" });
    expect(m920q(26.9)).toMatchObject({ xPositionMm: 26.5, status: "ok" });
    // Outside the snap, it's too close to one or the other.
    expect(m920q(27.8).status).toBe("warning");
    expect(m920q(25.2).status).toBe("warning");
  });

  it("doesn't guess about unmeasured widths, same as validate.ts", () => {
    // Dragged item unmeasured: no overflow, right-ear or right-neighbor warnings possible.
    expect(previewDrop(input({ rawMm: 208, widthMm: null })).status).toBe("ok");
    // Shelf usable width unmeasured: no overflow warning.
    expect(previewDrop(input({ rawMm: 208, usableWidthMm: null, faceWidthMm: 254 })).status).toBe("ok");
  });
});

describe("firstCleanSpot", () => {
  // One clip and seven stacked pairs, 1.3 to 185.7mm of a 208mm face.
  const nearlyFull = [
    { kind: "keystone" as const, xPositionMm: 1.3, widthMm: 15 },
    ...Array.from({ length: 7 }, (_, i) => ({ kind: "keystone" as const, xPositionMm: 18.3 + 24.2 * i, widthMm: 22.2 })),
  ];
  const tray = { gridMm: 0.5, faceWidthMm: 208, usableWidthMm: 208, gaps: GAPS };

  it("finds nothing when what's left is too narrow, rather than a spot that breaks a gap", () => {
    // 22.3mm is left, but a pair needs 2mm before it and 1.3 after.
    expect(firstCleanSpot({ ...tray, kind: "keystone", widthMm: 22.2, existingItems: nearlyFull })).toBeNull();
    expect(firstCleanSpot({ ...tray, kind: "device", widthMm: 179, existingItems: nearlyFull })).toBeNull();
    // A single jack still goes in, exactly 2mm along.
    expect(firstCleanSpot({ ...tray, kind: "keystone", widthMm: 15, existingItems: nearlyFull })).toBeCloseTo(187.7);
  });

  it("starts at the edge margin on an empty face, and finds none for a device over a panel", () => {
    expect(firstCleanSpot({ ...tray, kind: "device", widthMm: 179, existingItems: [] })).toBe(2.5);
    expect(firstCleanSpot({ ...tray, kind: "device", widthMm: 20, existingItems: [], needsTray: true })).toBeNull();
  });
});
