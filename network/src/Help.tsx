import { useEffect, useId, useRef, useState } from "react";
import { HELP, type HelpText, type HelpTopic } from "./helpText";

const WIDTH = 300;

// A field's title. Resting on it, or pressing the ?, explains the field.
export function Help({ topic, htmlFor }: { topic: HelpTopic; htmlFor?: string }) {
  const help: HelpText = HELP[topic];
  const [spot, setSpot] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const pinned = useRef(false); // opened with a press, so moving away doesn't close it
  const wait = useRef<number>();
  const root = useRef<HTMLSpanElement>(null);
  const id = useId();

  const show = () => {
    const box = root.current!.getBoundingClientRect();
    const left = Math.max(12, Math.min(box.left, innerWidth - WIDTH - 12));
    // Opens upward in the lower half of the screen.
    setSpot(box.top > innerHeight / 2 ? { left, bottom: innerHeight - box.top + 6 } : { left, top: box.bottom + 6 });
  };
  const hide = () => {
    pinned.current = false;
    clearTimeout(wait.current);
    setSpot(null);
  };

  const open = spot !== null;
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => !root.current?.contains(e.target as Node) && hide();
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      hide();
    };
    // Captured, so Escape closes this and nothing behind it.
    document.addEventListener("pointerdown", outside);
    document.addEventListener("scroll", outside, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("scroll", outside, true);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);
  useEffect(() => () => clearTimeout(wait.current), []);

  return (
    <span
      className="help"
      ref={root}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(wait.current);
        if (!open) wait.current = window.setTimeout(show, 350);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse" || pinned.current) return;
        clearTimeout(wait.current);
        // Long enough to reach the link.
        wait.current = window.setTimeout(hide, 250);
      }}
    >
      {htmlFor ? <label htmlFor={htmlFor}>{help.title}</label> : <span className="field-title">{help.title}</span>}
      <button
        type="button"
        className="help-button"
        aria-label={`About ${help.title}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          if (pinned.current) return hide();
          clearTimeout(wait.current);
          pinned.current = true;
          show();
        }}
      >
        ?
      </button>
      {spot && (
        <span className="help-card" id={id} role="note" style={{ ...spot, width: `min(${WIDTH}px, calc(100vw - 24px))` }}>
          <strong>{help.title}</strong>
          <span>{help.what}</span>
          <span>
            <em>Left blank:</em> {help.blank}
          </span>
          {help.link && (
            <a href={help.link} target="_blank" rel="noreferrer">
              Read more
            </a>
          )}
        </span>
      )}
    </span>
  );
}
