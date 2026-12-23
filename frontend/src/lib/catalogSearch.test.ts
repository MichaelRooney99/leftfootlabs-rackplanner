import { describe, it, expect } from "vitest";
import { groupByCategory, groupByManufacturer, matchesQuery } from "./catalogSearch";
import type { Device, DeviceCategory } from "./api";

function device(
  id: string,
  name: string,
  manufacturer: string | null,
  productLine: string | null,
  category: DeviceCategory = "misc"
): Device {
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
    category,
    board: null,
  };
}

const m920q = device("m920q", "Lenovo ThinkCentre M920q Tiny", "Lenovo", "ThinkCentre Tiny", "pc");
const m70q = device("m70q", "Lenovo ThinkCentre M70q Tiny", "Lenovo", "ThinkCentre Tiny", "pc");
const gs308t = device("gs308t", "NETGEAR GS308T S350 8-Port Switch", "NETGEAR", "S350 Smart Switches", "switch");
const gs305 = device("gs305", "NETGEAR GS305 5-Port Switch", "NETGEAR", "Unmanaged Switches", "switch");
const zima = device("zima", "ZimaBoard 2", "IceWhale (Zima)", "ZimaBoard", "pc");
const ucg = device("ucg", "Ubiquiti UniFi Cloud Gateway Ultra (UCG-Ultra)", "Ubiquiti", "UniFi Gateways", "router");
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

describe("groupByCategory", () => {
  it("lists PCs, switches, routers & firewalls, SBCs, then miscellaneous — each by manufacturer, A to Z", () => {
    const groups = groupByCategory([gs308t, loose, zima, m920q, gs305, m70q]);
    expect(groups.map((g) => g.label)).toEqual(["PCs", "Switches", "Miscellaneous"]); // no routers or SBCs, so no sections for them
    expect(groups[0].manufacturers.map((m) => m.manufacturer)).toEqual(["IceWhale (Zima)", "Lenovo"]);
    expect(groups[0].count).toBe(3);
    expect(groups[1].manufacturers.map((m) => m.manufacturer)).toEqual(["NETGEAR"]);
    expect(groups[2].manufacturers.map((m) => m.manufacturer)).toEqual(["Other"]);
  });

  it("puts routers & firewalls after switches and before SBCs", () => {
    const pi = device("pi", "Raspberry Pi 5", "Raspberry Pi", "Raspberry Pi", "sbc");
    expect(groupByCategory([pi, ucg, gs305, m920q]).map((g) => g.label)).toEqual(["PCs", "Switches", "Routers & firewalls", "SBCs"]);
    expect(matchesQuery(ucg, "firewalls ubiquiti")).toBe(true);
  });

  it("is empty for no devices", () => {
    expect(groupByCategory([])).toEqual([]);
  });

  it("lets a search name the category", () => {
    expect(matchesQuery(gs305, "switches netgear")).toBe(true);
    expect(matchesQuery(m920q, "pcs lenovo")).toBe(true);
    expect(matchesQuery(m920q, "switches")).toBe(false);
  });
});

describe("board order within a manufacturer", () => {
  it("sorts numbered models by number, then the rest alphabetically", () => {
    const pi = (name: string) => device(name, name, "Raspberry Pi", "Raspberry Pi", "sbc");
    const names = groupByManufacturer([
      pi("Raspberry Pi Zero 2 W"),
      pi("Raspberry Pi 5"),
      pi("Raspberry Pi 3 Model B+"),
      pi("Raspberry Pi 4 Model B"),
    ])[0].devices.map((d) => d.name);
    expect(names).toEqual(["Raspberry Pi 3 Model B+", "Raspberry Pi 4 Model B", "Raspberry Pi 5", "Raspberry Pi Zero 2 W"]);

    const rock = (name: string) => device(name, name, "Radxa", "ROCK", "sbc");
    expect(groupByManufacturer([rock("ROCK 5C"), rock("ROCK 4C+"), rock("ROCK 5A")])[0].devices.map((d) => d.name)).toEqual([
      "ROCK 4C+",
      "ROCK 5A",
      "ROCK 5C",
    ]);

    const libre = (name: string) => device(name, name, "Libre Computer", null, "sbc");
    expect(groupByManufacturer([libre("Renegade"), libre("Alta"), libre("Le Potato")])[0].devices.map((d) => d.name)).toEqual([
      "Alta",
      "Le Potato",
      "Renegade",
    ]);
  });

  it("compares the numbers in a name as numbers, not digit by digit", () => {
    const sw = (name: string) => device(name, name, "NETGEAR", "Switches", "switch");
    expect(groupByManufacturer([sw("GS308E"), sw("GS105E"), sw("GS1008")])[0].devices.map((d) => d.name)).toEqual(["GS105E", "GS308E", "GS1008"]);
  });
});
