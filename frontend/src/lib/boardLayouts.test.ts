import { describe, it, expect } from "vitest";
import { BOARD_LAYOUTS, RASPBERRY_PI_B, boardLayoutById } from "./boardLayouts";

describe("board layouts", () => {
  it("are the ones the backend's catalog names (BOARD_LAYOUT_IDS in backend/src/db/seed.ts)", () => {
    // The same list as the backend's own test. Change both together.
    expect(BOARD_LAYOUTS.map((layout) => layout.id)).toEqual(["raspberry-pi-model-b"]);
  });

  it("have unique ids, and every hole inside its board", () => {
    expect(new Set(BOARD_LAYOUTS.map((l) => l.id)).size).toBe(BOARD_LAYOUTS.length);
    for (const layout of BOARD_LAYOUTS) {
      for (const [x, y] of layout.holes) {
        const r = layout.holeDiameterMm / 2;
        expect(x - r).toBeGreaterThan(0);
        expect(x + r).toBeLessThan(layout.widthMm);
        expect(y - r).toBeGreaterThan(0);
        expect(y + r).toBeLessThan(layout.depthMm);
      }
      expect(layout.sources.length).toBeGreaterThan(0);
    }
  });

  it("are found by id, and an unknown id finds nothing", () => {
    expect(boardLayoutById("raspberry-pi-model-b")).toBe(RASPBERRY_PI_B);
    expect(boardLayoutById("no-such-layout")).toBeUndefined();
  });

  it("put the Pi's holes 23.5 and 81.5mm back from its port edge", () => {
    expect([...new Set(RASPBERRY_PI_B.holes.map(([, y]) => y))]).toEqual([23.5, 81.5]);
  });
});
