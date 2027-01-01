import { useEffect, useRef, useState } from "react";
import { cableOn, findDevice, suggestPorts, type Diagram, type PortRef } from "./diagram";

interface Props {
  diagram: Diagram;
  deviceIds: [string, string];
  onAddPort: (deviceId: string) => void;
  onConnect: (a: PortRef, b: PortRef) => void;
  onCancel: () => void;
}

// Asks which port each end goes in. The next free one is already picked, so
// pressing Connect is enough.
export function ConnectDialog({ diagram, deviceIds, onAddPort, onConnect, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState<(string | undefined)[]>([undefined, undefined]);
  const connectButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    connectButton.current?.focus();
  }, []);

  const suggested = suggestPorts(diagram, ...deviceIds);
  const portIds = picked.map((id, i) => id ?? suggested[i]?.id);
  const [a, b] = portIds;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="connect-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (a && b) onConnect({ deviceId: deviceIds[0], portId: a }, { deviceId: deviceIds[1], portId: b });
        }}
      >
        <h2 id="connect-title">Which ports?</h2>
        {deviceIds.map((id, i) => {
          const device = findDevice(diagram, id)!;
          return (
            <div className="field" key={id}>
              {portIds[i] ? <label htmlFor={`port-${i}`}>{device.name}</label> : <span className="field-title">{device.name}</span>}
              {portIds[i] ? (
                <select id={`port-${i}`} value={portIds[i]} onChange={(e) => setPicked((now) => now.map((p, n) => (n === i ? e.target.value : p)))}>
                  {device.ports.map((port) => {
                    const used = cableOn(diagram, { deviceId: id, portId: port.id }) !== undefined;
                    return (
                      <option key={port.id} value={port.id} disabled={used}>
                        {port.name}
                        {port.description ? `, ${port.description}` : ""}
                        {used ? " (in use)" : ""}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <div className="no-ports">
                  <span>Every port is in use.</span>
                  <button type="button" onClick={() => onAddPort(id)}>
                    Add a port
                  </button>
                </div>
              )}
            </div>
          );
        })}
        <div className="dialog-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" ref={connectButton} className="primary" disabled={!a || !b}>
            Connect
          </button>
        </div>
      </form>
    </dialog>
  );
}
