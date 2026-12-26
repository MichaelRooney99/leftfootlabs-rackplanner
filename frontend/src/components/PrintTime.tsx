import { formatPrintTime } from "../lib/filament";

// A print time with a small clock beside it.
export function PrintTime({ minutes }: { minutes: number }) {
  return (
    <span className="print-time">
      <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <circle cx="8" cy="8" r="6.25" />
        <path d="M8 4.5V8l2.5 1.5" />
      </svg>
      <span className="sr-only">Print time: </span>
      {formatPrintTime(minutes)}
    </span>
  );
}
