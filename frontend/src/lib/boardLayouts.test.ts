import { describe, it, expect } from "vitest";
import { BOARD_LAYOUTS, LATTEPANDA_3_DELTA, LIBRE_LA_FRITE, ODROID_M1S, ODROID_N2_PLUS, ORANGE_PI_5, ORANGE_PI_5_PLUS, ORANGE_PI_ZERO_3, RADXA_ROCK_5B, LATTEPANDA_IOTA, LATTEPANDA_ALPHA, LATTEPANDA_SIGMA, ORANGE_PI_89, RASPBERRY_PI_B, STANDOFF_HEIGHTS, boardLayoutById } from "./boardLayouts";

describe("board layouts", () => {
  it("are the ones the backend's catalog names (BOARD_LAYOUT_IDS in backend/src/db/seed.ts)", () => {
    // The same list as the backend's own test. Change both together.
    expect(BOARD_LAYOUTS.map((layout) => layout.id)).toEqual(["raspberry-pi-model-b", "odroid-m1s", "libre-la-frite", "odroid-n2-plus", "lattepanda-3-delta", "orange-pi-zero-3", "orange-pi-5", "orange-pi-5-plus", "radxa-rock-5b", "lattepanda-iota", "lattepanda-alpha", "lattepanda-sigma", "orange-pi-89"]);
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
      if (layout.mount.kind === "standoffs") expect(STANDOFF_HEIGHTS).toContain(layout.mount.heightMm);
      else expect(layout.standInPorts).toBeNull(); // no stand-in for a board on its own heatsink
      // no hole inside a notch
      for (const [x0, y0, x1, y1] of layout.notches) {
        for (const [x, y] of layout.holes) expect(x > x0 && x < x1 && y > y0 && y < y1).toBe(false);
      }
    }
  });

  it("are found by id, and an unknown id finds nothing", () => {
    expect(boardLayoutById("raspberry-pi-model-b")).toBe(RASPBERRY_PI_B);
    expect(boardLayoutById("odroid-m1s")).toBe(ODROID_M1S);
    expect(boardLayoutById("libre-la-frite")).toBe(LIBRE_LA_FRITE);
    expect(boardLayoutById("odroid-n2-plus")).toBe(ODROID_N2_PLUS);
    expect(boardLayoutById("lattepanda-3-delta")).toBe(LATTEPANDA_3_DELTA);
    expect(boardLayoutById("orange-pi-zero-3")).toBe(ORANGE_PI_ZERO_3);
    expect(boardLayoutById("orange-pi-5")).toBe(ORANGE_PI_5);
    expect(boardLayoutById("orange-pi-5-plus")).toBe(ORANGE_PI_5_PLUS);
    expect(boardLayoutById("radxa-rock-5b")).toBe(RADXA_ROCK_5B);
    expect(boardLayoutById("lattepanda-iota")).toBe(LATTEPANDA_IOTA);
    expect(boardLayoutById("lattepanda-alpha")).toBe(LATTEPANDA_ALPHA);
    expect(boardLayoutById("lattepanda-sigma")).toBe(LATTEPANDA_SIGMA);
    expect(boardLayoutById("orange-pi-89")).toBe(ORANGE_PI_89);
    expect(boardLayoutById("no-such-layout")).toBeUndefined();
  });

  it("put the Pi's holes 23.5 and 81.5mm back from its port edge", () => {
    expect([...new Set(RASPBERRY_PI_B.holes.map(([, y]) => y))]).toEqual([23.5, 81.5]);
  });
});
