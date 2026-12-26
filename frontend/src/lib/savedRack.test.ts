import { describe, expect, it } from "vitest";
import type { Device, Keystone, PlacedShelf, Shelf } from "./api";
import { EMPTY_RACK, knownPartsOnly, loadSavedRack, saveRack, type SavedRack } from "./savedRack";

const shelf: PlacedShelf = {
  shelfId: "tray",
  startU: 3,
  placedDevices: [{ deviceId: "pc", xPositionMm: 2.5 }],
  placedKeystones: [{ keystoneId: "jack", xPositionMm: 190 }],
};
const rack: SavedRack = { rackSizeU: 8, name: "Closet", placedShelves: [shelf], printed: ["U3|tray-125"] };

const holding = (value: string | null) => ({ getItem: () => value });

describe("the saved rack", () => {
  it("comes back exactly as it was saved", () => {
    let stored = "";
    saveRack(rack, { setItem: (_key, value) => void (stored = value) });
    expect(loadSavedRack(holding(stored))).toEqual(rack);
  });

  it.each([
    ["nothing saved", null],
    ["unreadable text", "{oops"],
    ["the wrong kind of value", "[]"],
    ["a rack size that isn't offered", JSON.stringify({ ...rack, rackSizeU: 7 })],
    ["no shelf list", JSON.stringify({ rackSizeU: 5 })],
  ])("starts empty with %s", (_case, value) => {
    expect(loadSavedRack(holding(value))).toEqual(EMPTY_RACK);
  });

  it("leaves out a damaged item without losing the shelf or the rest", () => {
    const damaged = { ...rack, placedShelves: [{ ...shelf, placedDevices: [{ deviceId: "pc" }, ...shelf.placedDevices] }, { startU: 1 }, { ...shelf, startU: 9 }] };
    expect(loadSavedRack(holding(JSON.stringify(damaged))).placedShelves).toEqual([shelf]);
  });

  it("works when storage is missing or throws", () => {
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadSavedRack(blocked)).toEqual(EMPTY_RACK);
    expect(() => saveRack(rack, blocked)).not.toThrow();
  });

  it("leaves out parts the catalog no longer has", () => {
    const [shelves, devices, jacks] = [[{ id: "tray" }] as Shelf[], [] as Device[], [{ id: "jack" }] as Keystone[]];
    expect(knownPartsOnly([shelf, { ...shelf, shelfId: "gone", startU: 1 }], shelves, devices, jacks)).toEqual([{ ...shelf, placedDevices: [] }]);
  });
});
