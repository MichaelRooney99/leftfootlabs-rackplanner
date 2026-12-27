import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXAMPLE_RACK } from "./exampleRack";
import { loadSavedRack } from "./savedRack";
import { FACE_WIDTH } from "./trayFit";

// Widths along the face, as the catalog has them (a board's includes the
// room its side cables need).
const WIDTH: Record<string, number> = {
  "lenovo-thinkcentre-m920q": 179,
  "netgear-gs308e": 158,
  "raspberry-pi-5": 56 + 25,
  "orange-pi-zero-3": 55,
  "keystone-stacked-pair": 22.2,
  "keystone-cable-clip-pair": 22.2,
  "keystone-cable-clip": 15,
  "keystone-blank": 15,
  "cable-window-clip": 38,
};

describe("the example rack", () => {
  it("fills all five units, one shelf each", () => {
    expect(EXAMPLE_RACK.rackSizeU).toBe(5);
    expect(EXAMPLE_RACK.placedShelves.map((p) => p.startU).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("only uses parts the catalog has", () => {
    const seed = readFileSync(new URL("../../../backend/src/db/seed.ts", import.meta.url), "utf8");
    for (const id of Object.keys(WIDTH)) expect(seed).toContain(`"${id}"`);
    const used = EXAMPLE_RACK.placedShelves.flatMap((p) => [...p.placedDevices.map((d) => d.deviceId), ...(p.placedKeystones ?? []).map((k) => k.keystoneId)]);
    expect(new Set(used)).toEqual(new Set(Object.keys(WIDTH)));
  });

  it("fits: every gap and edge margin is kept on every shelf", () => {
    for (const { placedDevices, placedKeystones } of EXAMPLE_RACK.placedShelves) {
      const items = [
        ...placedDevices.map((d) => ({ x: d.xPositionMm!, width: WIDTH[d.deviceId], device: true })),
        ...(placedKeystones ?? []).map((k) => ({ x: k.xPositionMm, width: WIDTH[k.keystoneId], device: false })),
      ].sort((a, b) => a.x - b.x);
      const last = items[items.length - 1];
      expect(items[0].x).toBeGreaterThanOrEqual(items[0].device ? 2.5 : 1.3);
      expect(FACE_WIDTH - (last.x + last.width)).toBeGreaterThanOrEqual((last.device ? 2.5 : 1.3) - 1e-6);
      items.slice(1).forEach((item, i) => {
        const before = items[i];
        const gap = before.device && item.device ? 4 : before.device || item.device ? 3 : 2;
        expect(item.x - (before.x + before.width)).toBeGreaterThanOrEqual(gap - 1e-6);
      });
    }
  });

  it("survives being saved and loaded", () => {
    expect(loadSavedRack({ getItem: () => JSON.stringify(EXAMPLE_RACK) })).toEqual(EXAMPLE_RACK);
  });
});
