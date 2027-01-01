import { CheckList } from "./CheckList";
import type { Check } from "./checks";
import { addNetwork, editNetwork, removeNetwork, type Diagram, type Network } from "./diagram";
import { Help } from "./Help";
import { NameField } from "./NameField";
import { PanelHeader } from "./PanelHeader";
import { parseCidr } from "./subnets";

interface Props {
  diagram: Diagram;
  checks: Check[];
  onChange: (next: Diagram) => void;
  onClose: () => void;
}

// Every VLAN in the drawing, and the addresses on each.
export function NetworksPanel({ diagram, checks, onChange, onClose }: Props) {
  return (
    <aside className="panel" aria-label="VLANs">
      <PanelHeader title="VLANs" onClose={onClose} />
      <CheckList checks={checks.filter((check) => check.on.type === "networks")} />
      <ul className="networks">
        {diagram.networks.map((network, i) => (
          <NetworkRow key={i} diagram={diagram} network={network} onChange={onChange} />
        ))}
      </ul>
      <button type="button" className="primary" onClick={() => onChange(addNetwork(diagram))}>
        Add a VLAN
      </button>
      <div className="field">
        <Help topic="wan" />
        <SubnetField label="Subnet on the WAN side" value={diagram.wanCidr} onSave={(wanCidr) => onChange({ ...diagram, wanCidr })} />
      </div>
    </aside>
  );
}

function NetworkRow({ diagram, network, onChange }: { diagram: Diagram; network: Network; onChange: (next: Diagram) => void }) {
  const edit = (change: Partial<Network>) => onChange(editNetwork(diagram, network.vlan, change));
  return (
    <li className="network">
      <div className="network-top">
        <input type="color" aria-label={`Color for VLAN ${network.vlan}`} value={network.color} onChange={(e) => edit({ color: e.target.value })} />
        <NameField label={`VLAN ${network.vlan}, name`} value={network.name} onSave={(name) => edit({ name })} />
      </div>
      <div className="network-fields">
        <div className="field">
          <Help topic="vlan" />
          {network.vlan === 1 ? (
            <span className="fixed">1</span>
          ) : (
            <NameField label={`VLAN ${network.vlan}, number`} value={String(network.vlan)} numeric onSave={(vlan) => edit({ vlan: Number(vlan) })} />
          )}
        </div>
        <div className="field">
          <Help topic="subnet" />
          <SubnetField label={`VLAN ${network.vlan}, subnet`} value={network.cidr} onSave={(cidr) => edit({ cidr })} />
        </div>
      </div>
      <div className="network-fields bottom">
        <div className="field">
          <Help topic="gateway" />
          <NameField label={`VLAN ${network.vlan}, gateway`} value={network.gateway ?? ""} canBeBlank onSave={(gateway) => edit({ gateway: gateway || undefined })} />
        </div>
        {network.vlan !== 1 && (
          <button type="button" aria-label={`Remove VLAN ${network.vlan}`} onClick={() => onChange(removeNetwork(diagram, network.vlan))}>
            Remove
          </button>
        )}
      </div>
    </li>
  );
}

function SubnetField({ label, value, onSave }: { label: string; value?: string; onSave: (cidr?: string) => void }) {
  return (
    <>
      <NameField label={label} value={value ?? ""} placeholder="192.168.1.0/24" canBeBlank onSave={(cidr) => onSave(cidr || undefined)} />
      {value && !parseCidr(value) && <span className="not-read">Write it like 192.168.1.0/24</span>}
    </>
  );
}
