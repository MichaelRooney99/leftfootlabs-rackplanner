import type { Device, DeviceCategory } from "./api";

// Catalog sections, in the order they're listed.
export const CATEGORY_ORDER: DeviceCategory[] = ["pc", "switch", "router", "sbc", "misc"];
export const CATEGORY_LABELS: Record<DeviceCategory, string> = {
  pc: "PCs",
  switch: "Switches",
  router: "Routers & firewalls",
  sbc: "SBCs",
  misc: "Miscellaneous",
};

// The Catalog's device search and grouping. Pure functions, so the page
// just renders what these return and the rules are tested on their own.

// A device matches when every word of the query appears somewhere in its
// name, manufacturer, product line or category, in any order and case —
// so "lenovo tiny", "tiny m70", "M720Q" and "network netgear" all find
// what you'd expect.
// An empty query matches everything.
export function matchesQuery(device: Device, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = [device.name, device.manufacturer ?? "", device.productLine ?? "", CATEGORY_LABELS[device.category]]
    .join(" ")
    .toLowerCase();
  return words.every((w) => haystack.includes(w));
}

export interface ManufacturerGroup {
  manufacturer: string;
  devices: Device[];
}

// Natural order: numbers inside names compare as numbers, so "Raspberry
// Pi 3 Model B+", "4 Model B", "5" come before "Zero 2 W", and "ROCK 4C+"
// before "ROCK 5A". Names with no numbers (Libre's "Le Potato",
// "Renegade") just sort alphabetically. Case is ignored.
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

// Devices grouped under their manufacturer, manufacturers in alphabetical
// order (ignoring case, so "leftfootLabs" sorts among the L's). Within a
// manufacturer: by product line, then name in natural order — a line's
// models sit together, numbered models in number order.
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

export interface CategoryGroup {
  category: DeviceCategory;
  label: string;
  count: number;
  manufacturers: ManufacturerGroup[];
}

// The Catalog's sections: devices by category (PCs, network devices,
// SBCs, miscellaneous — in that order), each grouped by manufacturer as
// above. Categories with no devices are left out, so an empty search
// section never shows.
export function groupByCategory(devices: Device[]): CategoryGroup[] {
  return CATEGORY_ORDER.map((category) => {
    const inCategory = devices.filter((d) => d.category === category);
    return { category, label: CATEGORY_LABELS[category], count: inCategory.length, manufacturers: groupByManufacturer(inCategory) };
  }).filter((group) => group.count > 0);
}
