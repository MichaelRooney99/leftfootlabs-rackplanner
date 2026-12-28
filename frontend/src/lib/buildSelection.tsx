import { useCallback, useState } from "react";
import type { Keystone, Shelf } from "./api";
import { isKeystoneJack } from "./cabling";

// The hardware someone has picked in the Catalog as what they actually
// use: devices they own, and the shelves (tray depths) they print. Only
// these show up on the Build page, so placing parts means choosing from
// your own gear rather than scrolling the whole catalog — which matters
// once the catalog grows into a manufacturer → product line → product
// tree.
//
// Saved in this browser (localStorage) so the picks are still there next
// visit. No account, nothing sent to the server.

export const BUILD_SELECTION_KEY = "rackplanner.buildDevices";
export const SHELF_SELECTION_KEY = "rackplanner.buildShelves";
export const CABLING_SELECTION_KEY = "rackplanner.buildCabling";

// Storage can be missing, full, or throw outright (private modes, blocked
// cookies) — none of that should break the page, so every read falls
// back and every write failure is ignored.

// What was saved under `key`, or null when nothing usable has been saved
// yet — so a page can tell "never picked" (use the defaults) apart from
// "picked nothing".
export function loadSavedSelection(
  storage: Pick<Storage, "getItem"> | undefined = safeStorage(),
  key = BUILD_SELECTION_KEY
): Set<string> | null {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return new Set(parsed.filter((id): id is string => typeof id === "string"));
  } catch {
    return null;
  }
}

export function loadSelection(storage: Pick<Storage, "getItem"> | undefined = safeStorage(), key = BUILD_SELECTION_KEY): Set<string> {
  return loadSavedSelection(storage, key) ?? new Set();
}

export function saveSelection(
  ids: Set<string>,
  storage: Pick<Storage, "setItem"> | undefined = safeStorage(),
  key = BUILD_SELECTION_KEY
): void {
  try {
    storage?.setItem(key, JSON.stringify([...ids].sort()));
  } catch {
    // Not saved this time; the selection still works for this visit.
  }
}

export function toggled(ids: Set<string>, id: string): Set<string> {
  const next = new Set(ids);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

// How many of these devices are picked — the number beside a category's
// total in the Catalog.
export function countSelected(devices: { id: string }[], selected: Set<string>): number {
  return devices.filter((d) => selected.has(d.id)).length;
}

// Undoing "Deselect all" brings back what it cleared and keeps anything
// ticked since, so undoing never loses a pick.
export function restored(current: Set<string>, cleared: Set<string>): Set<string> {
  return new Set([...cleared, ...current]);
}

// The shelves offered on the Build page: whatever was picked, or — until
// someone picks — the standard ones (the leftfootLabs trays). Retired
// shelves are never offered, even if they were picked before retiring.
export function offeredShelfIds(saved: Set<string> | null, shelves: Shelf[]): Set<string> {
  const ids = saved ?? new Set(shelves.filter((s) => s.isStandard).map((s) => s.id));
  return new Set(shelves.filter((s) => !s.isRetired && ids.has(s.id)).map((s) => s.id));
}

// The cabling parts offered on the Build page: whatever was picked, or —
// until someone picks — the keystone jacks, which were always there before
// there was anything to pick.
export function offeredCablingIds(saved: Set<string> | null, keystones: Keystone[]): Set<string> {
  return new Set(keystones.filter((k) => (saved ? saved.has(k.id) : isKeystoneJack(k.id))).map((k) => k.id));
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function useBuildSelection() {
  const [selected, setSelected] = useState<Set<string>>(() => loadSelection());
  // What the last "Deselect all" cleared, until it's undone. Kept for this
  // visit only: a reload starts from what's saved, with nothing to undo.
  const [cleared, setCleared] = useState<Set<string> | null>(null);

  const toggle = useCallback((id: string) => {
    setSelected((current) => {
      const next = toggled(current, id);
      saveSelection(next);
      return next;
    });
  }, []);

  // Only what's listed: the Catalog's button is for devices, and drives are
  // picked in their own section.
  const clear = useCallback((listed: Iterable<string>) => {
    const ids = new Set(listed);
    setCleared(new Set([...selected].filter((id) => ids.has(id))));
    const next = new Set([...selected].filter((id) => !ids.has(id)));
    saveSelection(next);
    setSelected(next);
  }, [selected]);

  const undoClear = useCallback(() => {
    if (!cleared) return;
    const next = restored(selected, cleared);
    saveSelection(next);
    setSelected(next);
    setCleared(null);
  }, [selected, cleared]);

  return { selected, toggle, clear, cleared, undoClear };
}

// Shelves and cabling start with defaults, so they keep "never picked" as
// null and the defaults can follow the catalog. The first toggle starts
// from what's currently offered (the defaults), so unticking one tray
// leaves the other three ticked.
function useSelectionWithDefaults(key: string) {
  const [saved, setSaved] = useState<Set<string> | null>(() => loadSavedSelection(undefined, key));

  const toggle = useCallback(
    (id: string, offered: Set<string>) => {
      setSaved((current) => {
        const next = toggled(current ?? offered, id);
        saveSelection(next, undefined, key);
        return next;
      });
    },
    [key]
  );

  return { saved, toggle };
}

export const useShelfSelection = () => useSelectionWithDefaults(SHELF_SELECTION_KEY);
export const useCablingSelection = () => useSelectionWithDefaults(CABLING_SELECTION_KEY);
