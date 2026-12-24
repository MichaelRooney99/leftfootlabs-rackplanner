import type { Device, DeviceCategory, PlacedShelf } from "./api";
import { CATEGORY_ORDER } from "./catalogSearch";

// Adds up what the rack being built could draw. Pure functions, so the
// Build page's card and the Power page show the same numbers and the rules
// are tested on their own. The server does the same sum for a saved layout
// (GET /api/layouts/:id/power).

export interface PowerLine {
  deviceId: string;
  name: string;
  category: DeviceCategory;
  quantity: number; // how many of this device are placed
  wattsEach: number;
  watts: number; // quantity × wattsEach
}

export interface PowerSummary {
  totalWatts: number;
  deviceCount: number; // every device placed, so two of the same count twice
  lines: PowerLine[]; // one per kind of device, biggest draw first
}

// Two of the same device share a line with a quantity. A placed device
// that's no longer in the catalog has no wattage to add, so it's left out,
// as it is on the server. Keystones draw nothing.
export function powerSummary(placedShelves: PlacedShelf[], devicesById: Map<string, Device>): PowerSummary {
  const lines = new Map<string, PowerLine>();
  for (const { deviceId } of placedShelves.flatMap((s) => s.placedDevices)) {
    const device = devicesById.get(deviceId);
    if (!device) continue;
    const line = lines.get(deviceId) ?? { deviceId, name: device.name, category: device.category, quantity: 0, wattsEach: device.wattage, watts: 0 };
    line.quantity += 1;
    line.watts = line.quantity * line.wattsEach;
    lines.set(deviceId, line);
  }
  const sorted = [...lines.values()].sort((a, b) => b.watts - a.watts || a.name.localeCompare(b.name));
  return {
    totalWatts: sorted.reduce((sum, l) => sum + l.watts, 0),
    deviceCount: sorted.reduce((sum, l) => sum + l.quantity, 0),
    lines: sorted,
  };
}

export interface PowerSegment {
  key: string; // the device's id
  label: string;
  watts: number;
  share: number; // 0–1 of the total
  category: DeviceCategory; // what colors it
}

const byCategory = (a: DeviceCategory, b: DeviceCategory) => CATEGORY_ORDER.indexOf(a) - CATEGORY_ORDER.indexOf(b);

// The chart's bar: one segment per kind of device, colored by category and
// kept together by category, biggest first within each. Devices that draw
// nothing have no segment.
export function powerSegments({ lines, totalWatts }: PowerSummary): PowerSegment[] {
  if (totalWatts <= 0) return [];
  return lines
    .filter((l) => l.watts > 0)
    .sort((a, b) => byCategory(a.category, b.category) || b.watts - a.watts)
    .map((l) => ({
      key: l.deviceId,
      label: l.quantity > 1 ? `${l.name} × ${l.quantity}` : l.name,
      watts: l.watts,
      share: l.watts / totalWatts,
      category: l.category,
    }));
}

export interface CategoryTotal {
  category: DeviceCategory;
  quantity: number; // devices that draw power, repeats included
  watts: number;
  share: number; // 0–1 of the total
}

// The same split added up by category, in the Catalog's order.
export function categoryTotals({ lines, totalWatts }: PowerSummary): CategoryTotal[] {
  return CATEGORY_ORDER.map((category) => {
    const inCategory = lines.filter((l) => l.category === category && l.watts > 0);
    const watts = inCategory.reduce((sum, l) => sum + l.watts, 0);
    return { category, quantity: inCategory.reduce((sum, l) => sum + l.quantity, 0), watts, share: watts / totalWatts };
  }).filter((t) => t.quantity > 0);
}

// "35", "12.95": whole numbers stay whole, and adding decimals like 12.95
// never shows floating-point leftovers.
export function formatWatts(watts: number): string {
  return String(Math.round(watts * 100) / 100);
}
