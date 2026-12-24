import { useEffect, useState } from "react";
import {
  estimateBill,
  loadBillSettings,
  LOAD_STEP_PERCENT,
  MAX_LOAD_PERCENT,
  MIN_LOAD_PERCENT,
  parseCents,
  saveBillSettings,
} from "../lib/electricBill";

const dollarsAndCents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const wholeDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

// The Power page's electric bill section: a typical-load slider and a
// price, and what they come to for this rack.
// The load belongs to the page, because the UPS section uses it too.
interface ElectricBillProps {
  estimatedWatts: number;
  loadPercent: number;
  onLoadPercentChange: (loadPercent: number) => void;
}

export function ElectricBill({ estimatedWatts, loadPercent, onLoadPercentChange }: ElectricBillProps) {
  // Kept as typed, so a half-typed "14." isn't rewritten under the cursor.
  const [centsText, setCentsText] = useState(() => String(loadBillSettings().centsPerKwh));
  const cents = parseCents(centsText);
  const bill = cents === null ? null : estimateBill(estimatedWatts, loadPercent, cents);
  const averageWatts = Math.round(estimatedWatts * (loadPercent / 100));

  // An unusable price isn't saved; the last good one stays.
  useEffect(() => {
    if (cents !== null) saveBillSettings({ loadPercent, centsPerKwh: cents });
  }, [loadPercent, cents]);

  return (
    <section className="electric-bill" aria-labelledby="electric-bill-heading">
      <h2 id="electric-bill-heading">Electric bill</h2>
      <div className="bill-controls">
        <div className="bill-control bill-control--load">
          <label htmlFor="typical-load">Typical load</label>
          <input
            id="typical-load"
            type="range"
            min={MIN_LOAD_PERCENT}
            max={MAX_LOAD_PERCENT}
            step={LOAD_STEP_PERCENT}
            value={loadPercent}
            onChange={(e) => onLoadPercentChange(Number(e.target.value))}
            aria-valuetext={`${loadPercent}%, about ${averageWatts} watts`}
          />
          <span className="bill-control-value">
            {loadPercent}% of the estimate, about {averageWatts} W
          </span>
        </div>
        <div className="bill-control">
          <label htmlFor="price-per-kwh">Price per kWh, in cents</label>
          <input
            id="price-per-kwh"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={centsText}
            onChange={(e) => setCentsText(e.target.value)}
            aria-invalid={cents === null}
            aria-describedby="price-hint"
          />
          <span id="price-hint" className="bill-control-value">
            {cents === null ? "Enter a price in cents, like 18 or 14.7" : "It's on your electric bill"}
          </span>
        </div>
      </div>

      <dl className="bill-result">
        <div>
          <dt>A month</dt>
          <dd>{bill ? dollarsAndCents.format(bill.dollarsPerMonth) : "—"}</dd>
        </div>
        <div>
          <dt>A year</dt>
          <dd>{bill ? wholeDollars.format(bill.dollarsPerYear) : "—"}</dd>
        </div>
      </dl>
      <p className="section-note">
        Running all day, every day. Most homelab gear idles most of the time, so the bill uses a share of the estimate.
        The slider starts at 40% because one real six-PC rack measured close to that. If you have a UPS or a plug-in
        meter that shows watts, set it to match yours. 18¢ is about the 2026 US average for homes.
      </p>
    </section>
  );
}
