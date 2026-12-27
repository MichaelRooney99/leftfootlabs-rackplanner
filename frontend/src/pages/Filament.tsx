import { Fragment, useEffect, useState } from "react";
import { PrintTime } from "../components/PrintTime";
import { costOf, loadFilamentPrice, parseDollars, saveFilamentPrice, type FilamentSummary } from "../lib/filament";

interface FilamentProps {
  summary: FilamentSummary;
  printed: ReadonlySet<string>;
  onTogglePrinted: (key: string) => void;
  onOpenBuild: () => void;
}

const dollarsAndCents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// What's left to print for the rack on the Build page: weight, time and
// cost, part by part. Anything already printed can be ticked off.
export function Filament({ summary, printed, onTogglePrinted, onOpenBuild }: FilamentProps) {
  // Kept as typed, so a half-typed "19." isn't rewritten under the cursor.
  const [priceText, setPriceText] = useState(() => String(loadFilamentPrice()));
  const price = parseDollars(priceText);
  // An unusable price isn't saved; the last good one stays.
  useEffect(() => {
    if (price !== null) saveFilamentPrice(price);
  }, [price]);

  const { parts, toPrint, total } = summary;
  const units = [...new Set(parts.map((p) => p.startU))];
  const anyPrinted = parts.some((p) => printed.has(p.key));
  const anyUnknown = parts.some((p) => p.estimate === null);

  return (
    <>
      <header className="page-header">
        <h1>Filament</h1>
        <p>What it takes to print the rack on the Build page. It updates as you change things there.</p>
      </header>

      {parts.length === 0 ? (
        <p className="state-message">
          Nothing is placed yet.{" "}
          <button type="button" className="link-button" onClick={onOpenBuild}>
            Place a tray or panel on the Build page
          </button>{" "}
          to see what it takes to print.
        </p>
      ) : (
        <section aria-labelledby="filament-total-heading">
          <h2 id="filament-total-heading" className="power-label">
            Left to print
          </h2>
          <dl className="bill-result filament-result">
            <div>
              <dt>Filament</dt>
              <dd>
                {toPrint.grams} <span className="power-unit">g</span>
              </dd>
            </div>
            <div>
              <dt>Print time</dt>
              <dd>
                <PrintTime minutes={toPrint.minutes} />
              </dd>
            </div>
            <div>
              <dt>Cost</dt>
              <dd>{price === null ? "–" : dollarsAndCents.format(costOf(toPrint.grams, price))}</dd>
            </div>
          </dl>
          {anyPrinted && (
            <p className="section-note">
              The whole rack is {total.grams} g. Parts you've ticked as already printed aren't counted above.
            </p>
          )}

          <div className="bill-control filament-price">
            <label htmlFor="filament-price">Filament price, dollars per kg</label>
            <input
              id="filament-price"
              type="text"
              inputMode="decimal"
              value={priceText}
              onChange={(e) => setPriceText(e.target.value)}
              aria-invalid={price === null}
              aria-describedby={price === null ? "filament-price-error" : undefined}
            />
            {price === null && (
              <span id="filament-price-error" className="bill-control-value">
                Type a price, like 20.
              </span>
            )}
          </div>

          <table className="spec-table filament-table">
            <caption className="sr-only">Each printed part in the rack, top shelf first</caption>
            <thead>
              <tr>
                <th>Part</th>
                <th className="numeric">Filament</th>
                <th className="numeric">Time</th>
                <th className="numeric filament-cost">Cost</th>
                <th className="filament-printed">Printed</th>
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <Fragment key={u}>
                  <tr className="filament-unit">
                    <th scope="rowgroup" colSpan={5}>
                      U{u}
                    </th>
                  </tr>
                  {parts
                    .filter((p) => p.startU === u)
                    .map((p) => {
                      const done = printed.has(p.key);
                      return (
                        <tr key={p.key} className={done ? "is-printed" : undefined}>
                          <td>{p.label}</td>
                          <td className="numeric">{p.estimate ? `${p.estimate.grams} g` : "–"}</td>
                          <td className="numeric">{p.estimate ? <PrintTime minutes={p.estimate.minutes} /> : "–"}</td>
                          <td className="numeric filament-cost">
                            {p.estimate && price !== null ? dollarsAndCents.format(costOf(p.estimate.grams, price)) : "–"}
                          </td>
                          <td className="filament-printed">
                            <label className="filament-check">
                              <input type="checkbox" checked={done} onChange={() => onTogglePrinted(p.key)} />
                              <span className="sr-only">
                                {p.label}, U{u}: already printed
                              </span>
                            </label>
                          </td>
                        </tr>
                      );
                    })}
                </Fragment>
              ))}
            </tbody>
          </table>

          {anyUnknown && (
            <p className="section-note">
              A part with a dash has no estimate, so it isn't in the totals. Usually something on that shelf doesn't fit yet.
            </p>
          )}
          <p className="section-note">
            <strong>PETG is the filament to use.</strong> These parts sit against warm gear all day, and PLA can soften and
            sag in that heat. PETG holds its shape at higher temperatures.
          </p>
          <p className="section-note">
            Weight and time are for PETG on a Bambu Lab A1: 0.2mm layers, 2 walls, 15% infill, no supports. Your slicer has the
            final number, since another printer or other settings will change both. Time counts each part as its own print, except
            that a shelf's cable clips print together, and so do its blanks.
          </p>
        </section>
      )}
    </>
  );
}
