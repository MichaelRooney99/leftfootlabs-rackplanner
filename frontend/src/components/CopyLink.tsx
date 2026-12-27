import { useEffect, useRef, useState } from "react";

// A link with a button that copies it. Where the browser won't let a page
// copy (plain http, or a blocked permission), the link is selected instead,
// ready for the keyboard or a long press.
export function CopyLink({ href, label }: { href: string; label: string }) {
  const [result, setResult] = useState<"copied" | "selected" | null>(null);
  const link = useRef<HTMLElement>(null);

  // "Copied" goes back to the plain icon after a moment.
  useEffect(() => {
    if (result !== "copied") return;
    const timer = setTimeout(() => setResult(null), 3000);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(href);
      setResult("copied");
    } catch {
      if (link.current) window.getSelection()?.selectAllChildren(link.current);
      setResult("selected");
    }
  }

  return (
    <div className="state-message save-success copy-link">
      <p>
        {label} <code ref={link}>{href}</code>
      </p>
      {/* Always here, so a screen reader hears it change. */}
      <span className="copy-link-result" role="status">
        {result === "copied" ? "Copied" : result === "selected" ? "Couldn't copy it. The link is selected, so copy it from there." : ""}
      </span>
      <button type="button" className="copy-link-button" onClick={copy} aria-label="Copy link" title="Copy link">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {result === "copied" ? (
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          ) : (
            <>
              <rect x="9" y="9" width="11" height="11" rx="2" />
              <path d="M5 15H4V6a2 2 0 0 1 2-2h9v1" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
