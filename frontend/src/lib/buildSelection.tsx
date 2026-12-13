import { useCallback, useState } from "react";

// The devices someone has picked in the Catalog as the hardware they
// actually own. Only these show up in the Build page's Devices list, so
// placing parts means choosing from your own gear rather than scrolling
// the whole catalog — which matters once the catalog grows into a
// manufacturer → product line → product tree.
//
// Saved in this browser (localStorage) so the picks are still there next
// visit. No account, nothing sent to the server.

export const BUILD_SELECTION_KEY = "rackplanner.buildDevices";

// Storage can be missing, full, or throw outright (private modes, blocked
// cookies) — none of that should break the page, so every read falls
// back to an empty selection and every write failure is ignored.
export function loadSelection(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): Set<string> {
  try {
    const raw = storage?.getItem(BUILD_SELECTION_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === "string"));
  } catch {
    return new Set();
  }
}

export function saveSelection(ids: Set<string>, storage: Pick<Storage, "setItem"> | undefined = safeStorage()): void {
  try {
    storage?.setItem(BUILD_SELECTION_KEY, JSON.stringify([...ids].sort()));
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

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function useBuildSelection() {
  const [selected, setSelected] = useState<Set<string>>(() => loadSelection());

  const toggle = useCallback((id: string) => {
    setSelected((current) => {
      const next = toggled(current, id);
      saveSelection(next);
      return next;
    });
  }, []);

  return { selected, toggle };
}
