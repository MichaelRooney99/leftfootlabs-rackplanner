import { Router } from "express";
import { DISCHARGE_CURVES, UPS_REALPOWER_NOMINAL_WATTS } from "../data/dischargeCurves.js";
import { estimateRuntime } from "../lib/runtimeEstimator.js";
import type { UpsRuntime } from "../types/index.js";

export const powerRouter = Router();

// How long the UPS we measured would hold a given draw. Takes a wattage
// rather than a saved layout's id, so the Power page can ask about a rack
// that's still being built, and the measured data stays in one place.
powerRouter.get("/runtime", (req, res) => {
  const raw = req.query.watts;
  const watts = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  if (!Number.isFinite(watts) || watts <= 0) {
    res.status(400).json({ error: "watts must be a number above 0" });
    return;
  }

  const estimate = estimateRuntime(watts);
  const testedLoads = DISCHARGE_CURVES.map((c) => c.loadPct);
  const body: UpsRuntime = {
    watts,
    upsWatts: UPS_REALPOWER_NOMINAL_WATTS,
    seconds: estimate.secondsToObservedFloor,
    floorChargePct: estimate.observedFloorChargePct,
    confidence: estimate.confidence,
    // Outside the tested loads the estimator returns the nearest test
    // unchanged. A lighter load really lasts longer than that and a heavier
    // one shorter, so say which side it's on.
    testedRange: !estimate.loadExtrapolated
      ? "inside"
      : estimate.loadPctUsed < Math.min(...testedLoads)
        ? "below"
        : "above",
  };
  res.json(body);
});
