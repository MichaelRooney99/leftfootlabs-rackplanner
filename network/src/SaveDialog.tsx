import { useEffect, useRef } from "react";
import { PanelHeader } from "./PanelHeader";

export type SaveAs = "png" | "svg" | "file";

const CHOICES: { as: SaveAs; title: string; what: string }[] = [
  { as: "png", title: "Picture (PNG)", what: "To post, print or put in your notes." },
  { as: "svg", title: "Picture (SVG)", what: "Stays sharp at any size. For a website, or to edit." },
  { as: "file", title: "Drawing file", what: "To open here again, or on another computer." },
];

export function SaveDialog({ onSave, onClose }: { onSave: (as: SaveAs) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    first.current?.focus();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label="Save"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <PanelHeader title="Save" onClose={onClose} />
      <ul className="save-choices">
        {CHOICES.map(({ as, title, what }, i) => (
          <li key={as}>
            <button type="button" ref={i === 0 ? first : undefined} onClick={() => onSave(as)}>
              <strong>{title}</strong>
              <span>{what}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="dim">It shows every name and address you've typed, so look it over before you share it.</p>
    </dialog>
  );
}
