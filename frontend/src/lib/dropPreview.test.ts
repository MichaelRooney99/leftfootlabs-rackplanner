import { describe, it, expect } from "vitest";
import { previewDrop, type DropPreviewInput } from "./dropPreview";

// Real numbers: the universal tray (214mm usable), a standard keystone
// (14.5mm wide), the rack profile's 8mm minimum spacing, 2mm grid.
function input(overrides: Partial<DropPreviewInput> = {}): DropPreviewInput {
  return {
    rawMm: 50,
    gridMm: 2,
    faceWidthMm: 214,
    usableWidthMm: 214,
    minSpacingMm: 8,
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

  it("warns when the item would run past the usable width (the screenshot case: 208 + 14.5 = 222.5)", () => {
    const result = previewDrop(input({ rawMm: 208 }));
    expect(result.status).toBe("warning");
    expect(result.reason).toContain("222.5mm");
  });

  it("blocks a drop past the rendered face entirely", () => {
    expect(previewDrop(input({ rawMm: 230 })).status).toBe("blocked");
  });

  it("blocks a drop that overlaps an existing item", () => {
    const existing = [{ xPositionMm: 40, widthMm: 14.5 }];
    expect(previewDrop(input({ rawMm: 46, existingItems: existing })).status).toBe("blocked");
  });

  it("warns about left-ear clearance only for the leftmost item", () => {
    expect(previewDrop(input({ rawMm: 4 })).status).toBe("warning");
  });

  it("warns about right-ear clearance when it fits but sits too close to the edge", () => {
    const result = previewDrop(input({ rawMm: 196 })); // ends 210.5, only 3.5mm from 214
    expect(result.status).toBe("warning");
    expect(result.reason).toContain("right ear");
  });

  it("warns when too close to a neighbor on either side", () => {
    const existing = [{ xPositionMm: 40, widthMm: 14.5 }]; // occupies 40–54.5
    expect(previewDrop(input({ rawMm: 58, existingItems: existing })).reason).toContain("left"); // 3.5mm gap
    expect(previewDrop(input({ rawMm: 20, existingItems: existing })).reason).toContain("right"); // ends 34.5, 5.5mm gap
  });

  it("doesn't guess about unmeasured widths, same as validate.ts", () => {
    // Dragged item unmeasured: no overflow, right-ear or right-neighbor warnings possible.
    expect(previewDrop(input({ rawMm: 208, widthMm: null })).status).toBe("ok");
    // Shelf usable width unmeasured: no overflow warning.
    expect(previewDrop(input({ rawMm: 208, usableWidthMm: null, faceWidthMm: 254 })).status).toBe("ok");
  });
});
