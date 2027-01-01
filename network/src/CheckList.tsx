import type { Check } from "./checks";
import { checkKey } from "./effects";
import type { Level } from "./ports";

const LEVEL: Record<Level, string> = {
  mismatch: "Mismatch",
  stops: "Doesn't get through",
  leftover: "Left over",
  overlap: "Same addresses",
  note: "Good to know",
};

// Traffic goes missing or to the wrong place. The rest still works.
export const isBroken = (check: Check): boolean => ["mismatch", "stops", "overlap"].includes(check.level);

const tone = (check: Check) => (isBroken(check) ? "broken" : check.level === "note" ? "note" : "caution");

// With `onShow`, each one is a button that goes to where the problem is.
export function CheckList({ checks, onShow }: { checks: Check[]; onShow?: (check: Check) => void }) {
  return (
    <ul className="checks">
      {checks.map((check) => (
        <li key={checkKey(check)}>
          {onShow ? (
            <button type="button" className={`card ${tone(check)}`} onClick={() => onShow(check)}>
              <strong>{LEVEL[check.level]}</strong>
              <span className="card-title">{check.title}</span>
              <span>{check.message}</span>
              <span className="card-action">
                {check.level === "note" ? "Take a look" : "Go fix it"}
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 7h10M8 3l4 4-4 4" />
                </svg>
              </span>
            </button>
          ) : (
            <div className={`card ${tone(check)}`}>
              <strong>{LEVEL[check.level]}</strong>
              <span>{check.message}</span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
