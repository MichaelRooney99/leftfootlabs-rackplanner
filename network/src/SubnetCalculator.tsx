import { useState } from "react";
import type { Diagram } from "./diagram";
import { Help } from "./Help";
import { overlaps, parseCidr, subnetFacts, suggestCidr, usable } from "./subnets";

export type CalculatorFor = number | "wan"; // a VLAN, or the WAN side

interface Props {
  diagram: Diagram;
  subject: CalculatorFor;
  onUse: (cidr: string, gateway: string) => void;
}

const SIZES = Array.from({ length: 23 }, (_, i) => 30 - i); // /30 to /8

// Starts from what the network has now, or a free range when it has nothing.
export function SubnetCalculator({ diagram, subject, onUse }: Props) {
  const own = subject === "wan" ? diagram.wanCidr : diagram.networks.find((network) => network.vlan === subject)?.cidr;
  const others = [
    ...diagram.networks.filter((network) => network.vlan !== subject).map(({ name, cidr }) => ({ name, cidr })),
    ...(subject === "wan" ? [] : [{ name: "the WAN side", cidr: diagram.wanCidr }]),
  ];
  const start = own && subnetFacts(own) ? own : suggestCidr(subject === "wan" ? 1 : subject, others.map((other) => other.cidr));
  const [address, setAddress] = useState(start.split("/")[0]);
  const [size, setSize] = useState(Number(start.split("/")[1]));

  const facts = subnetFacts(`${address.trim()}/${size}`);
  const range = facts && parseCidr(facts.cidr);
  const clash = range && others.find((other) => other.cidr && parseCidr(other.cidr) && overlaps(parseCidr(other.cidr)!, range));

  return (
    <form
      className="calculator"
      onSubmit={(e) => {
        e.preventDefault();
        if (facts) onUse(facts.cidr, facts.firstUsable);
      }}
    >
      <div className="calculator-inputs">
        <div className="field">
          <label htmlFor="calc-address">Any address in it</label>
          <input id="calc-address" value={address} inputMode="decimal" autoComplete="off" onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div className="field">
          <Help topic="calculator" htmlFor="calc-size" />
          <select id="calc-size" value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {SIZES.map((prefix) => (
              <option key={prefix} value={prefix}>
                /{prefix} fits {usable(prefix).toLocaleString("en-US")}
              </option>
            ))}
          </select>
        </div>
      </div>
      {facts ? (
        <dl aria-live="polite">
          <dt>Subnet</dt>
          <dd>{facts.cidr}</dd>
          <dt>Mask</dt>
          <dd>{facts.mask}</dd>
          <dt>First device</dt>
          <dd>{facts.firstUsable}</dd>
          <dt>Last device</dt>
          <dd>{facts.lastUsable}</dd>
          <dt>Broadcast</dt>
          <dd>{facts.broadcast}</dd>
        </dl>
      ) : (
        <p className="not-read">Write the address like 192.168.1.0</p>
      )}
      {clash && <p className="not-read">This overlaps {clash.name}, {clash.cidr}.</p>}
      <button type="submit" className="primary" disabled={!facts}>
        Use this subnet
      </button>
    </form>
  );
}
