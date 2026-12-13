import { describe, it, expect } from "vitest";
import { initialCursor, moveCursor, type CursorShelf } from "./placementCursor";

// Two real shelves: the universal tray (214mm usable) at U5 and an
// unmeasured shelf rendered at its 254mm stand-in width at U2.
const shelves: CursorShelf[] = [
  { startU: 2, faceWidthMm: 254 },
  { startU: 5, faceWidthMm: 214 },
];

describe("initialCursor", () => {
  it("starts a new part on the topmost shelf at the position it's given (the edge margin)", () => {
    expect(initialCursor(shelves, null, 2.5)).toEqual({ startU: 5, xMm: 2.5 });
  });

  it("starts a move exactly where the item already sits", () => {
    expect(initialCursor(shelves, { startU: 2, xPositionMm: 120 }, 8)).toEqual({ startU: 2, xMm: 120 });
  });

  it("returns null when no shelf is placed — nowhere to aim", () => {
    expect(initialCursor([], null, 8)).toBeNull();
  });
});

describe("moveCursor", () => {
  it("steps 2mm along the shelf per arrow press", () => {
    expect(moveCursor({ startU: 5, xMm: 50 }, "ArrowRight", false, shelves)).toEqual({ startU: 5, xMm: 52 });
    expect(moveCursor({ startU: 5, xMm: 50 }, "ArrowLeft", false, shelves)).toEqual({ startU: 5, xMm: 48 });
  });

  it("steps 10mm with Shift held", () => {
    expect(moveCursor({ startU: 5, xMm: 50 }, "ArrowRight", true, shelves)).toEqual({ startU: 5, xMm: 60 });
  });

  it("stops at both ends of the face instead of running off it", () => {
    expect(moveCursor({ startU: 5, xMm: 0 }, "ArrowLeft", false, shelves).xMm).toBe(0);
    expect(moveCursor({ startU: 5, xMm: 210 }, "ArrowRight", true, shelves).xMm).toBe(214);
  });

  it("jumps to the shelf above or below, keeping the same position", () => {
    expect(moveCursor({ startU: 2, xMm: 100 }, "ArrowUp", false, shelves)).toEqual({ startU: 5, xMm: 100 });
    expect(moveCursor({ startU: 5, xMm: 100 }, "ArrowDown", false, shelves)).toEqual({ startU: 2, xMm: 100 });
  });

  it("clamps the position when jumping onto a narrower shelf", () => {
    expect(moveCursor({ startU: 2, xMm: 240 }, "ArrowUp", false, shelves)).toEqual({ startU: 5, xMm: 214 });
  });

  it("does nothing past the top or bottom shelf rather than wrapping around", () => {
    const top = { startU: 5, xMm: 40 };
    const bottom = { startU: 2, xMm: 40 };
    expect(moveCursor(top, "ArrowUp", false, shelves)).toBe(top);
    expect(moveCursor(bottom, "ArrowDown", false, shelves)).toBe(bottom);
  });

  it("stops a face with an odd width at its last 2mm step", () => {
    const odd: CursorShelf[] = [{ startU: 1, faceWidthMm: 222.5 }];
    expect(moveCursor({ startU: 1, xMm: 220 }, "ArrowRight", true, odd).xMm).toBe(222);
  });
});
