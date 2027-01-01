import { CheckList } from "./CheckList";
import { portName, type Check } from "./checks";
import { Details } from "./Details";
import { addPort, findDevice, findPort, isGuest, isHost, isWireless, kindLabel, markWireless, renameDevice, setHost, type Device, type Diagram } from "./diagram";
import { Help } from "./Help";
import { NameField } from "./NameField";
import { PanelHeader } from "./PanelHeader";
import { PortRow } from "./PortRow";
import { vlanSummary } from "./ports";

export type Selection = { type: "device" | "cable"; id: string } | null;

interface Props {
  diagram: Diagram;
  checks: Check[];
  selection: Selection;
  justAdded: string | null; // a new device, so its name is ready to type over
  onChange: (next: Diagram) => void;
  onSelect: (selection: Selection) => void;
  onStartConnect: (deviceId: string) => void;
  onRemove: (selection: Selection) => void;
  onLeave: (deviceId: string) => void; // back to the device on the map
  onOpenNetworks: () => void;
  onTakeOut: (deviceId: string) => void; // out of the device it runs on
}

// What's selected on the map, and what can be done with it.
export function Panel(props: Props) {
  const { diagram, checks, selection, justAdded, onChange, onSelect, onStartConnect, onRemove, onLeave, onOpenNetworks, onTakeOut } = props;
  const device = selection?.type === "device" ? findDevice(diagram, selection.id) : undefined;
  const cable = selection?.type === "cable" ? diagram.cables.find((c) => c.id === selection.id) : undefined;
  const here = checks.filter((check) => check.on.type === selection?.type && "id" in check.on && check.on.id === selection?.id);

  if (cable) {
    const joinsWlan = cable.ends.some((end) => findPort(diagram, end)?.wlan);
    const wireless = isWireless(diagram, cable);
    return (
      <aside className="panel" aria-label="Selected connection">
        <PanelHeader title={wireless ? "Wireless connection" : "Cable"} onClose={() => onSelect(null)} />
        <CheckList checks={here} />
        <ul className="cable-ends">
          {cable.ends.map((end) => {
            const config = findPort(diagram, end)?.config;
            return (
              <li key={end.deviceId}>
                <button type="button" className="link" onClick={() => onSelect({ type: "device", id: end.deviceId })}>
                  {portName(diagram, end)}
                </button>
                <span className="dim">{config ? `VLAN ${vlanSummary(config)}` : "No VLANs set"}</span>
              </li>
            );
          })}
        </ul>
        {!joinsWlan && (
          <label className="tick">
            <input type="checkbox" checked={wireless} onChange={(e) => onChange(markWireless(diagram, cable.id, e.target.checked))} />
            This is a wireless connection
          </label>
        )}
        <button type="button" onClick={() => onRemove(selection)}>
          Disconnect
        </button>
      </aside>
    );
  }

  if (!device) return null;
  const ports = device.ports.filter((port) => !port.wlan);
  const wlans = device.ports.filter((port) => port.wlan);
  const hosts = diagram.devices.filter((other) => isHost(other) && other.id !== device.id);
  const row = (port: Device["ports"][number]) => (
    <PortRow key={port.id} diagram={diagram} deviceId={device.id} port={port} onChange={onChange} onSelect={onSelect} />
  );

  return (
    <aside className="panel" aria-label={`Selected device: ${device.name}`} key={device.id}>
      <PanelHeader title={kindLabel(device)} onClose={() => onSelect(null)} />
      <div className="field">
        <span className="field-title">Name</span>
        <NameField
          label="Device name"
          value={device.name}
          startHere={justAdded === device.id}
          onSave={(name) => onChange(renameDevice(diagram, device.id, name))}
          onEnter={() => onLeave(device.id)}
        />
      </div>
      {isGuest(device) && (
        <div className="field">
          <Help topic="host" htmlFor="runs-on" />
          <select
            id="runs-on"
            value={device.hostId ?? ""}
            onChange={(e) => (e.target.value ? onChange(setHost(diagram, device.id, e.target.value)) : onTakeOut(device.id))}
          >
            <option value="">{device.kind === "router" ? "Its own hardware" : "Not set"}</option>
            {hosts.map((host) => (
              <option key={host.id} value={host.id}>
                {host.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <Details diagram={diagram} device={device} onChange={onChange} />
      <button type="button" className="primary" onClick={() => onStartConnect(device.id)}>
        Connect to another device
      </button>
      <CheckList checks={here} />

      {device.kind === "ap" && (
        <section>
          <h3>Wi-Fi networks</h3>
          <ul className="ports">{wlans.map(row)}</ul>
          <button type="button" onClick={() => onChange(addPort(diagram, device.id, true))}>
            Add a Wi-Fi network
          </button>
        </section>
      )}

      {device.kind === "managed-switch" && <VlanTable diagram={diagram} device={device} onOpenNetworks={onOpenNetworks} />}

      <section>
        <h3>Ports</h3>
        <ul className="ports">{ports.map(row)}</ul>
        <div className="panel-actions">
          <button type="button" onClick={() => onChange(addPort(diagram, device.id))}>
            Add a port
          </button>
          <button type="button" onClick={() => onRemove(selection)}>
            Remove device
          </button>
        </div>
      </section>
    </aside>
  );
}

// The same settings as the port list, the other way around: which ports are
// in each VLAN.
function VlanTable({ diagram, device, onOpenNetworks }: { diagram: Diagram; device: Device; onOpenNetworks: () => void }) {
  const members = (vlan: number) =>
    device.ports.flatMap(({ name, config }) => {
      if (!config) return [];
      if (config.native === vlan || config.alsoUntagged?.includes(vlan)) return [`${name}U`];
      return config.tagged.includes(vlan) ? [`${name}T`] : [];
    });
  return (
    <section>
      <h3>VLANs</h3>
      <table className="vlan-table">
        <thead>
          <tr>
            <th scope="col">VLAN</th>
            <th scope="col">Ports</th>
          </tr>
        </thead>
        <tbody>
          {diagram.networks.map((network) => (
            <tr key={network.vlan}>
              <th scope="row">
                <span className="swatch" style={{ background: network.color }} />
                {network.vlan} {network.name}
              </th>
              <td>{members(network.vlan).join("  ") || <span className="dim">None set</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="dim">T is tagged, U is untagged.</p>
      <button type="button" onClick={onOpenNetworks}>
        Edit VLANs
      </button>
    </section>
  );
}
