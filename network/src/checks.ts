// Everything worth pointing out in a drawing.

import { cableOn, cablesOn, farEnd, findDevice, findPort, type Device, type Diagram, type Port, type PortRef } from "./diagram";
import { checkLink, checkPort, taggedVlans, type Finding, type PortConfig } from "./ports";
import { checkSubnets } from "./subnets";

export interface Check extends Finding {
  title: string; // where it is
  on: { type: "device" | "cable"; id: string } | { type: "networks" };
}

export const portName = (d: Diagram, ref: PortRef): string => {
  const port = findPort(d, ref);
  return `${findDevice(d, ref.deviceId)?.name}, ${port?.wlan || port?.radio ? "" : "port "}${port?.name}`;
};

// The ports with VLANs set that a cable leads to. An unmanaged switch passes
// everything along without looking, so this looks through them.
export function portsBeyond(d: Diagram, ref: PortRef, seen = new Set<string>()): { ref: PortRef; config: PortConfig }[] {
  return cablesOn(d, ref).flatMap((cable) => {
    if (seen.has(cable.id)) return [];
    seen.add(cable.id);
    const far = farEnd(cable, ref);
    const config = findPort(d, far)?.config;
    if (config) return [{ ref: far, config }];
    const device = findDevice(d, far.deviceId);
    if (device?.kind !== "switch") return [];
    return device.ports
      .filter((port) => port.id !== far.portId)
      .flatMap((port) => portsBeyond(d, { deviceId: device.id, portId: port.id }, seen));
  });
}

// What a cable's end should look like. An unmanaged switch has nothing to
// set, so it carries whatever reaches it from its other ports.
export function configAt(d: Diagram, ref: PortRef): PortConfig | undefined {
  const own = findPort(d, ref)?.config;
  const device = findDevice(d, ref.deviceId);
  if (own || device?.kind !== "switch") return own;
  const here = cableOn(d, ref);
  const seen = new Set(here ? [here.id] : []);
  for (const port of device.ports) {
    const [found] = port.id === ref.portId ? [] : portsBeyond(d, { deviceId: device.id, portId: port.id }, seen);
    if (found) return found.config;
  }
  return undefined;
}

function checkOpen(device: Device, wlan: Port): Check[] {
  if (!wlan.open) return [];
  return [
    {
      level: "note",
      vlans: [],
      title: `${device.name}, ${wlan.name}`,
      on: { type: "device", id: device.id },
      message: `WPA is off, so anyone in range can join ${wlan.name}, and what they send over the air isn't encrypted.`,
    },
  ];
}

// A WLAN on a VLAN only works if the cable behind the access point carries it.
function checkWlan(d: Diagram, deviceId: string, wlan: Port): Check[] {
  const vlan = wlan.config?.native;
  const wired = findDevice(d, deviceId)?.ports.filter((port) => !port.wlan) ?? [];
  const uplinks = wired.flatMap((port) => portsBeyond(d, { deviceId, portId: port.id }));
  if (vlan === undefined || uplinks.length === 0) return [];
  if (uplinks.some(({ config }) => config.native === vlan || taggedVlans(config).includes(vlan))) return [];
  return [
    {
      level: "stops",
      vlans: [vlan],
      title: `${findDevice(d, deviceId)?.name}, ${wlan.name}`,
      on: { type: "device", id: deviceId },
      message: `${wlan.name} puts people on VLAN ${vlan}, but ${portName(d, uplinks[0].ref)} doesn't tag it. They'll connect and never get an address.`,
    },
  ];
}

// Ports with the same problem share one message.
function checkPorts(device: Device): Check[] {
  const found = new Map<string, { finding: Finding; names: string[] }>();
  for (const port of device.ports) {
    for (const finding of port.wlan ? [] : checkPort(port.config)) {
      const same = found.get(finding.message);
      if (same) same.names.push(port.name);
      else found.set(finding.message, { finding, names: [port.name] });
    }
  }
  return [...found.values()].map(({ finding, names }) => ({
    ...finding,
    title: `${device.name}, ${names.length > 1 ? "ports" : "port"} ${names.join(", ")}`,
    on: { type: "device", id: device.id },
  }));
}

export function checkDiagram(d: Diagram): Check[] {
  const cables = d.cables.flatMap((cable) => {
    const [a, b] = cable.ends;
    return checkLink(findPort(d, a)?.config, findPort(d, b)?.config).map((finding): Check => ({
      ...finding,
      title: `${portName(d, a)} to ${portName(d, b)}`,
      on: { type: "cable", id: cable.id },
    }));
  });
  const devices = d.devices.flatMap((device) => [
    ...device.ports.filter((port) => port.wlan).flatMap((port) => [...checkWlan(d, device.id, port), ...checkOpen(device, port)]),
    ...checkPorts(device),
  ]);
  const subnets = checkSubnets([
    { name: "The WAN side", side: "wan", cidr: d.wanCidr },
    ...d.networks.map((network) => ({ name: network.name, side: "lan" as const, vlan: network.vlan, cidr: network.cidr })),
  ]).map((clash): Check => ({ level: "overlap", vlans: clash.vlans, title: clash.names.join(", "), on: { type: "networks" }, message: clash.message }));
  const all = [...cables, ...devices, ...subnets];
  return [...all.filter((check) => check.level !== "note"), ...all.filter((check) => check.level === "note")];
}
