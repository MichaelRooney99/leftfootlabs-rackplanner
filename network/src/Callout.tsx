import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { CloseButton } from "./PanelHeader";

interface Props {
  title: string;
  tone: "alert" | "tool";
  at: number; // how far down the map its point should be
  onClose: () => void;
  children: ReactNode;
}

const MARGIN = 12;
const CORNER = 26; // the point can't sit on a rounded corner

// A speech bubble over the map that points at a field in the panel.
export function Callout({ title, tone, at, onClose, children }: Props) {
  const box = useRef<HTMLDivElement>(null);

  // Placed after every draw, because its height depends on what's in it.
  useLayoutEffect(() => {
    const el = box.current!;
    const room = el.parentElement!.clientHeight;
    const height = el.offsetHeight;
    const top = Math.max(MARGIN, Math.min(room - height - MARGIN, at - height / 2));
    el.style.setProperty("--top", `${top}px`);
    el.style.setProperty("--point", `${Math.max(CORNER, Math.min(height - CORNER, at - top))}px`);
  });

  return (
    <div ref={box} className={`callout ${tone}`} role={tone === "alert" ? "alert" : "dialog"} aria-label={title} style={{ "--top": "0px" } as CSSProperties}>
      <div className="callout-body">
        <div className="panel-header">
          <h2>{title}</h2>
          <CloseButton onClose={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}
