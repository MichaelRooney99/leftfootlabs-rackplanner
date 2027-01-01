// What a port is set to, and whether two ports joined by a cable agree.

// A port with nothing set is `undefined`, never an error: it acts the way
// it did out of the box.
export interface PortConfig {
  native: number; // the VLAN for traffic with no tag. Some switches call it the PVID
  tagged: number[]; // VLANs that keep their tag on the cable
  alsoUntagged?: number[]; // other VLANs the port is an untagged member of, usually VLAN 1 left over from the default
}

// mismatch: traffic lands in the wrong VLAN. stops: a VLAN goes no further.
// leftover: a port is in a VLAN it probably shouldn't be. overlap: two
// networks share addresses. note: works, but worth knowing.
export type Level = "mismatch" | "stops" | "leftover" | "overlap" | "note";

export interface Finding {
  level: Level;
  vlans: number[];
  message: string;
}

// The VLANs that travel with a tag, in order. The native VLAN is left out
// even if it was listed, because it travels without one.
export const taggedVlans = (port: PortConfig): number[] =>
  [...new Set(port.tagged)].filter((v) => v !== port.native).sort((a, b) => a - b);

// Every VLAN on a port, the way a switch's own page shows it: "1*, 20, 30",
// with the star on the untagged one.
export const vlanSummary = (port: PortConfig): string =>
  [...new Set([port.native, ...port.tagged, ...(port.alsoUntagged ?? [])])]
    .sort((a, b) => a - b)
    .map((v) => (v === port.native ? `${v}*` : String(v)))
    .join(", ");

const list = (vlans: number[]) => `VLAN${vlans.length > 1 ? "s" : ""} ${vlans.join(", ")}`;

// Every way two ports can disagree comes down to two questions:
// do they agree about untagged traffic, and do they tag the same VLANs?
export function checkLink(a: PortConfig | undefined, b: PortConfig | undefined): Finding[] {
  if (!a || !b) return [];
  const findings: Finding[] = [];

  if (a.native !== b.native) {
    findings.push({
      level: "mismatch",
      vlans: [a.native, b.native],
      message: `Untagged traffic leaves one end in VLAN ${a.native} and arrives in VLAN ${b.native}, and the same in reverse. The two VLANs are joined together.`,
    });
  }

  // Tagged on one end and not carried at all on the other. If the other end
  // carries it untagged, the mismatch above already covers it.
  const missing = (from: PortConfig, to: PortConfig) =>
    taggedVlans(from).filter((v) => !taggedVlans(to).includes(v) && to.native !== v);
  const stopped = [...missing(a, b), ...missing(b, a)].sort((x, y) => x - y);
  if (stopped.length > 0) {
    // A port that tags nothing is an access port: meant for one VLAN.
    const access = [a, b].find((port) => taggedVlans(port).length === 0);
    findings.push({
      level: access ? "note" : "stops",
      vlans: stopped,
      message: access
        ? `${list(stopped)} can't cross this cable. The other end only carries VLAN ${access.native}. That's fine if it's all that device needs.`
        : `${list(stopped)} can't cross this cable. Only one end tags ${stopped.length > 1 ? "them" : "it"}, so the other end drops that traffic.`,
    });
  }
  return findings;
}

// A port can be wrong all by itself.
export function checkPort(port: PortConfig | undefined): Finding[] {
  const extra = (port?.alsoUntagged ?? []).filter((v) => v !== port?.native);
  if (!port || extra.length === 0) return [];
  const which = extra.length > 1 ? "them" : "it";
  return [
    {
      level: "leftover",
      vlans: extra,
      message: `Meant for VLAN ${port.native}, but still in ${list(extra)} too. Broadcasts from ${which} come out here, and anything plugged in could tag its own traffic to get into ${which}. Take ${list(extra)} off here unless you meant it.`,
    },
  ];
}
