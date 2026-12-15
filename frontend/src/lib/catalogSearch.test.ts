import { describe, it, expect } from "vitest";
import { groupByManufacturer, matchesQuery } from "./catalogSearch";
import type { Device } from "./api";

function device(id: string, name: string, manufacturer: string | null, productLine: string | null): Device {
  return {
    id,
    name,
    manufacturer,
    productLine,
    uHeight: 1,
    depthMm: 100,
    weightKg: 1,
    wattage: 5,
    widthMm: 150,
    heightMm: 30,
    source: "curated",
    status: "approved",
    isKitItem: false,
    sourceUrl: null,
  };
}

const m920q = device("m920q", "Lenovo ThinkCentre M920q Tiny", "Lenovo", "ThinkCentre Tiny");
const m70q = device("m70q", "Lenovo ThinkCentre M70q Tiny", "Lenovo", "ThinkCentre Tiny");
const gs308t = device("gs308t", "NETGEAR GS308T S350 8-Port Switch", "NETGEAR", "S350 Smart Switches");
const gs305 = device("gs305", "NETGEAR GS305 5-Port Switch", "NETGEAR", "Unmanaged Switches");
const kit = device("kit", "leftfootLabs 5U 10-inch Rack Kit", "leftfootLabs", null);
const loose = device("loose", "Hand-added box", null, null);

describe("matchesQuery", () => {
  it("matches everything when the query is empty or only spaces", () => {
    expect(matchesQuery(m920q, "")).toBe(true);
    expect(matchesQuery(m920q, "   ")).toBe(true);
  });

  it("ignores case", () => {
    expect(matchesQuery(m920q, "M920Q")).toBe(true);
    expect(matchesQuery(gs308t, "netgear")).toBe(true);
  });

  it("matches the product line, not just the name", () => {
    expect(matchesQuery(gs305, "unmanaged")).toBe(true);
    expect(matchesQuery(gs308t, "unmanaged")).toBe(false);
  });

  it("needs every word, in any order", () => {
    expect(matchesQuery(m70q, "tiny m70")).toBe(true);
    expect(matchesQuery(m70q, "tiny m920")).toBe(false);
  });

  it("copes with a device that has no manufacturer or line", () => {
    expect(matchesQuery(loose, "box")).toBe(true);
    expect(matchesQuery(loose, "lenovo")).toBe(false);
  });
});

describe("groupByManufacturer", () => {
  it("groups by manufacturer, alphabetically ignoring case, with no-manufacturer devices last", () => {
    const groups = groupByManufacturer([gs308t, loose, m920q, kit, gs305, m70q]);
    expect(groups.map((g) => g.manufacturer)).toEqual(["leftfootLabs", "Lenovo", "NETGEAR", "Other"]);
  });

  it("orders a manufacturer's devices by product line, then name", () => {
    const netgear = groupByManufacturer([gs308t, gs305]).find((g) => g.manufacturer === "NETGEAR")!;
    expect(netgear.devices.map((d) => d.id)).toEqual(["gs308t", "gs305"]); // S350 before Unmanaged
    const lenovo = groupByManufacturer([m920q, m70q]).find((g) => g.manufacturer === "Lenovo")!;
    expect(lenovo.devices.map((d) => d.id)).toEqual(["m70q", "m920q"]);
  });

  it("returns nothing for no devices", () => {
    expect(groupByManufacturer([])).toEqual([]);
  });
});
