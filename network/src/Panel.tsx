import {
  KINDS, addPort, cableOn, farEnd, findDevice, findPort, removePort, renameDevice, renamePort,
  type Diagram, type PortRef,
} from "./diagram";
import { NameField } from "./NameField";

export type Selection = { type: "device" | "cable"; id: string } | null;

interface Props {
  diagram: Diagram;
  selection: Selection;
  onChange: (next: Diagram) => void;
  onSelect: (selection: Selection) => void;
  onStartConnect: (deviceId: string) => void;
  onRemove: (selection: Selection) => void;
}

// "Switch, port 3"
export const describeEnd = (diagram: Diagram, ref: PortRef): string =>
  `${findDevice(diagram, ref.deviceId)?.name}, port ${findPort(diagram, ref)?.name}`;

// What's selected on the map, and what can be done with it.
export function Panel({ diagram, selection, onChange, onSelect, onStartConnect, onRemove }: Props) {
  const device = selection?.type === "device" ? findDevice(diagram, selection.id) : undefined;
  const cable = selection?.type === "cable" ? diagram.cables.find((c) => c.id === selection.id) : undefined;

  if (cable) {
    return (
      <aside className="panel" aria-label="Selected cable">
        <PanelHeader title="Cable" onClose={() => onSelect(null)} />
        <ul className="cable-ends">
          {cable.ends.map((end) => (
            <li key={end.deviceId}>
              <button type="button" className="link" onClick={() => onSelect({ type: "device", id: end.deviceId })}>
                {describeEnd(diagram, end)}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onRemove(selection)}>
          Remove cable
        </button>
      </aside>
    );
  }

  if (!device) return null;

  return (
    <aside className="panel" aria-label={`Selected device: ${device.name}`}>
      <PanelHeader title={KINDS[device.kind].label} onClose={() => onSelect(null)} />
      <div className="field">
        <span className="field-title">Name</span>
        <NameField key={device.id} label="Device name" value={device.name} onSave={(name) => onChange(renameDevice(diagram, device.id, name))} />
      </div>
      <button type="button" className="primary" onClick={() => onStartConnect(device.id)}>
        Connect to another device
      </button>
      <h3>Ports</h3>
      <ul className="ports">
        {device.ports.map((port) => {
          const ref = { deviceId: device.id, portId: port.id };
          const plugged = cableOn(diagram, ref);
          return (
            <li key={port.id}>
              <NameField label={`Name of port ${port.name}`} value={port.name} onSave={(name) => onChange(renamePort(diagram, ref, name))} />
              {plugged ? (
                <button type="button" className="link" onClick={() => onSelect({ type: "cable", id: plugged.id })}>
                  {describeEnd(diagram, farEnd(plugged, ref))}
                </button>
              ) : (
                <>
                  <span className="free">Free</span>
                  <button type="button" className="quiet" aria-label={`Remove port ${port.name}`} onClick={() => onChange(removePort(diagram, ref))}>
                    Remove
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <div className="panel-actions">
        <button type="button" onClick={() => onChange(addPort(diagram, device.id))}>
          Add a port
        </button>
        <button type="button" onClick={() => onRemove(selection)}>
          Remove device
        </button>
      </div>
    </aside>
  );
}

function PanelHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="panel-header">
      <h2>{title}</h2>
      <button type="button" className="quiet" onClick={onClose}>
        Close
      </button>
    </div>
  );
}
