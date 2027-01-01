import { useEffect, useRef, useState } from "react";

interface Props {
  label: string;
  value: string;
  onSave: (name: string) => void;
  onEnter?: () => void; // where the keyboard goes next. Without it, Enter just leaves the box
  placeholder?: string;
  canBeBlank?: boolean;
  startHere?: boolean; // ready to type over as soon as it appears
  numeric?: boolean;
  id?: string;
  invalid?: boolean;
}

// Text that's saved when you leave the box or press Enter, so typing one name
// is one step to undo. Escape puts the old one back.
export function NameField({ label, value, onSave, onEnter, placeholder, canBeBlank, startHere, numeric, id, invalid }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    if (startHere) input.current?.select();
  }, [startHere]);

  return (
    <input
      ref={input}
      id={id}
      aria-label={label}
      aria-invalid={invalid || undefined}
      value={draft ?? value}
      placeholder={placeholder}
      maxLength={60}
      inputMode={numeric ? "numeric" : undefined}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const next = draft?.trim();
        if (!cancelled.current && next !== undefined && next !== value && (next || canBeBlank)) onSave(next);
        cancelled.current = false;
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== "Escape") return;
        e.stopPropagation();
        cancelled.current = e.key === "Escape";
        e.currentTarget.blur();
        if (e.key === "Enter") onEnter?.();
      }}
    />
  );
}
