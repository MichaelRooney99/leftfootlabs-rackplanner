import type { Check } from "./checks";
import type { Level } from "./ports";

const LEVEL: Record<Level, string> = {
  mismatch: "Mismatch",
  stops: "Doesn't get through",
  leftover: "Left over",
  overlap: "Same addresses",
  note: "Good to know",
};

// Without `onShow` the titles are left out, for when it's clear what the
// checks are about.
export function CheckList({ checks, onShow }: { checks: Check[]; onShow?: (check: Check) => void }) {
  return (
    <ul className="checks">
      {checks.map((check, i) => (
        <li key={i} className={check.level === "note" ? "note" : undefined}>
          <strong>{LEVEL[check.level]}</strong>
          {onShow && (
            <button type="button" className="link" onClick={() => onShow(check)}>
              {check.title}
            </button>
          )}
          <p>{check.message}</p>
        </li>
      ))}
    </ul>
  );
}
