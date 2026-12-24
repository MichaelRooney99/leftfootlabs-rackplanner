import { describe, it, expect } from "vitest";
import type { UpsRuntime } from "./api";
import type { PowerSummary } from "./power";
import { describeRuntime, upsAdvice } from "./ups";

const rack = (...lines: [quantity: number, wattsEach: number][]): PowerSummary => ({
  totalWatts: lines.reduce((sum, [q, w]) => sum + q * w, 0),
  deviceCount: lines.reduce((sum, [q]) => sum + q, 0),
  lines: lines.map(([quantity, wattsEach], i) => ({ deviceId: `d${i}`, name: `D${i}`, category: "pc", quantity, wattsEach, watts: quantity * wattsEach })),
});

describe("upsAdvice", () => {
  it("keeps the UPS at half load or less at the rack's busiest, rounded up to 10 W", () => {
    // Six 35 W mini PCs and three small switches: 221.03 W, 254 W busy.
    expect(upsAdvice(rack([6, 35], [1, 4.29], [1, 3.7], [1, 3.04]))).toEqual({ watts: 510, isSmall: false, batteryOutlets: 9 });
    expect(upsAdvice(rack([1, 100])).watts).toBe(230);
  });

  it("counts a battery outlet for each device that draws power, repeats included", () => {
    expect(upsAdvice(rack([2, 35], [1, 8], [3, 0])).batteryOutlets).toBe(3);
  });

  it("marks a rack so small that watts don't decide the size", () => {
    expect(upsAdvice(rack([1, 8]))).toMatchObject({ watts: 20, isSmall: true });
    expect(upsAdvice(rack([2, 35])).isSmall).toBe(true);
    expect(upsAdvice(rack([3, 35])).isSmall).toBe(false);
  });
});

describe("describeRuntime", () => {
  const runtime = (over: Partial<UpsRuntime>): UpsRuntime => ({
    watts: 200,
    upsWatts: 510,
    seconds: 600,
    floorChargePct: 27,
    confidence: "interpolated",
    testedRange: "inside",
    ...over,
  });

  it("names the charge the test stopped at", () => {
    expect(describeRuntime(runtime({}))).toBe("About 10 minutes to reach 27% charge");
    expect(describeRuntime(runtime({ seconds: 62 }))).toBe("About 1 minute to reach 27% charge");
  });

  it("gives a limit, not a figure, outside the tested loads", () => {
    expect(describeRuntime(runtime({ testedRange: "below", seconds: 1530, floorChargePct: 24 }))).toBe("At least 25 minutes to reach 24% charge");
    expect(describeRuntime(runtime({ testedRange: "above", seconds: 150, floorChargePct: 68 }))).toBe("Under 3 minutes to reach 68% charge");
  });

  it("says so when the rack is more than the UPS can power", () => {
    expect(describeRuntime(runtime({ watts: 511, testedRange: "above" }))).toBe("Too much for this UPS, which is rated for 510 W");
  });
});
