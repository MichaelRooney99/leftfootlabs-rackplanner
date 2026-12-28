import type { Device, Keystone, PlacedShelf } from "./api";
import { boardLayoutById } from "./boardLayouts";
import { cableClipCount } from "./cableClip";
import { cableWindowKind, type CableWindowKind } from "./cableWindow";
import { driveMountOf, type DriveMount } from "./drives";
import { isFan } from "./fan";
import { keystoneBlankCount } from "./keystoneBlank";
import { isPanel, trayDepthOf, type TrayDepth } from "./trayFit";

// How much filament and print time the rack's printed parts take. Pure
// functions, so the Build page's card and the Filament page show the same
// numbers.
//
// Where the numbers come from: three parts (the 125mm tray, a 12-port panel
// and the cable clip) were sliced for PETG on a Bambu Lab A1, with 0.2mm
// layers, 2 walls and 15% infill. A second slicer was matched to them, to within 2%
// on weight and 3% on time, and then sliced everything else.

export interface PrintEstimate {
  grams: number;
  minutes: number;
}

interface SlicedPart extends PrintEstimate {
  cm3: number; // the part's volume when it was sliced; a test compares it with the STL, so a redesigned part gets sliced again
}

export const TRAY_ESTIMATES: Record<TrayDepth, SlicedPart> = {
  125: { grams: 77.3, minutes: 251, cm3: 85.0 },
  150: { grams: 91.3, minutes: 300, cm3: 98.1 },
  175: { grams: 103.7, minutes: 339, cm3: 111.6 },
  200: { grams: 118.0, minutes: 388, cm3: 126.4 },
};

export const CLIP_ESTIMATE: SlicedPart = { grams: 4.1, minutes: 25, cm3: 5.4 };

export const BLANK_ESTIMATE: SlicedPart = { grams: 2.3, minutes: 22, cm3: 3.4 };

// By board layout id.
export const CARRIER_PLATE_ESTIMATES: Record<string, SlicedPart> = {
  "lattepanda-3-delta": { grams: 18.9, minutes: 85, cm3: 17.5 },
  "lattepanda-alpha": { grams: 16.8, minutes: 74, cm3: 16.1 },
  "lattepanda-iota": { grams: 12.3, minutes: 58, cm3: 11.9 },
  "lattepanda-sigma": { grams: 27.8, minutes: 103, cm3: 28.0 },
  "libre-la-frite": { grams: 7.6, minutes: 42, cm3: 7.1 },
  "odroid-m1s": { grams: 12.3, minutes: 60, cm3: 11.6 },
  "odroid-n2-plus": { grams: 18.9, minutes: 72, cm3: 19.4 },
  "orange-pi-5": { grams: 12.1, minutes: 58, cm3: 11.6 },
  "orange-pi-5-plus": { grams: 14.6, minutes: 65, cm3: 14.4 },
  "orange-pi-89": { grams: 10.1, minutes: 50, cm3: 9.9 },
  "orange-pi-zero-3": { grams: 5.9, minutes: 35, cm3: 5.6 },
  "radxa-rock-5b": { grams: 14.3, minutes: 65, cm3: 13.9 },
  "raspberry-pi-model-b": { grams: 9.4, minutes: 46, cm3: 9.1 },
};

export const DRIVE_PLATE_ESTIMATES: Record<DriveMount["size"], SlicedPart> = {
  "2.5": { grams: 11.9, minutes: 56, cm3: 10.4 },
  "3.5": { grams: 30.2, minutes: 125, cm3: 29.3 },
};

// Heating up and getting started: about the same for every print, however
// big. Parts sharing a print only wait for it once.
const START_MINUTES = 14;

// A faceplate or panel is different for every layout, so there's nothing to
// slice ahead of time. Walls follow a part's surface and infill its volume,
// and a fit of those two to 18 sliced plates lands within 2% on weight and
// 6% on time.
export function estimatePlate(volumeCm3: number, areaCm2: number): PrintEstimate {
  return {
    grams: Math.max(0, 0.166 * volumeCm3 + 0.0891 * areaCm2 - 0.95),
    minutes: Math.max(0, 0.278 * areaCm2 - 0.323 * volumeCm3 + 7.9),
  };
}

// The small teeth in a cable window print slower than their size suggests.
// These are what each window adds, from 14 more sliced plates, and with them
// a plate with windows lands within 1% on weight and 3% on time.
const WINDOW_EXTRA: Record<CableWindowKind, PrintEstimate> = {
  empty: { grams: -0.1, minutes: -0.2 },
  clip: { grams: -0.2, minutes: 1.1 },
  comb: { grams: -0.4, minutes: 3.6 },
};
// A fan's guard, the same way, from four panels.
const FAN_EXTRA: PrintEstimate = { grams: -0.5, minutes: 1.4 };

export function withWindowExtras(plate: PrintEstimate, placement: PlacedShelf): PrintEstimate {
  return (placement.placedKeystones ?? []).reduce((sum, { keystoneId }) => {
    const kind = cableWindowKind(keystoneId);
    const extra = kind ? WINDOW_EXTRA[kind] : isFan(keystoneId) ? FAN_EXTRA : null;
    return extra ? { grams: sum.grams + extra.grams, minutes: sum.minutes + extra.minutes } : sum;
  }, plate);
}

// What makes two plates the same print: the kind of plate and what's on it,
// wherever it sits in the rack and in whatever order things were placed.
export function plateKey(placement: PlacedShelf): string {
  const items = [
    ...placement.placedDevices.map((d) => `${d.deviceId}@${d.xPositionMm}`),
    ...(placement.placedKeystones ?? []).map((k) => `${k.keystoneId}@${k.xPositionMm}`),
  ].sort();
  return [isPanel(placement.shelfId) ? "panel" : "faceplate", ...items].join("|");
}

export interface FilamentPart {
  key: string; // what "already printed" is remembered under
  startU: number;
  label: string;
  estimate: PrintEstimate | null; // null: there's no number for it (yet)
}

// To the nearest gram and 5 minutes: finer would promise more than an
// estimate can. Rounded here, part by part, so the parts add up to the total.
const rounded = ({ grams, minutes }: PrintEstimate): PrintEstimate => ({
  grams: Math.round(grams),
  minutes: Math.round(minutes / 5) * 5,
});

// Every printed part in the rack, top shelf first. `plates` holds the
// faceplate and panel estimates worked out so far, by plateKey.
export function filamentParts(
  placedShelves: PlacedShelf[],
  devicesById: Map<string, Device>,
  keystonesById: Map<string, Keystone>,
  plates: ReadonlyMap<string, PrintEstimate | null>
): FilamentPart[] {
  const parts: FilamentPart[] = [];
  for (const placement of [...placedShelves].sort((a, b) => b.startU - a.startU)) {
    const { startU } = placement;
    const add = (key: string, label: string, estimate: PrintEstimate | null) =>
      parts.push({ key: `U${startU}|${key}`, startU, label, estimate: estimate && rounded(estimate) });

    // The key holds the plate's whole design, so changing the layout makes
    // it a new plate that hasn't been printed.
    const plate = plateKey(placement);
    add(plate, isPanel(placement.shelfId) ? "Panel" : "Faceplate", plates.get(plate) ?? null);

    const depth = trayDepthOf(placement.shelfId);
    if (depth !== null) add(`tray-${depth}`, `Tray, ${depth}mm`, TRAY_ESTIMATES[depth]);

    // Copies of a small part print together.
    const together = (key: string, one: string, count: number, each: PrintEstimate) => {
      if (count === 0) return;
      add(`${key}-${count}`, count === 1 ? one : `${one}s × ${count}`, {
        grams: count * each.grams,
        minutes: START_MINUTES + count * (each.minutes - START_MINUTES),
      });
    };

    // One plate for each drive, so a shelf's stacks add up.
    const drivesOf = (size: DriveMount["size"]) =>
      placement.placedDevices.reduce((n, { deviceId }) => {
        const mount = driveMountOf(deviceId);
        return n + (mount?.size === size && devicesById.has(deviceId) ? mount.count : 0);
      }, 0);
    together("drive-plates-2.5", "2.5-inch drive plate", drivesOf("2.5"), DRIVE_PLATE_ESTIMATES["2.5"]);
    together("drive-plates-3.5", "3.5-inch drive plate", drivesOf("3.5"), DRIVE_PLATE_ESTIMATES["3.5"]);

    placement.placedDevices.forEach((placed) => {
      const device = devicesById.get(placed.deviceId);
      const layout = device?.board && boardLayoutById(device.board.layoutId);
      if (!device || !layout) return;
      // Numbered when there are several, so each can be ticked off.
      const same = parts.filter((p) => p.startU === startU && p.key.startsWith(`U${startU}|carrier-${layout.id}-`)).length;
      add(`carrier-${layout.id}-${same + 1}`, `Carrier plate, ${device.name}`, CARRIER_PLATE_ESTIMATES[layout.id] ?? null);
    });

    together("clips", "Cable clip", cableClipCount(placement, keystonesById), CLIP_ESTIMATE);
    together("blanks", "Keystone blank", keystoneBlankCount(placement), BLANK_ESTIMATE);
  }
  return parts;
}

export interface FilamentSummary {
  parts: FilamentPart[];
  toPrint: PrintEstimate; // everything not marked as printed
  total: PrintEstimate; // everything
}

const sum = (parts: FilamentPart[]): PrintEstimate => ({
  grams: parts.reduce((n, p) => n + (p.estimate?.grams ?? 0), 0),
  minutes: parts.reduce((n, p) => n + (p.estimate?.minutes ?? 0), 0),
});

export function filamentSummary(parts: FilamentPart[], printed: ReadonlySet<string>): FilamentSummary {
  return { parts, toPrint: sum(parts.filter((p) => !printed.has(p.key))), total: sum(parts) };
}

// "45 min", "4 hr", "4 hr 10 min"
export function formatPrintTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

// ── Price ────────────────────────────────────────────────────────────

export const DEFAULT_DOLLARS_PER_KG = 20; // a starting point: an ordinary 1kg spool
const MAX_DOLLARS_PER_KG = 1000; // anything past this is a typo
export const FILAMENT_PRICE_KEY = "rackplanner.filamentPrice";

// Reads what someone typed as a price. null = not a usable price.
export function parseDollars(text: string): number | null {
  const trimmed = text.trim().replace(/^\$\s*/, "");
  if (trimmed === "") return null;
  const dollars = Number(trimmed);
  return Number.isFinite(dollars) && dollars > 0 && dollars <= MAX_DOLLARS_PER_KG ? dollars : null;
}

export const costOf = (grams: number, dollarsPerKg: number) => (grams / 1000) * dollarsPerKg;

export function loadFilamentPrice(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): number {
  try {
    return parseDollars(storage?.getItem(FILAMENT_PRICE_KEY) ?? "") ?? DEFAULT_DOLLARS_PER_KG;
  } catch {
    return DEFAULT_DOLLARS_PER_KG;
  }
}

export function saveFilamentPrice(dollarsPerKg: number, storage: Pick<Storage, "setItem"> | undefined = safeStorage()): void {
  try {
    storage?.setItem(FILAMENT_PRICE_KEY, String(dollarsPerKg));
  } catch {
    // Storage full or blocked: the page still works, it just won't remember.
  }
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
