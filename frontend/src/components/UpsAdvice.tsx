import { useEffect, useState } from "react";
import { fetchUpsRuntime, type UpsRuntime } from "../lib/api";
import { formatWatts, type PowerSummary } from "../lib/power";
import { describeRuntime, SMALL_UPS_WATTS, upsAdvice } from "../lib/ups";
import { UpsGraphic } from "./UpsGraphic";

// Asks the server how long the measured UPS would hold this draw. Waits a
// moment first, so dragging the load slider doesn't ask at every step.
function useUpsRuntime(watts: number): UpsRuntime | "loading" | "failed" {
  const [result, setResult] = useState<UpsRuntime | "loading" | "failed">("loading");
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => {
      fetchUpsRuntime(watts, abort.signal)
        .then(setResult)
        .catch(() => {
          if (!abort.signal.aborted) setResult("failed");
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [watts]);
  return result;
}

function RuntimeRow({ label, watts }: { label: string; watts: number }) {
  const runtime = useUpsRuntime(watts);
  return (
    <tr>
      <th scope="row">{label}</th>
      <td className="numeric">{formatWatts(watts)} W</td>
      <td>
        {runtime === "loading" ? "Checking…" : runtime === "failed" ? "Couldn't load this. Try again in a minute." : describeRuntime(runtime)}
      </td>
    </tr>
  );
}

// The Power page's UPS section: what size to look for, and how long the
// one UPS we've measured would hold this rack.
export function UpsAdvice({ summary, loadPercent }: { summary: PowerSummary; loadPercent: number }) {
  const advice = upsAdvice(summary);
  const typicalWatts = Math.round(summary.totalWatts * loadPercent) / 100;

  return (
    <section className="ups-advice" aria-labelledby="ups-heading">
      <h2 id="ups-heading">UPS (battery backup) Recommendations</h2>
      <p className="ups-intro">
        Sized to give everything time to shut down cleanly when the power goes out, not to run through the whole outage.
      </p>

      <div className="ups-columns">
        <div className="ups-numbers">
          <dl className="bill-result">
            <div>
              <dt>Rated for at least</dt>
              <dd>{advice.isSmall ? "Any size" : `${advice.watts} W`}</dd>
            </div>
            <div>
              <dt>Battery outlets, at least</dt>
              <dd>{advice.batteryOutlets}</dd>
            </div>
          </dl>
          <p className="section-note">
            {advice.isSmall
              ? "This rack draws so little that even a small UPS has the watts. Choose by battery outlets."
              : "That's about twice what the rack could draw at its busiest, so the battery is never more than half loaded."}
          </p>
        </div>
        <UpsGraphic summary={summary} loadPercent={loadPercent} upsWatts={Math.max(advice.watts, SMALL_UPS_WATTS)} />
        <div className="ups-checks">
          <h3>What to check before you buy</h3>
          <ul className="ups-checklist">
            <li>
              <strong>Watts, not VA.</strong> The big number on the box is usually VA, which is higher. The watts are in the
              specs.
            </li>
            <li>
              <strong>Battery outlets, not just surge.</strong> Many have both kinds, and surge-only outlets go dead with the
              power. Six small PCs can fill the battery side long before the watts run out.
            </li>
            <li>
              <strong>Room for the network switch.</strong> Only one computer is plugged into the UPS's data port. The rest
              hear about the outage over the network, so the switch has to stay on too.
            </li>
            <li>
              <strong>A data port that works with NUT.</strong> Network UPS Tools is free software that tells your computers
              to shut down. Look the model up in its{" "}
              <a href="https://networkupstools.org/stable-hcl.html" target="_blank" rel="noopener noreferrer">
                hardware compatibility list
              </a>
              .
            </li>
            <li>
              <strong>Then test it.</strong> With the battery full, unplug the UPS for 30 seconds and check that every
              computer logged the outage. Time a normal shutdown as well, so you know how long yours takes.
            </li>
          </ul>
        </div>
      </div>

      <h3>How long one UPS lasted</h3>
      <div className="ups-table">
        <table className="spec-table">
          <thead>
            <tr>
              <th>This rack</th>
              <th className="numeric">Draw</th>
              <th>On a CyberPower SX950U</th>
            </tr>
          </thead>
          <tbody>
            <RuntimeRow label={`Typical load, ${loadPercent}%`} watts={typicalWatts} />
            <RuntimeRow label="Full estimate" watts={summary.totalWatts} />
          </tbody>
        </table>
      </div>
      <p className="section-note">
        From battery tests on one CyberPower SX950U (950 VA, 510 W). Yours will differ: another model, or an older
        battery, can run much shorter. The tests stopped before the battery was empty, so each time ends at the charge
        shown. "At least" and "under" mean the draw is outside what was tested.
      </p>
    </section>
  );
}
