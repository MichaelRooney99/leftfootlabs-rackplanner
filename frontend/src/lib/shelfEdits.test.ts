import { describe, it, expect } from "vitest";
import { removePlacedItem } from "./shelfEdits";
import type { PlacedShelf } from "./api";

function shelfWith(overrides: Partial<PlacedShelf> = {}): PlacedShelf {
  return { shelfId: "tray", startU: 1, placedDevices: [], placedKeystones: [], ...overrides };
}

describe("removePlacedItem", () => {
  it("removes only the clicked keystone when several identical ones are on the shelf (the 12 #1 bug)", () => {
    const before = [
      shelfWith({
        placedKeystones: [
          { keystoneId: "cat6", xPositionMm: 10 },
          { keystoneId: "cat6", xPositionMm: 40 },
          { keystoneId: "cat6", xPositionMm: 70 },
        ],
      }),
    ];
    const after = removePlacedItem(before, 1, "keystone", "cat6", 40);
    expect(after[0].placedKeystones).toEqual([
      { keystoneId: "cat6", xPositionMm: 10 },
      { keystoneId: "cat6", xPositionMm: 70 },
    ]);
  });

  it("removes only one of two identical devices stacked at the same position (unmeasured widths allow this)", () => {
    const before = [
      shelfWith({
        placedDevices: [
          { deviceId: "mini-pc", xPositionMm: 20 },
          { deviceId: "mini-pc", xPositionMm: 20 },
        ],
      }),
    ];
    const after = removePlacedItem(before, 1, "device", "mini-pc", 20);
    expect(after[0].placedDevices).toHaveLength(1);
  });

  it("treats a device with no xPositionMm as sitting at 0, matching how the page renders it", () => {
    const before = [shelfWith({ placedDevices: [{ deviceId: "mini-pc" }] })];
    const after = removePlacedItem(before, 1, "device", "mini-pc", 0);
    expect(after[0].placedDevices).toHaveLength(0);
  });

  it("leaves other shelves untouched, even if they hold the same item at the same position", () => {
    const before = [
      shelfWith({ startU: 1, placedKeystones: [{ keystoneId: "cat6", xPositionMm: 10 }] }),
      shelfWith({ startU: 2, placedKeystones: [{ keystoneId: "cat6", xPositionMm: 10 }] }),
    ];
    const after = removePlacedItem(before, 1, "keystone", "cat6", 10);
    expect(after[0].placedKeystones).toHaveLength(0);
    expect(after[1]).toBe(before[1]);
  });

  it("returns the shelf unchanged when nothing matches", () => {
    const before = [shelfWith({ placedKeystones: [{ keystoneId: "cat6", xPositionMm: 10 }] })];
    const after = removePlacedItem(before, 1, "keystone", "cat6", 99);
    expect(after[0]).toBe(before[0]);
  });
});
