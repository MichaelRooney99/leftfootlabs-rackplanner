import { describe, expect, it } from "vitest";
import type { Device, Keystone, Layout, PlacedShelf, Shelf } from "./api";
import { copyOfLayout, EMPTY_RACK, knownPartsOnly, loadSavedRack, sameRack, saveRack, type SavedRack } from "./savedRack";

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

describe("editing a copy of a shared layout", () => {
  const layout: Layout = { id: "x", name: "Closet", rackSizeU: 8, placedShelves: [shelf], createdAt: "2026-12-26" };

  it("copies the size and everything placed, under its own name, with nothing marked printed", () => {
    expect(copyOfLayout(layout)).toEqual({ rackSizeU: 8, name: "Closet (copy)", placedShelves: [shelf], printed: [] });
    expect(copyOfLayout({ ...layout, name: "Closet (copy)" })!.name).toBe("Closet (copy)");
  });

  it("goes up to the next rack size offered, or gives nothing when there isn't one", () => {
    expect(copyOfLayout({ ...layout, rackSizeU: 6 })!.rackSizeU).toBe(8);
    expect(copyOfLayout({ ...layout, rackSizeU: 42 })).toBeNull();
  });

  it("knows the same rack whatever its name, its marks or the order things were placed", () => {
    const two: SavedRack = { ...rack, placedShelves: [shelf, { ...shelf, startU: 1 }] };
    expect(sameRack(two, { ...two, name: "Other", printed: [], placedShelves: [...two.placedShelves].reverse() })).toBe(true);
    expect(sameRack(two, rack)).toBe(false);
    expect(sameRack(rack, { ...rack, rackSizeU: 10 })).toBe(false);
    expect(sameRack(rack, { ...rack, placedShelves: [{ ...shelf, placedDevices: [{ deviceId: "pc", xPositionMm: 3 }] }] })).toBe(false);
  });
});
