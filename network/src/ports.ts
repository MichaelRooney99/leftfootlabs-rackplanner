// What a port is set to, and whether two ports joined by a cable agree.

// A port with nothing set is `undefined`, never an error: it acts the way
// it did out of the box.
export type PortConfig =
  | { mode: "access"; vlan: number }
  | { mode: "trunk"; native: number; tagged: number[] };

export interface Finding {
  level: "mismatch" | "stops" | "note"; // mismatch: traffic lands in the wrong VLAN. stops: a VLAN goes no further. note: works, but worth knowing
  vlans: number[];
  message: string;
}

// The VLAN for traffic that arrives with no tag. An access port only has this one.
export const untaggedVlan = (port: PortConfig): number => (port.mode === "access" ? port.vlan : port.native);

// The VLANs that travel with a tag, in order. The native VLAN is left out
// even if it was listed, because it travels without one.
export const taggedVlans = (port: PortConfig): number[] =>
  port.mode === "access" ? [] : [...new Set(port.tagged)].filter((v) => v !== port.native).sort((a, b) => a - b);

const list = (vlans: number[]) => `VLAN${vlans.length > 1 ? "s" : ""} ${vlans.join(", ")}`;

// Every way two ports can disagree comes down to two questions:
// do they agree about untagged traffic, and do they tag the same VLANs?
export function checkLink(a: PortConfig | undefined, b: PortConfig | undefined): Finding[] {
  if (!a || !b) return [];
  const findings: Finding[] = [];

  const [ua, ub] = [untaggedVlan(a), untaggedVlan(b)];
  if (ua !== ub) {
    findings.push({
      level: "mismatch",
      vlans: [ua, ub],
      message: `Untagged traffic leaves one end in VLAN ${ua} and arrives in VLAN ${ub}, and the same in reverse. The two VLANs are joined together.`,
    });
  }

  // Tagged on one end and not carried at all on the other. If the other end
  // carries it untagged, the mismatch above already covers it.
  const missing = (from: PortConfig, to: PortConfig) =>
    taggedVlans(from).filter((v) => !taggedVlans(to).includes(v) && untaggedVlan(to) !== v);
  const stopped = [...missing(a, b), ...missing(b, a)].sort((x, y) => x - y);
  if (stopped.length > 0) {
    const toAccess = a.mode === "access" || b.mode === "access";
    findings.push({
      level: toAccess ? "note" : "stops",
      vlans: stopped,
      message: toAccess
        ? `${list(stopped)} can't cross this cable. The other end is an access port, which only carries VLAN ${untaggedVlan(a.mode === "access" ? a : b)}.`
        : `${list(stopped)} can't cross this cable. Only one end tags ${stopped.length > 1 ? "them" : "it"}, so the other end drops that traffic.`,
    });
  }
  return findings;
}
