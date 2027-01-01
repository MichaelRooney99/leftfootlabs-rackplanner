export function PanelHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="panel-header">
      <h2>{title}</h2>
      <button type="button" className="quiet" onClick={onClose}>
        Close
      </button>
    </div>
  );
}
