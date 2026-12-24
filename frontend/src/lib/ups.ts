import type { UpsRuntime } from "./api";
import type { PowerSummary } from "./power";

// Sizing a UPS (battery backup) for a clean shutdown: long enough for every
// computer to stop safely, not to ride out the whole outage.

// The planner's total isn't a hard maximum. One real six-PC rack under a
// full stress test drew 114% of its estimate.
export const BUSY_FACTOR = 1.15;
// Keep the UPS at half load or less at the rack's busiest. Our heaviest
// battery test ran at 47%, so past half there's nothing measured to go on.
export const MAX_LOAD_SHARE = 0.5;
// Below this, watts stop deciding: outlets do.
export const SMALL_UPS_WATTS = 200;

export interface UpsAdvice {
  watts: number; // the least the UPS should be rated for, rounded up to 10
  isSmall: boolean; // under SMALL_UPS_WATTS
  batteryOutlets: number; // one for each placed device that draws power
}

export function upsAdvice({ totalWatts, lines }: PowerSummary): UpsAdvice {
  const watts = Math.ceil((totalWatts * BUSY_FACTOR) / MAX_LOAD_SHARE / 10) * 10;
  return {
    watts,
    isSmall: watts < SMALL_UPS_WATTS,
    batteryOutlets: lines.reduce((sum, l) => sum + (l.watts > 0 ? l.quantity : 0), 0),
  };
}

const minutes = (n: number) => `${n} minute${n === 1 ? "" : "s"}`;

// One line on how the measured UPS would do. The tests stopped before the
// battery was empty, so it always names the charge they stopped at.
export function describeRuntime({ watts, upsWatts, seconds, floorChargePct, testedRange }: UpsRuntime): string {
  if (watts > upsWatts) return `Too much for this UPS, which is rated for ${upsWatts} W`;
  const end = `to reach ${floorChargePct}% charge`;
  if (testedRange === "below") return `At least ${minutes(Math.max(1, Math.floor(seconds / 60)))} ${end}`;
  if (testedRange === "above") return `Under ${minutes(Math.ceil(seconds / 60))} ${end}`;
  return `About ${minutes(Math.max(1, Math.round(seconds / 60)))} ${end}`;
}
