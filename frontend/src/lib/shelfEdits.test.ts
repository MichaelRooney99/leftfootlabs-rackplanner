import { describe, it, expect } from "vitest";
import { movePlacedItem, removePlacedItem } from "./shelfEdits";
import type { PlacedShelf } from "./api";

function shelfWith(overrides: Partial<PlacedShelf> = {}): PlacedShelf {
  return { shelfId: "tray", startU: 1, placedDevices: [], placedKeystones: [], ...overrides };
}

describe("removePlacedItem", () => {
  it("removes only the clicked keystone when several identical ones are on the shelf (the remove-all bug)", () => {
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

describe("movePlacedItem", () => {
  const ref = (startU: number, xPositionMm: number) => ({ startU, kind: "keystone" as const, id: "cat6", xPositionMm });

  it("moves one keystone along the same shelf, leaving its identical neighbors where they were", () => {
    const before = [
      shelfWith({
        placedKeystones: [
          { keystoneId: "cat6", xPositionMm: 10 },
          { keystoneId: "cat6", xPositionMm: 40 },
        ],
      }),
    ];
    const after = movePlacedItem(before, ref(1, 40), 1, 120);
    expect(after[0].placedKeystones).toEqual([
      { keystoneId: "cat6", xPositionMm: 10 },
      { keystoneId: "cat6", xPositionMm: 120 },
    ]);
  });

  it("moves an item to a different shelf", () => {
    const before = [
      shelfWith({ startU: 1, placedKeystones: [{ keystoneId: "cat6", xPositionMm: 10 }] }),
      shelfWith({ startU: 3 }),
    ];
    const after = movePlacedItem(before, ref(1, 10), 3, 60);
    expect(after[0].placedKeystones).toEqual([]);
    expect(after[1].placedKeystones).toEqual([{ keystoneId: "cat6", xPositionMm: 60 }]);
  });

  it("moves devices too, keeping kind straight", () => {
    const before = [shelfWith({ placedDevices: [{ deviceId: "mini-pc", xPositionMm: 20 }] })];
    const after = movePlacedItem(before, { startU: 1, kind: "device", id: "mini-pc", xPositionMm: 20 }, 1, 80);
    expect(after[0].placedDevices).toEqual([{ deviceId: "mini-pc", xPositionMm: 80 }]);
    expect(after[0].placedKeystones).toEqual([]);
  });

  it("changes nothing when the source item isn't there — never duplicates by adding without removing", () => {
    const before = [shelfWith({ placedKeystones: [{ keystoneId: "cat6", xPositionMm: 10 }] })];
    expect(movePlacedItem(before, ref(1, 99), 1, 120)).toBe(before);
  });

  it("changes nothing when the target shelf doesn't exist — never deletes by removing without adding", () => {
    const before = [shelfWith({ placedKeystones: [{ keystoneId: "cat6", xPositionMm: 10 }] })];
    expect(movePlacedItem(before, ref(1, 10), 5, 120)).toBe(before);
  });
});
