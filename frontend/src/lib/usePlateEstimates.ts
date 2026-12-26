import { useEffect, useState } from "react";
import type { Device, Keystone, PlacedShelf, Shelf } from "./api";
import { plateKey, type PrintEstimate } from "./filament";

// Weight and time for each faceplate and panel in the rack. Measuring one
// means building it, so it happens after the page has updated, and each
// design is only ever measured once. null: that plate can't be made as it is.
export function usePlateEstimates(
  placedShelves: PlacedShelf[],
  shelvesById: Map<string, Shelf>,
  devicesById: Map<string, Device>,
  keystonesById: Map<string, Keystone>
): ReadonlyMap<string, PrintEstimate | null> {
  const [estimates, setEstimates] = useState<ReadonlyMap<string, PrintEstimate | null>>(() => new Map());

  useEffect(() => {
    // The catalog hasn't loaded yet; a restored rack is there before it is.
    if (shelvesById.size === 0) return;
    const missing = placedShelves.filter((p) => shelvesById.has(p.shelfId) && !estimates.has(plateKey(p)));
    if (missing.length === 0) return;
    let cancelled = false;
    import("./measurePlate")
      .then(({ measurePlate }) => {
        if (cancelled) return;
        const next = new Map(estimates);
        for (const placement of missing) {
          const shelf = shelvesById.get(placement.shelfId);
          try {
            next.set(plateKey(placement), shelf ? measurePlate(shelf, placement, keystonesById, devicesById) : null);
          } catch {
            next.set(plateKey(placement), null);
          }
        }
        setEstimates(next);
      })
      .catch(() => {
        // Couldn't load (offline, or a new version was just deployed): the
        // plates stay without a number.
      });
    return () => {
      cancelled = true;
    };
  }, [placedShelves, shelvesById, devicesById, keystonesById, estimates]);

  return estimates;
}
