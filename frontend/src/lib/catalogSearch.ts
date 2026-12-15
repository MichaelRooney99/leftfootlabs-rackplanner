import type { Device } from "./api";

// The Catalog's device search and grouping. Pure functions, so the page
// just renders what these return and the rules are tested on their own.

// A device matches when every word of the query appears somewhere in its
// name, manufacturer or product line, in any order and case — so
// "lenovo tiny", "tiny m70" and "M720Q" all find what you'd expect.
// An empty query matches everything.
export function matchesQuery(device: Device, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = [device.name, device.manufacturer ?? "", device.productLine ?? ""].join(" ").toLowerCase();
  return words.every((w) => haystack.includes(w));
}

export interface ManufacturerGroup {
  manufacturer: string;
  devices: Device[];
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" });

// Devices grouped under their manufacturer, manufacturers in alphabetical
// order (ignoring case, so "leftfootLabs" sorts among the L's). Within a
// manufacturer: by product line, then name — a line's models sit together.
// Devices with no manufacturer go last, under "Other".
export function groupByManufacturer(devices: Device[]): ManufacturerGroup[] {
  const groups = new Map<string, Device[]>();
  for (const d of devices) {
    const key = d.manufacturer ?? "Other";
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === "Other" ? 1 : b === "Other" ? -1 : byName(a, b)))
    .map(([manufacturer, list]) => ({
      manufacturer,
      devices: [...list].sort((a, b) => byName(a.productLine ?? "", b.productLine ?? "") || byName(a.name, b.name)),
    }));
}
