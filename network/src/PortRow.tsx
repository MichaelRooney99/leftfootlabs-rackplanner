import { useId, useState } from "react";
import { portName } from "./checks";
import {
  cablesOn, copyConfigDown, editPort, farEnd, findDevice, hasVlans, removePort, renamePort, type Diagram, type Port, type PortRef,
} from "./diagram";
import { Help } from "./Help";
import { NameField } from "./NameField";
import type { Selection } from "./Panel";
import { vlanSummary, type PortConfig } from "./ports";

interface Props {
  diagram: Diagram;
  deviceId: string;
  port: Port;
  onChange: (next: Diagram) => void;
  onSelect: (selection: Selection) => void;
}

const SPEEDS = ["100 Mb", "1 Gb", "2.5 Gb", "10 Gb"];

export function VlanSelect({ id, diagram, value, unset, onPick }: { id: string; diagram: Diagram; value?: number; unset: string; onPick: (vlan?: number) => void }) {
  return (
    <select id={id} value={value ?? ""} onChange={(e) => onPick(e.target.value ? Number(e.target.value) : undefined)}>
      <option value="">{unset}</option>
      {diagram.networks.map((network) => (
        <option key={network.vlan} value={network.vlan}>
          {network.vlan} {network.name}
        </option>
      ))}
    </select>
  );
}

// One port: its number, what it's for, what's plugged in, and its settings.
export function PortRow({ diagram, deviceId, port, onChange, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref: PortRef = { deviceId, portId: port.id };
  const device = findDevice(diagram, deviceId)!;
  const cables = cablesOn(diagram, ref);
  const vlans = hasVlans(device, port);
  const edit = (change: Partial<Port>) => onChange(editPort(diagram, ref, change));

  return (
    <li className="port">
      {port.wlan && <Help topic="ssid" htmlFor={`${id}-name`} />}
      <div className="port-names">
        <NameField
          id={`${id}-name`}
          label={port.wlan ? "SSID" : `Port ${port.name}, number or short name`}
          value={port.name}
          onSave={(name) => onChange(renamePort(diagram, ref, name))}
        />
        {!port.wlan && (
          <NameField
            label={`Port ${port.name}, description`}
            value={port.description ?? ""}
            placeholder="Description"
            canBeBlank
            onSave={(description) => edit({ description: description || undefined })}
          />
        )}
      </div>

      {port.wlan && (
        <div className="field">
          <Help topic="wlanVlan" htmlFor={`${id}-wlan`} />
          <VlanSelect
            id={`${id}-wlan`}
            diagram={diagram}
            value={port.config?.native}
            unset="Not set"
            onPick={(native) => edit({ config: native === undefined ? undefined : { native, tagged: [] } })}
          />
        </div>
      )}
      {port.wlan && (
        <div className="toggle-row">
          <Help topic="wpa" htmlFor={`${id}-wpa`} />
          <input id={`${id}-wpa`} type="checkbox" role="switch" className="toggle" checked={!port.open} onChange={(e) => edit({ open: !e.target.checked || undefined })} />
        </div>
      )}

      <div className="port-line">
        <span className="port-plugged">
          {cables.length === 0 && <span className="dim">{port.wlan ? "Nobody connected" : "Free"}</span>}
          {cables.map((cable) => (
            <button type="button" className="link" key={cable.id} onClick={() => onSelect({ type: "cable", id: cable.id })}>
              {portName(diagram, farEnd(cable, ref))}
            </button>
          ))}
        </span>
        {port.wlan ? (
          <button type="button" className="quiet" aria-label={`Remove ${port.name}`} onClick={() => onChange(removePort(diagram, ref))}>
            Remove
          </button>
        ) : (
          <button type="button" className="quiet settings" aria-expanded={open} aria-controls={`${id}-settings`} aria-label={`Port ${port.name} settings`} onClick={() => setOpen(!open)}>
            {vlans ? (port.config ? vlanSummary(port.config) : "No VLANs set") : "Settings"}
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d={open ? "M2 8l4-4 4 4" : "M2 4l4 4 4-4"} />
            </svg>
          </button>
        )}
      </div>

      {open && !port.wlan && (
        <div className="port-settings" id={`${id}-settings`}>
          {vlans && <PortVlans id={id} diagram={diagram} config={port.config} onEdit={(config) => edit({ config })} />}
          <div className="field">
            <Help topic="speed" htmlFor={`${id}-speed`} />
            <select id={`${id}-speed`} value={port.speed ?? ""} onChange={(e) => edit({ speed: e.target.value || undefined })}>
              <option value="">Not set</option>
              {SPEEDS.map((speed) => (
                <option key={speed}>{speed}</option>
              ))}
            </select>
          </div>
          <div className="panel-actions">
            {vlans && port.config && device.ports[device.ports.length - 1].id !== port.id && (
              <button type="button" onClick={() => onChange(copyConfigDown(diagram, ref))}>
                Use these VLANs on every port below
              </button>
            )}
            <button type="button" onClick={() => onChange(removePort(diagram, ref))}>
              Remove port
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

// The untagged VLAN first. The rest only matter once that's picked.
function PortVlans({ id, diagram, config, onEdit }: { id: string; diagram: Diagram; config?: PortConfig; onEdit: (config?: PortConfig) => void }) {
  const others = diagram.networks.filter((network) => network.vlan !== config?.native);
  const without = (vlans: number[] | undefined, vlan: number) => (vlans ?? []).filter((v) => v !== vlan);

  function pickNative(native?: number) {
    if (native === undefined) return onEdit(undefined);
    onEdit({ native, tagged: without(config?.tagged, native), alsoUntagged: without(config?.alsoUntagged, native) });
  }

  function setMember(vlan: number, as: string) {
    const base = { ...config!, tagged: without(config!.tagged, vlan), alsoUntagged: without(config!.alsoUntagged, vlan) };
    if (as === "tagged") base.tagged = [...base.tagged, vlan];
    if (as === "untagged") base.alsoUntagged = [...base.alsoUntagged, vlan];
    onEdit(base);
  }

  return (
    <>
      <div className="field">
        <Help topic="native" htmlFor={`${id}-native`} />
        <VlanSelect id={`${id}-native`} diagram={diagram} value={config?.native} unset="Not set" onPick={pickNative} />
      </div>
      {config && others.length > 0 && (
        <div className="field">
          <Help topic="member" />
          {others.map((network) => (
            <div className="member" key={network.vlan}>
              <label htmlFor={`${id}-${network.vlan}`}>
                <span className="swatch" style={{ background: network.color }} />
                {network.vlan} {network.name}
              </label>
              <select
                id={`${id}-${network.vlan}`}
                value={config.tagged.includes(network.vlan) ? "tagged" : config.alsoUntagged?.includes(network.vlan) ? "untagged" : ""}
                onChange={(e) => setMember(network.vlan, e.target.value)}
              >
                <option value="">Not on this port</option>
                <option value="tagged">Tagged</option>
                <option value="untagged">Untagged</option>
              </select>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
