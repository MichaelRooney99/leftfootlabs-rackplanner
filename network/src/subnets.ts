// Everything about address ranges: reading them, explaining them, and finding
// networks that overlap.

export interface Network {
  name: string;
  side: "wan" | "lan"; // wan: the network on the internet side of the router
  vlan?: number;
  cidr?: string; // e.g. "192.168.1.0/24"; blank until someone sets it
}

export interface Subnet {
  first: number; // network address
  last: number; // broadcast address
}

export interface SubnetClash {
  names: string[];
  vlans: number[];
  message: string;
}

// Reads "192.168.1.0/24". Any address in the range works, so 192.168.1.50/24
// is the same subnet. Null when it isn't a valid IPv4 range.
export function parseCidr(cidr: string): Subnet | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(cidr.trim());
  if (!match) return null;
  const [o1, o2, o3, o4, prefix] = match.slice(1).map(Number);
  if ([o1, o2, o3, o4].some((octet) => octet > 255) || prefix > 32) return null;
  const size = 2 ** (32 - prefix);
  const address = o1 * 2 ** 24 + o2 * 2 ** 16 + o3 * 2 ** 8 + o4;
  const first = Math.floor(address / size) * size;
  return { first, last: first + size - 1 };
}

export const formatIp = (address: number): string =>
  [24, 16, 8, 0].map((shift) => Math.floor(address / 2 ** shift) % 256).join(".");

// The network and broadcast addresses can't be given to a device.
export const usable = (prefix: number): number => 2 ** (32 - prefix) - 2;

export interface SubnetFacts {
  cidr: string; // tidied, so 192.168.1.50/24 becomes 192.168.1.0/24
  mask: string;
  firstUsable: string;
  lastUsable: string;
  broadcast: string;
  devices: number;
}

// For ranges from /0 to /30. Smaller ones don't follow the same rules.
export function subnetFacts(cidr: string): SubnetFacts | null {
  const subnet = parseCidr(cidr);
  const prefix = Number(cidr.trim().split("/")[1]);
  if (!subnet || prefix > 30) return null;
  return {
    cidr: `${formatIp(subnet.first)}/${prefix}`,
    mask: formatIp(2 ** 32 - 2 ** (32 - prefix)),
    firstUsable: formatIp(subnet.first + 1),
    lastUsable: formatIp(subnet.last - 1),
    broadcast: formatIp(subnet.last),
    devices: usable(prefix),
  };
}

export const overlaps = (a: Subnet, b: Subnet): boolean => a.first <= b.last && b.first <= a.last;

// A free /24 to start from. Follows the networks already there, and uses the
// VLAN number when it can: VLAN 20 beside 10.10.10.0/24 gets 10.10.20.0/24.
export function suggestCidr(vlan: number, taken: (string | undefined)[]): string {
  const used = taken.flatMap((cidr) => (cidr ? (parseCidr(cidr) ?? []) : []));
  const base = used.length > 0 ? formatIp(used[0].first).split(".").slice(0, 2).join(".") : "192.168";
  for (const n of [vlan, ...Array.from({ length: 255 }, (_, i) => i + 1)]) {
    const cidr = `${base}.${n}.0/24`;
    const subnet = parseCidr(cidr);
    if (subnet && !used.some((other) => overlaps(subnet, other))) return cidr;
  }
  return "192.168.1.0/24";
}

const sentence = (names: string[]) => (names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

// Networks that all overlap are one clash, not one for every pair.
export function checkSubnets(networks: Network[]): SubnetClash[] {
  const known = networks.flatMap((network) => {
    const subnet = network.cidr ? parseCidr(network.cidr) : null;
    return subnet ? [{ ...network, subnet }] : [];
  });
  const wan = known.filter((network) => network.side === "wan");
  const groups: (typeof known)[] = [];
  for (const network of known.filter((n) => n.side === "lan")) {
    const touching = groups.filter((group) => group.some((other) => overlaps(other.subnet, network.subnet)));
    for (const group of touching) groups.splice(groups.indexOf(group), 1);
    groups.push([...touching.flat(), network]);
  }
  const clash = (group: typeof known, message: string): SubnetClash => ({
    names: group.map((network) => network.name),
    vlans: group.flatMap((network) => network.vlan ?? []),
    message,
  });
  return [
    ...wan.flatMap((outside) => {
      const same = known.filter((network) => network.side === "lan" && overlaps(network.subnet, outside.subnet));
      return same.length === 0
        ? []
        : [clash([outside, ...same], "Both sides of the router use the same addresses. It thinks the other side is local, so it never forwards the traffic.")];
    }),
    ...groups
      .filter((group) => group.length > 1)
      .map((group) =>
        clash(group, `${sentence(group.map((n) => n.name))} share addresses, so the router can't tell which one a device is on. Give each network its own range.`)
      ),
  ];
}
