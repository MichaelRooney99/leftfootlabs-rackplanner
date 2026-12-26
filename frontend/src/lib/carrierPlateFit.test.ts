import { beforeAll, describe, expect, it } from "vitest";
import type { Manifold as ManifoldT, ManifoldToplevel } from "manifold-3d";
import type { Device, PlacedShelf } from "./api";
import { BOARD_LAYOUTS, RASPBERRY_PI_B } from "./boardLayouts";
import { BOARD_FRONT_Y, placedCarrierPlates, plateFootholds, plateSlots } from "./carrierPlateFit";
import { FACE_WIDTH, GRID_TOP_Z } from "./trayFit";
import { generateCarrierPlate } from "../../scripts/carrierPlate";
import { generateTray, gridPoints, loadManifold } from "../../scripts/trayGeometry";

describe("the footholds a carrier plate bolts to", () => {
  it.each(BOARD_LAYOUTS.map((l) => [l.id, l] as const))("are real ones, inside its slots, wherever the board sits: %s", (_id, layout) => {
    const real = gridPoints(200);
    const reach = FACE_WIDTH / 2 - layout.widthMm / 2;
    const slots = plateSlots(layout);
    for (let x = -reach; x <= reach; x += 0.5) {
      const footholds = plateFootholds(layout, x);
      expect(footholds).toHaveLength(2);
      for (const [fx, fy] of footholds) {
        expect(real.some(([gx, gy]) => Math.hypot(gx - fx, gy - fy) < 0.01)).toBe(true);
        const slot = slots.find((s) => Math.abs(BOARD_FRONT_Y + s.y - fy) < 1e-6)!;
        expect(fx - x).toBeGreaterThanOrEqual(slot.from - 1e-6);
        expect(fx - x).toBeLessThanOrEqual(slot.to + 1e-6);
      }
    }
  });
});

describe("where the preview puts a carrier plate", () => {
  const pi = { id: "pi", name: "Pi", widthMm: 56, depthMm: 85, board: { layoutId: RASPBERRY_PI_B.id, cableSide: "left" } } as Device;
  const placement = { shelfId: "t", startU: 1, placedDevices: [{ deviceId: "pi", xPositionMm: 2.5 }, { deviceId: "pc", xPositionMm: 100 }] } as PlacedShelf;
  const plates = placedCarrierPlates(placement, new Map([["pi", pi], ["pc", { id: "pc", board: null } as Device]]));
  let wasm: ManifoldToplevel;
  let tray: ManifoldT;
  beforeAll(async () => {
    wasm = await loadManifold();
    tray = await generateTray(125);
  });

  it("is one per board, past its cable room: a Pi at 2.5mm is centred 55.5mm along the face", () => {
    expect(plates).toHaveLength(1);
    expect(plates[0].trayX).toBeCloseTo(2.5 + 25 + 28 - FACE_WIDTH / 2);
  });

  it("rests on the tray's footholds without cutting into it, screws clear through its slots", async () => {
    const plate = (await generateCarrierPlate(RASPBERRY_PI_B)).translate([plates[0].trayX, BOARD_FRONT_Y, GRID_TOP_Z]);
    expect(plate.intersect(tray).volume()).toBeLessThan(0.01);
    expect(plate.translate([0, 0, -0.2]).intersect(tray).volume()).toBeGreaterThan(1); // resting, not floating
    for (const [x, y] of plates[0].footholds) {
      const screw = wasm.Manifold.cylinder(3, 1.5, 1.5, 32).translate([x, y, GRID_TOP_Z]);
      expect(screw.intersect(plate).volume()).toBeLessThan(0.01);
    }
  });
});
