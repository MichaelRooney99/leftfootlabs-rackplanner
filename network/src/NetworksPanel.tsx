import type { Check } from "./checks";
import { addNetwork, editNetwork, removeNetwork, type Diagram, type Network } from "./diagram";
import { Help } from "./Help";
import { NameField } from "./NameField";
import { PanelHeader } from "./PanelHeader";
import type { CalculatorFor } from "./SubnetCalculator";
import { parseCidr } from "./subnets";

interface Props {
  diagram: Diagram;
  checks: Check[];
  onChange: (next: Diagram) => void;
  onClose: () => void;
  onCalculate: (subject: CalculatorFor) => void;
}

// Every VLAN in the drawing, and the addresses on each.
export function NetworksPanel({ diagram, checks, onChange, onClose, onCalculate }: Props) {
  const clashes = checks.filter((check) => check.on.type === "networks");
  const wanClashes = clashes.some((check) => check.title.startsWith("The WAN side"));
  return (
    <aside className="panel" aria-label="VLANs">
      <PanelHeader title="VLANs" onClose={onClose} />
      <ul className="networks">
        {diagram.networks.map((network, i) => (
          <NetworkRow
            key={i}
            diagram={diagram}
            network={network}
            clash={clashes.find((check) => check.vlans.includes(network.vlan))}
            onChange={onChange}
            onCalculate={onCalculate}
          />
        ))}
      </ul>
      <button type="button" className="primary" onClick={() => onChange(addNetwork(diagram))}>
        Add a VLAN
      </button>
      <div className="field">
        <Help topic="wan" />
        <SubnetField
          label="Subnet on the WAN side"
          value={diagram.wanCidr}
          clashes={wanClashes}
          onSave={(wanCidr) => onChange({ ...diagram, wanCidr })}
          onCalculate={() => onCalculate("wan")}
        />
      </div>
    </aside>
  );
}

interface RowProps {
  diagram: Diagram;
  network: Network;
  clash?: Check;
  onChange: (next: Diagram) => void;
  onCalculate: (subject: CalculatorFor) => void;
}

function NetworkRow({ diagram, network, clash, onChange, onCalculate }: RowProps) {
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
          <SubnetField
            label={`VLAN ${network.vlan}, subnet`}
            value={network.cidr}
            clashes={clash !== undefined}
            onSave={(cidr) => edit({ cidr })}
            onCalculate={() => onCalculate(network.vlan)}
          />
        </div>
      </div>
      {clash && <p className="clash">Overlaps {clash.title.split(", ").filter((name) => name !== network.name).join(", ")}</p>}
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

interface SubnetProps {
  label: string;
  value?: string;
  clashes: boolean;
  onSave: (cidr?: string) => void;
  onCalculate: () => void;
}

function SubnetField({ label, value, clashes, onSave, onCalculate }: SubnetProps) {
  const unreadable = Boolean(value) && !parseCidr(value!);
  return (
    <>
      <span className="with-unit">
        <NameField label={label} value={value ?? ""} placeholder="192.168.1.0/24" canBeBlank invalid={clashes || unreadable} onSave={(cidr) => onSave(cidr || undefined)} />
        <button type="button" className="calculate" aria-label={`Subnet calculator for ${label}`} title="Subnet calculator" onClick={onCalculate}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3.5 1.5h11v15h-11zM6 4.5h6v2.5H6zM6.2 10h.01M9 10h.01M11.8 10h.01M6.2 13h.01M9 13h.01M11.8 13h.01" />
          </svg>
        </button>
      </span>
      {unreadable && <span className="not-read">Write it like 192.168.1.0/24</span>}
    </>
  );
}
