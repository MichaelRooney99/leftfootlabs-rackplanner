export function PanelHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="panel-header">
      <h2>{title}</h2>
      <CloseButton onClose={onClose} />
    </div>
  );
}

// The same + that connects devices, turned into an X.
export function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="close" aria-label="Close" onClick={onClose}>
      <svg width="16" height="16" viewBox="-8 -8 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M-7 0H7M0 -7V7" transform="rotate(45)" />
      </svg>
    </button>
  );
}
