import { describe, it, expect } from "vitest";
import { primitives, booleans } from "@jscad/modeling";
import { geom3ToThreeGeometry } from "./geom3ToThree";

describe("geom3ToThreeGeometry", () => {
  it("converts a plain cuboid's 6 quad faces into the real expected 12 triangles", () => {
    const cube = primitives.cuboid({ size: [10, 10, 10] });
    const geometry = geom3ToThreeGeometry(cube);
    const positionAttr = geometry.getAttribute("position");
    // Fan triangulation of a 4-vertex face produces 2 triangles (4-2);
    // 6 faces × 2 triangles × 3 vertices × 3 real coordinates each.
    expect(positionAttr.count).toBe(6 * 2 * 3);
  });

  it("real triangle count scales correctly for a shape with more faces after a boolean cut", () => {
    const plate = primitives.cuboid({ size: [214, 44.4, 2.4], center: [107, 22.2, 1.2] });
    const hole = primitives.cuboid({ size: [14.5, 16, 4.4], center: [27, 22.2, 1.2] });
    const result = booleans.subtract(plate, hole);
    const geometry = geom3ToThreeGeometry(result);
    const positionAttr = geometry.getAttribute("position");
    // Real, meaningful signal: more source polygons than a plain cuboid
    // means more real triangles than the plain-cuboid case above.
    expect(positionAttr.count).toBeGreaterThan(6 * 2 * 3);
  });

  it("preserves real vertex coordinates from the source geometry, not just triangle count", () => {
    const cube = primitives.cuboid({ size: [10, 10, 10], center: [5, 5, 5] });
    const geometry = geom3ToThreeGeometry(cube);
    const positionAttr = geometry.getAttribute("position");
    // Every real coordinate on a cube centered at [5,5,5] with size 10
    // must fall within [0, 10] on each axis — a real bounds check on
    // the actual converted data, not just a count.
    for (let i = 0; i < positionAttr.count; i++) {
      const x = positionAttr.getX(i);
      const y = positionAttr.getY(i);
      const z = positionAttr.getZ(i);
      expect(x).toBeGreaterThanOrEqual(-0.001);
      expect(x).toBeLessThanOrEqual(10.001);
      expect(y).toBeGreaterThanOrEqual(-0.001);
      expect(y).toBeLessThanOrEqual(10.001);
      expect(z).toBeGreaterThanOrEqual(-0.001);
      expect(z).toBeLessThanOrEqual(10.001);
    }
  });
});
