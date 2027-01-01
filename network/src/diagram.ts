// The network being drawn: devices, their ports, and the cables between them.
// Every function returns a new diagram and leaves the old one alone, which is
// what makes undo simple.

import type { PortConfig } from "./ports";

export type DeviceKind = "router" | "managed-switch" | "switch" | "ap" | "server" | "computer" | "guest";

export interface Port {
  id: string;
  name: string; // short, like the number printed on it. This is what the map shows
  description?: string;
  speed?: string;
  wan?: boolean; // a router's internet side; stays true if it's renamed
  radio?: boolean; // a computer's Wi-Fi
  wlan?: boolean; // a Wi-Fi network on an access point. Any number of devices can join
  open?: boolean; // a WLAN with WPA turned off
  config?: PortConfig; // missing until someone sets it
}

export const GUEST_TYPES = ["VM", "LXC", "Container"] as const;
export type GuestType = (typeof GUEST_TYPES)[number];

// What's in the box. Numbers where a later planner will want to add them up.
export interface Specs {
  model?: string;
  cores?: number;
  memoryGb?: number;
  storageGb?: number;
}

// `id` belongs to this one machine, not its model, so two of the same mini PC
// are never confused.
export interface Device {
  id: string;
  kind: DeviceKind;
  name: string;
  guestType?: GuestType; // for a guest. Missing means VM
  hostId?: string; // the device this one runs inside
  ip?: string;
  specs?: Specs;
  x: number; // top left corner. Inside a host, the host decides instead
  y: number;
  width: number;
  height: number;
  ports: Port[];
}

export interface PortRef {
  deviceId: string;
  portId: string;
}

export interface Cable {
  id: string;
  ends: [PortRef, PortRef];
  wireless?: boolean; // marked by hand. Joining a WLAN is wireless without this
}

// A VLAN and the addresses used on it.
export interface Network {
  vlan: number;
  name: string;
  color: string;
  cidr?: string;
  gateway?: string;
}

export interface Diagram {
  devices: Device[];
  cables: Cable[];
  networks: Network[]; // in VLAN order, always with VLAN 1
  wanCidr?: string; // the addresses between your router and the one upstream
}

const COLORS = ["#8fd14f", "#5b9ff5", "#ea84bf", "#6fe3bd", "#b08cf5", "#e9e6df", "#f5d85b", "#4fc3d9"];

export const EMPTY: Diagram = { devices: [], cables: [], networks: [{ vlan: 1, name: "Default", color: COLORS[0] }] };

const numbered = (count: number) => Array.from({ length: count }, (_, i) => String(i + 1));

export const KINDS: Record<DeviceKind, { label: string; ports: string[] }> = {
  router: { label: "Router", ports: ["WAN", "LAN"] },
  "managed-switch": { label: "Managed switch", ports: numbered(5) },
  switch: { label: "Unmanaged switch", ports: numbered(5) },
  ap: { label: "Access point", ports: ["LAN"] },
  server: { label: "Server", ports: ["LAN"] },
  computer: { label: "Computer", ports: ["LAN"] },
  guest: { label: "VM or container", ports: ["LAN"] },
};

export const kindLabel = (device: Device): string => (device.kind === "guest" ? (device.guestType ?? "VM") : KINDS[device.kind].label);

// Hardware that runs things, and things that can run on it. A router can be a
// virtual machine too.
export const isHost = (device: Device): boolean => device.kind === "server" || device.kind === "computer";
export const isGuest = (device: Device): boolean => device.kind === "guest" || device.kind === "router";

// Gear whose ports can be set to a VLAN. An access point has WLANs for that.
export const hasVlans = (device: Device, port: Port): boolean =>
  !port.wan && !port.radio && !port.wlan && ["router", "managed-switch", "server", "guest"].includes(device.kind);

const SHORT_NAME: Record<DeviceKind, string> = {
  router: "Router",
  "managed-switch": "Switch",
  switch: "Switch",
  ap: "Access point",
  server: "Server",
  computer: "Computer",
  guest: "VM",
};

// Unique enough for one drawing. crypto.randomUUID isn't there when the page
// is opened over plain http, such as from a phone during development.
export const newId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// "Switch", then "Switch 2", and so on.
function freeName(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

export const findDevice = (d: Diagram, id: string): Device | undefined => d.devices.find((device) => device.id === id);

export const findPort = (d: Diagram, ref: PortRef): Port | undefined =>
  findDevice(d, ref.deviceId)?.ports.find((port) => port.id === ref.portId);

const isEnd = (end: PortRef, ref: PortRef) => end.deviceId === ref.deviceId && end.portId === ref.portId;

export const cablesOn = (d: Diagram, ref: PortRef): Cable[] => d.cables.filter((cable) => cable.ends.some((end) => isEnd(end, ref)));

// What's plugged into a port. Nothing for a WLAN, because it's never full.
export const cableOn = (d: Diagram, ref: PortRef): Cable | undefined => (findPort(d, ref)?.wlan ? undefined : cablesOn(d, ref)[0]);

export const isWireless = (d: Diagram, cable: Cable): boolean =>
  Boolean(cable.wireless) || cable.ends.some((end) => findPort(d, end)?.wlan);

export const farEnd = (cable: Cable, ref: PortRef): PortRef => (isEnd(cable.ends[0], ref) ? cable.ends[1] : cable.ends[0]);

export const freePorts = (d: Diagram, deviceId: string): Port[] =>
  findDevice(d, deviceId)?.ports.filter((port) => !cableOn(d, { deviceId, portId: port.id })) ?? [];

// The ports to offer first when plugging `to` into `from`. Undefined when
// every port is in use.
// - A router's WAN port is for whatever is upstream, so it's only suggested on
//   the second of two routers.
// - A computer joins an access point over Wi-Fi. Everything else uses a cable.
export function suggestPorts(d: Diagram, from: string, to: string): [Port | undefined, Port | undefined] {
  const kinds = [from, to].map((id) => findDevice(d, id)?.kind);
  const bothRouters = kinds.every((kind) => kind === "router");
  const wifi = kinds.includes("ap") && kinds.includes("computer") && [from, to].every((id) => freePorts(d, id).some((p) => p.radio || p.wlan));
  const prefer = (id: string, wan: boolean) => {
    const free = freePorts(d, id);
    const fits = free.filter((port) => Boolean(port.radio || port.wlan) === wifi);
    return fits.find((port) => (port.wan ?? false) === wan) ?? fits[0] ?? free[0];
  };
  return [prefer(from, false), prefer(to, bothRouters)];
}

export const DEVICE_SIZE = { width: 180, height: 80 };

export function addDevice(d: Diagram, kind: DeviceKind, at: { x: number; y: number }, id = newId()): Diagram {
  const name = freeName(SHORT_NAME[kind], d.devices.map((device) => device.name));
  const ports: Port[] = KINDS[kind].ports.map((portName, i) => ({
    id: `p${i + 1}`,
    name: portName,
    ...(kind === "router" && portName === "WAN" ? { wan: true } : {}),
  }));
  if (kind === "computer") ports.push({ id: "p2", name: "Wi-Fi", radio: true });
  if (kind === "ap") ports.push({ id: "p2", name: "Wi-Fi", wlan: true });
  return { ...d, devices: [...d.devices, { id, kind, name, x: at.x, y: at.y, ...DEVICE_SIZE, ports }] };
}

const editDevice = (d: Diagram, id: string, edit: (device: Device) => Device): Diagram => ({
  ...d,
  devices: d.devices.map((device) => (device.id === id ? edit(device) : device)),
});

// Anything that isn't tied to a rule: its address, its type, what's in it.
export const describeDevice = (d: Diagram, id: string, change: Pick<Partial<Device>, "ip" | "guestType" | "specs">): Diagram =>
  editDevice(d, id, (device) => ({ ...device, ...change }));

export const moveDevice = (d: Diagram, id: string, to: { x: number; y: number }): Diagram =>
  editDevice(d, id, (device) => ({ ...device, x: to.x, y: to.y }));

export const placeDevice = (d: Diagram, id: string, box: { x: number; y: number; width: number; height: number }): Diagram =>
  editDevice(d, id, (device) => ({ ...device, ...box }));

// A blank name keeps the old one.
export const renameDevice = (d: Diagram, id: string, name: string): Diagram =>
  editDevice(d, id, (device) => ({ ...device, name: name.trim() || device.name }));

// Nothing changes unless one of them can run on the other.
export function setHost(d: Diagram, id: string, hostId: string): Diagram {
  const [device, host] = [findDevice(d, id), findDevice(d, hostId)];
  if (!device || !host || !isGuest(device) || !isHost(host) || device.hostId === hostId) return d;
  return editDevice(d, id, (guest) => ({ ...guest, hostId }));
}

export const editPort = (d: Diagram, ref: PortRef, change: Partial<Port>): Diagram =>
  editDevice(d, ref.deviceId, (device) => ({
    ...device,
    ports: device.ports.map((port) => (port.id === ref.portId ? { ...port, ...change } : port)),
  }));

// A blank name keeps the old one.
export const renamePort = (d: Diagram, ref: PortRef, name: string): Diagram => (name.trim() ? editPort(d, ref, { name: name.trim() }) : d);

// Gives every port below this one the same VLANs.
export const copyConfigDown = (d: Diagram, ref: PortRef): Diagram =>
  editDevice(d, ref.deviceId, (device) => {
    const from = device.ports.findIndex((port) => port.id === ref.portId);
    return {
      ...device,
      ports: device.ports.map((port, i) => (i > from && hasVlans(device, port) ? { ...port, config: device.ports[from].config } : port)),
    };
  });

export function addPort(d: Diagram, deviceId: string, wlan = false): Diagram {
  return editDevice(d, deviceId, (device) => {
    const highest = Math.max(0, ...device.ports.map((port) => Number(port.id.slice(1))));
    const names = device.ports.map((port) => port.name);
    if (wlan) return { ...device, ports: [...device.ports, { id: `p${highest + 1}`, name: freeName("Wi-Fi", names), wlan }] };
    let n = device.ports.filter((port) => !port.wlan && !port.radio).length + 1;
    while (names.includes(String(n))) n++;
    return { ...device, ports: [...device.ports, { id: `p${highest + 1}`, name: String(n) }] };
  });
}

// Takes its cable with it.
export function removePort(d: Diagram, ref: PortRef): Diagram {
  const without = editDevice(d, ref.deviceId, (device) => ({
    ...device,
    ports: device.ports.filter((port) => port.id !== ref.portId),
  }));
  return { ...without, cables: d.cables.filter((cable) => !cable.ends.some((end) => isEnd(end, ref))) };
}

// Takes its cables with it.
export const removeDevice = (d: Diagram, id: string): Diagram => ({
  ...d,
  devices: d.devices.filter((device) => device.id !== id),
  cables: d.cables.filter((cable) => cable.ends.every((end) => end.deviceId !== id)),
});

// Whether either one lives inside the other.
export const runsOn = (d: Diagram, a: string, b: string): boolean => findDevice(d, a)?.hostId === b || findDevice(d, b)?.hostId === a;

// Nothing changes if a port doesn't exist, is already in use, or both ends
// are on the same device. A guest doesn't need a cable to its own host.
export function connect(d: Diagram, a: PortRef, b: PortRef, id = newId()): Diagram {
  if (a.deviceId === b.deviceId || runsOn(d, a.deviceId, b.deviceId)) return d;
  if (!findPort(d, a) || !findPort(d, b) || cableOn(d, a) || cableOn(d, b)) return d;
  return { ...d, cables: [...d.cables, { id, ends: [a, b] }] };
}

export const removeCable = (d: Diagram, id: string): Diagram => ({
  ...d,
  cables: d.cables.filter((cable) => cable.id !== id),
});

export const markWireless = (d: Diagram, id: string, wireless: boolean): Diagram => ({
  ...d,
  cables: d.cables.map((cable) => (cable.id === id ? { ...cable, wireless: wireless || undefined } : cable)),
});

export const findNetwork = (d: Diagram, vlan: number): Network | undefined => d.networks.find((network) => network.vlan === vlan);

export const isVlanId = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= 4094;

const inOrder = (networks: Network[]) => [...networks].sort((a, b) => a.vlan - b.vlan);

// The next unused ten: 10, 20, 30.
export function addNetwork(d: Diagram): Diagram {
  let vlan = 10;
  while (findNetwork(d, vlan)) vlan += 10;
  const color = COLORS.find((c) => d.networks.every((network) => network.color !== c)) ?? COLORS[d.networks.length % COLORS.length];
  return { ...d, networks: inOrder([...d.networks, { vlan, name: `VLAN ${vlan}`, color }]) };
}

// Changes the VLANs on every port in the drawing.
const editConfigs = (d: Diagram, edit: (config: PortConfig) => PortConfig | undefined): Device[] =>
  d.devices.map((device) => ({ ...device, ports: device.ports.map((port) => (port.config ? { ...port, config: edit(port.config) } : port)) }));

// A new number follows through to every port that used the old one. Nothing
// changes if the number isn't allowed or is taken.
export function editNetwork(d: Diagram, vlan: number, change: Partial<Network>): Diagram {
  const next = change.vlan ?? vlan;
  if (next !== vlan && (!isVlanId(next) || findNetwork(d, next))) return d;
  const swap = (v: number) => (v === vlan ? next : v);
  return {
    ...d,
    networks: inOrder(d.networks.map((network) => (network.vlan === vlan ? { ...network, ...change } : network))),
    devices:
      next === vlan
        ? d.devices
        : editConfigs(d, (c) => ({ native: swap(c.native), tagged: c.tagged.map(swap), alsoUntagged: c.alsoUntagged?.map(swap) })),
  };
}

// Ports lose it too. One that only existed for this VLAN goes back to not set.
export function removeNetwork(d: Diagram, vlan: number): Diagram {
  const keep = (v: number) => v !== vlan;
  return {
    ...d,
    networks: d.networks.filter((network) => network.vlan !== vlan),
    devices: editConfigs(d, (c) =>
      c.native === vlan ? undefined : { native: c.native, tagged: c.tagged.filter(keep), alsoUntagged: c.alsoUntagged?.filter(keep) }
    ),
  };
}
