// Keeps the drawing in this browser, and reads one back from a file.

import { EMPTY, type Diagram } from "./diagram";

const KEY = "leftfootlabs.network";
const VERSION = 1;

export const toFile = (d: Diagram): string => JSON.stringify({ app: "leftfootlabs-network", version: VERSION, diagram: d }, null, 2);

// Null when the text isn't one of our drawings. Anything that points at
// something missing is dropped, so a damaged file can't break the map.
export function fromFile(text: string): Diagram | null {
  let saved: { app?: string; version?: number; diagram?: Partial<Diagram> };
  try {
    saved = JSON.parse(text);
  } catch {
    return null;
  }
  const d = saved?.diagram;
  if (saved?.app !== "leftfootlabs-network" || saved.version !== VERSION) return null;
  if (!d || !Array.isArray(d.devices) || !Array.isArray(d.cables) || !Array.isArray(d.networks)) return null;
  const devices = d.devices.filter(
    (device) => typeof device?.id === "string" && Array.isArray(device.ports) && [device.x, device.y, device.width, device.height].every(Number.isFinite)
  );
  const ids = new Set(devices.map((device) => device.id));
  const exists = (end?: { deviceId: string; portId: string }) =>
    devices.some((device) => device.id === end?.deviceId && device.ports.some((port) => port.id === end.portId));
  return {
    devices: devices.map((device) => (device.hostId && !ids.has(device.hostId) ? { ...device, hostId: undefined } : device)),
    cables: d.cables.filter((cable) => Array.isArray(cable?.ends) && exists(cable.ends[0]) && exists(cable.ends[1])),
    networks: d.networks.some((network) => network?.vlan === 1) ? d.networks : [...EMPTY.networks, ...d.networks],
    wanCidr: d.wanCidr,
  };
}

// A browser can refuse to store things, such as in a private window. The
// drawing still works, it just won't be there next time.
export function save(d: Diagram): void {
  try {
    localStorage.setItem(KEY, toFile(d));
  } catch {
    // Nothing to do.
  }
}

export function load(): Diagram {
  try {
    return fromFile(localStorage.getItem(KEY) ?? "") ?? EMPTY;
  } catch {
    return EMPTY;
  }
}
