import { useState } from "react";
import { CategorySwatch, categoryColorClass } from "../components/CategorySwatch";
import { ElectricBill } from "../components/ElectricBill";
import { UpsAdvice } from "../components/UpsAdvice";
import { loadBillSettings } from "../lib/electricBill";
import { CATEGORY_LABELS } from "../lib/catalogSearch";
import { categoryTotals, formatWatts, powerSegments, type PowerSummary } from "../lib/power";

interface PowerProps {
  summary: PowerSummary;
  onOpenBuild: () => void;
}

const percent = (share: number) => (share > 0 && share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`);

// What the rack on the Build page could draw, device by device. The bar is
// the picture, in the category colors the other pages use. The table under it
// holds every number, so nothing depends on telling colors apart or hovering.
export function Power({ summary, onOpenBuild }: PowerProps) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  // Shared by the electric bill's slider and the UPS section.
  const [loadPercent, setLoadPercent] = useState(() => loadBillSettings().loadPercent);
  const segments = powerSegments(summary);
  const active = segments.find((s) => s.key === activeKey) ?? null;

  return (
    <>
      <header className="page-header">
        <h1>Power</h1>
        <p>An estimate for the rack on the Build page. It updates as you add and remove devices there.</p>
      </header>

      {summary.lines.length === 0 ? (
        <p className="state-message">
          Nothing is placed yet.{" "}
          <button type="button" className="link-button" onClick={onOpenBuild}>
            Place a device on the Build page
          </button>{" "}
          to see what it could draw.
        </p>
      ) : (
        <section aria-labelledby="power-total-heading">
          <h2 id="power-total-heading" className="power-label">
            Estimated watts
          </h2>
          <p className="power-total">
            {formatWatts(summary.totalWatts)} <span className="power-unit">W</span>
          </p>
          <p className="section-note">
            {summary.deviceCount} device{summary.deviceCount === 1 ? "" : "s"}. This is closer to the most they'd draw
            than to an everyday average: mini PCs count as their processor's rated watts (35 for most), and network gear
            as the maker's maximum. Anything powered over Ethernet (PoE) isn't included.
          </p>

          {segments.length > 0 && (
            <div className="power-chart" onMouseLeave={() => setActiveKey(null)}>
              <div
                className="power-bar"
                role="img"
                aria-label={`Each device's share of ${formatWatts(summary.totalWatts)} watts. The table below has the numbers.`}
              >
                {segments.map((s) => (
                  <div
                    key={s.key}
                    className={`power-segment ${categoryColorClass(s.category)}${active && active.key !== s.key ? " is-dimmed" : ""}`}
                    style={{ flexGrow: s.share }}
                    onMouseEnter={() => setActiveKey(s.key)}
                    onClick={() => setActiveKey(s.key)}
                  />
                ))}
              </div>
              <ul className="category-legend">
                {categoryTotals(summary).map((t) => (
                  <li key={t.category}>
                    <CategorySwatch category={t.category} />
                    {CATEGORY_LABELS[t.category]}: {formatWatts(t.watts)} W
                  </li>
                ))}
              </ul>
              <p className="power-readout" aria-hidden="true">
                {active
                  ? `${active.label}: ${formatWatts(active.watts)} W, ${percent(active.share)} of the total`
                  : "Point at or tap a part of the bar to see its device."}
              </p>
            </div>
          )}

          <table className="spec-table">
            <caption className="sr-only">Estimated watts for each device in the rack, biggest first</caption>
            <thead>
              <tr>
                <th>Device</th>
                <th className="numeric">Quantity</th>
                <th className="numeric power-each">Watts each</th>
                <th className="numeric">Watts</th>
                <th className="numeric">Share</th>
              </tr>
            </thead>
            <tbody>
              {summary.lines.map((l) => (
                <tr
                  key={l.deviceId}
                  className={active?.key === l.deviceId ? "is-active" : undefined}
                  onMouseEnter={() => setActiveKey(l.watts > 0 ? l.deviceId : null)}
                  onMouseLeave={() => setActiveKey(null)}
                >
                  <td className="power-device">
                    <CategorySwatch category={l.category} />
                    <span className="item-name">{l.name}</span>
                  </td>
                  <td className="numeric">{l.quantity}</td>
                  <td className="numeric power-each">{formatWatts(l.wattsEach)}</td>
                  <td className="numeric">{formatWatts(l.watts)}</td>
                  <td className="numeric">{percent(summary.totalWatts > 0 ? l.watts / summary.totalWatts : 0)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td className="numeric">{summary.deviceCount}</td>
                <td className="power-each" />
                <td className="numeric">{formatWatts(summary.totalWatts)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {summary.totalWatts > 0 && (
        <>
          <ElectricBill estimatedWatts={summary.totalWatts} loadPercent={loadPercent} onLoadPercentChange={setLoadPercent} />
          <UpsAdvice summary={summary} loadPercent={loadPercent} />
        </>
      )}
    </>
  );
}
