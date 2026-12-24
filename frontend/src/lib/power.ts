import type { Device, PlacedShelf } from "./api";

// Adds up what the rack being built could draw. Pure functions, so the
// Build page's card and the Power page show the same numbers and the rules
// are tested on their own. The server does the same sum for a saved layout
// (GET /api/layouts/:id/power).

export interface PowerLine {
  deviceId: string;
  name: string;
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
    const line = lines.get(deviceId) ?? { deviceId, name: device.name, quantity: 0, wattsEach: device.wattage, watts: 0 };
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

// The chart has eight colors that stay tell-apart-able next to each other,
// including for color-blind readers. Past that, the smallest draws share
// one gray "Other" segment. The table still lists every device.
export const CHART_COLOR_COUNT = 8;

export interface PowerSegment {
  key: string;
  label: string;
  watts: number;
  share: number; // 0–1 of the total
  colorIndex: number | null; // null = the gray "Other"
}

export function powerSegments({ lines, totalWatts }: PowerSummary): PowerSegment[] {
  if (totalWatts <= 0) return [];
  const drawing = lines.filter((l) => l.watts > 0);
  const named = drawing.length > CHART_COLOR_COUNT ? drawing.slice(0, CHART_COLOR_COUNT - 1) : drawing;
  const rest = drawing.slice(named.length);
  const segments: PowerSegment[] = named.map((l, i) => ({
    key: l.deviceId,
    label: l.quantity > 1 ? `${l.name} × ${l.quantity}` : l.name,
    watts: l.watts,
    share: l.watts / totalWatts,
    colorIndex: i,
  }));
  if (rest.length > 0) {
    const watts = rest.reduce((sum, l) => sum + l.watts, 0);
    segments.push({ key: "other", label: `Other (${rest.length} kinds of device)`, watts, share: watts / totalWatts, colorIndex: null });
  }
  return segments;
}

// "35", "12.95": whole numbers stay whole, and adding decimals like 12.95
// never shows floating-point leftovers.
export function formatWatts(watts: number): string {
  return String(Math.round(watts * 100) / 100);
}
