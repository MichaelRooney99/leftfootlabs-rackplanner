// Finds networks whose address ranges overlap.

export interface Network {
  name: string;
  side: "wan" | "lan"; // wan: the network on the internet side of the router
  cidr?: string; // e.g. "192.168.1.0/24"; blank until someone sets it
}

export interface Subnet {
  first: number; // network address
  last: number; // broadcast address
}

export interface SubnetClash {
  a: string;
  b: string;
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

export const overlaps = (a: Subnet, b: Subnet): boolean => a.first <= b.last && b.first <= a.last;

export function checkSubnets(networks: Network[]): SubnetClash[] {
  const known = networks.flatMap((network) => {
    const subnet = network.cidr ? parseCidr(network.cidr) : null;
    return subnet ? [{ ...network, subnet }] : [];
  });
  return known.flatMap((a, i) =>
    known.slice(i + 1).flatMap((b) => {
      if (!overlaps(a.subnet, b.subnet)) return [];
      const message =
        a.side !== b.side
          ? `Both sides of the router use the same addresses. It thinks the other side is local, so it never forwards the traffic.`
          : `${a.name} and ${b.name} share addresses, so the router can't tell which one a device is on.`;
      return [{ a: a.name, b: b.name, message }];
    })
  );
}
