import { describe, it, expect } from "vitest";
import { fitDistance, type Vec3 } from "./cameraFit";

// Independent check: put the camera where fitDistance says, project all
// 8 corners with a plain look-at camera, and confirm every one lands
// inside the frame (normalized device coordinates within ±1).
function cornersInView(size: Vec3, direction: Vec3, fovDeg: number, aspect: number, distance: number) {
  const len = Math.hypot(...direction);
  const cam: Vec3 = [(direction[0] / len) * distance, (direction[1] / len) * distance, (direction[2] / len) * distance];
  const f: Vec3 = [-cam[0] / distance, -cam[1] / distance, -cam[2] / distance];
  const rRaw: Vec3 = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0];
  const rLen = Math.hypot(...rRaw);
  const r: Vec3 = [rRaw[0] / rLen, rRaw[1] / rLen, rRaw[2] / rLen];
  const u: Vec3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const tanV = Math.tan((fovDeg * Math.PI) / 360);
  let worst = 0;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        const v: Vec3 = [(sx * size[0]) / 2 - cam[0], (sy * size[1]) / 2 - cam[1], (sz * size[2]) / 2 - cam[2]];
        const depth = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
        const x = (v[0] * r[0] + v[1] * r[1] + v[2] * r[2]) / (depth * tanV * aspect);
        const y = (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / (depth * tanV);
        worst = Math.max(worst, Math.abs(x), Math.abs(y));
      }
  return worst; // ≤ 1 means every corner is on screen
}

const plate: Vec3 = [214, 44.4, 2.4]; // the real universal-tray faceplate
const previewDir: Vec3 = [0.2, 0.3, 1];

describe("fitDistance", () => {
  it("face-on, matches the textbook formula: half-width / tan(half horizontal FOV), plus the front face offset", () => {
    const aspect = 2;
    const tanH = Math.tan((30 * Math.PI) / 360) * aspect;
    expect(fitDistance(plate, [0, 0, 1], 30, aspect, 1)).toBeCloseTo(1.2 + 107 / tanH, 6);
  });

  it("keeps every corner of the real faceplate on screen at the preview's angled view (the bug this fixes)", () => {
    const d = fitDistance(plate, previewDir, 30, 844 / 320, 1);
    expect(cornersInView(plate, previewDir, 30, 844 / 320, d)).toBeCloseTo(1, 6); // touching the edge, not past it
  });

  it("also fits at phone width, by backing the camera off", () => {
    const wide = fitDistance(plate, previewDir, 30, 844 / 320);
    const narrow = fitDistance(plate, previewDir, 30, 340 / 320);
    expect(narrow).toBeGreaterThan(wide);
    expect(cornersInView(plate, previewDir, 30, 340 / 320, narrow)).toBeLessThan(1);
  });

  it("applies the margin as breathing room: everything lands inside the frame edge", () => {
    const d = fitDistance(plate, previewDir, 30, 2, 1.1);
    expect(cornersInView(plate, previewDir, 30, 2, d)).toBeLessThan(1);
  });
});
