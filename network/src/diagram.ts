// The network being drawn: devices, their ports, and the cables between them.
// Every function returns a new diagram and leaves the old one alone, which is
// what makes undo simple.

import type { PortConfig } from "./ports";

export type DeviceKind = "router" | "managed-switch" | "switch" | "ap" | "server" | "computer";

export interface Port {
  id: string;
  name: string;
  wan?: boolean; // a router's internet side; stays true if it's renamed
  config?: PortConfig; // missing until someone sets it
}

// `id` belongs to this one machine, not its model, so two of the same mini PC
// are never confused.
export interface Device {
  id: string;
  kind: DeviceKind;
  name: string;
  x: number; // top left corner
  y: number;
  ports: Port[];
}

export interface PortRef {
  deviceId: string;
  portId: string;
}

export interface Cable {
  id: string;
  ends: [PortRef, PortRef];
}

export interface Diagram {
  devices: Device[];
  cables: Cable[];
}

export const EMPTY: Diagram = { devices: [], cables: [] };

const numbered = (count: number) => Array.from({ length: count }, (_, i) => String(i + 1));

export const KINDS: Record<DeviceKind, { label: string; ports: string[] }> = {
  router: { label: "Router or firewall", ports: ["WAN", "LAN"] },
  "managed-switch": { label: "Managed switch", ports: numbered(8) },
  switch: { label: "Unmanaged switch", ports: numbered(5) },
  ap: { label: "Access point", ports: ["LAN"] },
  server: { label: "Server", ports: ["LAN"] },
  computer: { label: "Computer", ports: ["LAN"] },
};

const SHORT_NAME: Record<DeviceKind, string> = {
  router: "Router",
  "managed-switch": "Switch",
  switch: "Switch",
  ap: "Access point",
  server: "Server",
  computer: "Computer",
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

export const cableOn = (d: Diagram, ref: PortRef): Cable | undefined =>
  d.cables.find((cable) => cable.ends.some((end) => isEnd(end, ref)));

export const farEnd = (cable: Cable, ref: PortRef): PortRef => (isEnd(cable.ends[0], ref) ? cable.ends[1] : cable.ends[0]);

export const freePorts = (d: Diagram, deviceId: string): Port[] =>
  findDevice(d, deviceId)?.ports.filter((port) => !cableOn(d, { deviceId, portId: port.id })) ?? [];

// The ports to offer first when plugging `to` into `from`. A router's WAN
// port is for whatever is upstream, so it's only suggested on the second of
// two routers. Undefined when every port is in use.
export function suggestPorts(d: Diagram, from: string, to: string): [Port | undefined, Port | undefined] {
  const bothRouters = [from, to].every((id) => findDevice(d, id)?.kind === "router");
  const prefer = (id: string, wan: boolean) => {
    const free = freePorts(d, id);
    return free.find((port) => (port.wan ?? false) === wan) ?? free[0];
  };
  return [prefer(from, false), prefer(to, bothRouters)];
}

export function addDevice(d: Diagram, kind: DeviceKind, at: { x: number; y: number }, id = newId()): Diagram {
  const name = freeName(SHORT_NAME[kind], d.devices.map((device) => device.name));
  const ports = KINDS[kind].ports.map((portName, i) => ({
    id: `p${i + 1}`,
    name: portName,
    ...(kind === "router" && portName === "WAN" ? { wan: true } : {}),
  }));
  return { ...d, devices: [...d.devices, { id, kind, name, x: at.x, y: at.y, ports }] };
}

const editDevice = (d: Diagram, id: string, edit: (device: Device) => Device): Diagram => ({
  ...d,
  devices: d.devices.map((device) => (device.id === id ? edit(device) : device)),
});

export const moveDevice = (d: Diagram, id: string, to: { x: number; y: number }): Diagram =>
  editDevice(d, id, (device) => ({ ...device, x: to.x, y: to.y }));

// A blank name keeps the old one.
export const renameDevice = (d: Diagram, id: string, name: string): Diagram =>
  editDevice(d, id, (device) => ({ ...device, name: name.trim() || device.name }));

export const renamePort = (d: Diagram, ref: PortRef, name: string): Diagram =>
  editDevice(d, ref.deviceId, (device) => ({
    ...device,
    ports: device.ports.map((port) => (port.id === ref.portId ? { ...port, name: name.trim() || port.name } : port)),
  }));

export function addPort(d: Diagram, deviceId: string): Diagram {
  return editDevice(d, deviceId, (device) => {
    const highest = Math.max(0, ...device.ports.map((port) => Number(port.id.slice(1))));
    const names = device.ports.map((port) => port.name);
    let n = device.ports.length + 1;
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
  devices: d.devices.filter((device) => device.id !== id),
  cables: d.cables.filter((cable) => cable.ends.every((end) => end.deviceId !== id)),
});

// Nothing changes if a port doesn't exist, is already in use, or both ends
// are on the same device.
export function connect(d: Diagram, a: PortRef, b: PortRef, id = newId()): Diagram {
  if (a.deviceId === b.deviceId) return d;
  if (!findPort(d, a) || !findPort(d, b) || cableOn(d, a) || cableOn(d, b)) return d;
  return { ...d, cables: [...d.cables, { id, ends: [a, b] }] };
}

export const removeCable = (d: Diagram, id: string): Diagram => ({
  ...d,
  cables: d.cables.filter((cable) => cable.id !== id),
});
