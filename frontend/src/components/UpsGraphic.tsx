import { CATEGORY_LABELS } from "../lib/catalogSearch";
import { categoryTotals, type PowerSummary } from "../lib/power";
import { CategorySwatch, categoryColorClass } from "./CategorySwatch";

interface UpsGraphicProps {
  summary: PowerSummary;
  loadPercent: number;
  upsWatts: number; // the UPS to draw the rack against
}

// A picture of the two things that decide a UPS: how full it gets, and how
// many battery outlets the rack fills. Both use the category colors.
export function UpsGraphic({ summary, loadPercent, upsWatts }: UpsGraphicProps) {
  const totals = categoryTotals(summary);
  const outlets = totals.flatMap((t) => Array.from({ length: t.quantity }, (_, i) => ({ key: `${t.category}-${i}`, category: t.category })));
  const loads = [
    { label: "Normal day", factor: loadPercent / 100 },
    { label: "Full estimate", factor: 1 },
  ].map((l) => ({ ...l, watts: Math.round(summary.totalWatts * l.factor), share: (summary.totalWatts * l.factor) / upsWatts }));

  return (
    <div className="ups-graphic">
      <figure>
        <figcaption>This rack on a {upsWatts} W UPS</figcaption>
        <div
          role="img"
          aria-label={loads.map((l) => `${l.label}: ${l.watts} watts, ${Math.round(l.share * 100)}% of the UPS`).join(". ") + "."}
        >
          <div className="ups-meter-half-label">Half load</div>
          <div className="ups-meter">
            {loads.map((l) => (
              <div key={l.label} className="ups-meter-row">
                <div className="ups-meter-track">
                  <div className="ups-meter-fill" style={{ width: `${Math.min(100, l.share * 100)}%` }}>
                    {totals.map((t) => (
                      <div key={t.category} className={categoryColorClass(t.category)} style={{ flexGrow: t.share }} />
                    ))}
                  </div>
                </div>
                <div className="ups-meter-label">
                  <span>{l.label}</span>
                  <span>
                    {l.watts} W, {Math.round(l.share * 100)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </figure>

      <figure>
        <figcaption>
          The battery outlet{outlets.length === 1 ? "" : "s"} it needs: {outlets.length}
        </figcaption>
        <div className="ups-outlets" aria-hidden="true">
          {outlets.map((o) => (
            <span key={o.key} className={`ups-outlet ${categoryColorClass(o.category)}`}>
              <svg viewBox="0 0 24 24" width="24" height="24">
                <path d="M8 6v6M16 6v6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="12" cy="17.5" r="2" fill="currentColor" />
              </svg>
            </span>
          ))}
        </div>
        <ul className="category-legend">
          {totals.map((t) => (
            <li key={t.category}>
              <CategorySwatch category={t.category} />
              {CATEGORY_LABELS[t.category]}: {t.quantity}
            </li>
          ))}
        </ul>
      </figure>
    </div>
  );
}
