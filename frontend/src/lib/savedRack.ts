import type { Device, Keystone, Layout, PlacedShelf, Shelf } from "./api";

// The rack being built, kept in this browser so a refresh or a closed tab
// doesn't lose it. Save & Share is separate: it makes a link that anyone can
// open, and that never changes.

export const SAVED_RACK_KEY = "rackplanner.rack";
export const RACK_SIZE_OPTIONS = [5, 8, 10] as const;

export interface SavedRack {
  rackSizeU: number;
  name: string;
  placedShelves: PlacedShelf[];
  printed: string[]; // parts marked "already printed" on the Filament page
}

export const EMPTY_RACK: SavedRack = { rackSizeU: 5, name: "", placedShelves: [], printed: [] };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isPosition = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

// One shelf as saved, or null if it isn't usable. Items that aren't usable
// are left out rather than losing the whole shelf.
function readShelf(value: unknown, rackSizeU: number): PlacedShelf | null {
  if (!isRecord(value) || typeof value.shelfId !== "string") return null;
  const { shelfId, startU } = value;
  if (typeof startU !== "number" || !Number.isInteger(startU) || startU < 1 || startU > rackSizeU) return null;
  const devices = Array.isArray(value.placedDevices) ? value.placedDevices : [];
  const keystones = Array.isArray(value.placedKeystones) ? value.placedKeystones : [];
  return {
    shelfId,
    startU,
    placedDevices: devices.flatMap((d) =>
      isRecord(d) && typeof d.deviceId === "string" && isPosition(d.xPositionMm) ? [{ deviceId: d.deviceId, xPositionMm: d.xPositionMm }] : []
    ),
    placedKeystones: keystones.flatMap((k) =>
      isRecord(k) && typeof k.keystoneId === "string" && isPosition(k.xPositionMm) ? [{ keystoneId: k.keystoneId, xPositionMm: k.xPositionMm }] : []
    ),
  };
}

// Anything missing or damaged falls back to an empty rack.
export function loadSavedRack(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): SavedRack {
  try {
    const saved: unknown = JSON.parse(storage?.getItem(SAVED_RACK_KEY) ?? "null");
    if (!isRecord(saved)) return EMPTY_RACK;
    const rackSizeU = RACK_SIZE_OPTIONS.find((size) => size === saved.rackSizeU);
    if (rackSizeU === undefined || !Array.isArray(saved.placedShelves)) return EMPTY_RACK;
    return {
      rackSizeU,
      name: typeof saved.name === "string" ? saved.name : "",
      placedShelves: saved.placedShelves.flatMap((s) => readShelf(s, rackSizeU) ?? []),
      printed: Array.isArray(saved.printed) ? saved.printed.filter((key): key is string => typeof key === "string") : [],
    };
  } catch {
    return EMPTY_RACK;
  }
}

export function saveRack(rack: SavedRack, storage: Pick<Storage, "setItem"> | undefined = safeStorage()): void {
  try {
    storage?.setItem(SAVED_RACK_KEY, JSON.stringify(rack));
  } catch {
    // Storage full or blocked: the page still works, it just won't remember.
  }
}

// A shared layout as a rack someone can edit. The layout itself never
// changes; saving the copy makes a new link. Null if it's bigger than any
// rack the Build page offers.
export function copyOfLayout(layout: Layout): SavedRack | null {
  const rackSizeU = RACK_SIZE_OPTIONS.find((size) => size >= layout.rackSizeU);
  if (rackSizeU === undefined) return null;
  return {
    rackSizeU,
    name: layout.name.endsWith(" (copy)") ? layout.name : `${layout.name} (copy)`,
    placedShelves: layout.placedShelves.flatMap((s) => readShelf(s, rackSizeU) ?? []),
    printed: [],
  };
}

// The same size with the same things in the same places, whatever it's called.
export function sameRack(a: SavedRack, b: SavedRack): boolean {
  const contents = ({ rackSizeU, placedShelves }: SavedRack) =>
    JSON.stringify([
      rackSizeU,
      [...placedShelves]
        .sort((x, y) => x.startU - y.startU)
        .map((p) => [
          p.startU,
          p.shelfId,
          p.placedDevices.map((d) => `${d.deviceId}@${d.xPositionMm}`).sort(),
          (p.placedKeystones ?? []).map((k) => `${k.keystoneId}@${k.xPositionMm}`).sort(),
        ]),
    ]);
  return contents(a) === contents(b);
}

// Leaves out anything the catalog no longer has. A rack can sit in a browser
// for months, and the server would refuse to save one with an unknown part.
export function knownPartsOnly(placedShelves: PlacedShelf[], shelves: Shelf[], devices: Device[], keystones: Keystone[]): PlacedShelf[] {
  const has = (list: { id: string }[]) => {
    const ids = new Set(list.map((x) => x.id));
    return (id: string) => ids.has(id);
  };
  const [hasShelf, hasDevice, hasKeystone] = [has(shelves), has(devices), has(keystones)];
  return placedShelves
    .filter((p) => hasShelf(p.shelfId))
    .map((p) => ({
      ...p,
      placedDevices: p.placedDevices.filter((d) => hasDevice(d.deviceId)),
      placedKeystones: (p.placedKeystones ?? []).filter((k) => hasKeystone(k.keystoneId)),
    }));
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
