// What one change just did, so it can be pointed out right away instead of
// waiting to be found.

import type { Check } from "./checks";
import type { Diagram, Port } from "./diagram";
import { taggedVlans } from "./ports";

export const checkKey = (check: Check): string => `${check.level} ${check.title} ${check.message}`;

// Checks that weren't there before. Notes aren't worth interrupting for.
export function newProblems(before: Check[], after: Check[]): Check[] {
  const old = new Set(before.map(checkKey));
  return after.filter((check) => check.level !== "note" && !old.has(checkKey(check)));
}

const vlansOn = ({ config }: Port): number[] => (config ? [config.native, ...taggedVlans(config), ...(config.alsoUntagged ?? [])] : []);

// "GS308E ports 5, 6" for every device with a port that matches.
function where(d: Diagram, match: (port: Port, deviceId: string) => boolean): string[] {
  return d.devices.flatMap((device) => {
    const ports = device.ports.filter((port) => match(port, device.id));
    const wlans = ports.filter((port) => port.wlan).map((port) => port.name);
    const wired = ports.filter((port) => !port.wlan).map((port) => port.name);
    return [...wlans, ...(wired.length > 0 ? [`${device.name} ${wired.length > 1 ? "ports" : "port"} ${wired.join(", ")}`] : [])];
  });
}

// Ports that quietly went back to acting like they did out of the box.
// Nothing disagrees, so no check says so, but devices just changed networks.
export function lostVlans(before: Diagram, after: Diagram): string[] {
  const gone = before.networks.filter((network) => !after.networks.some((n) => n.vlan === network.vlan));
  // A new number looks like one gone and one added.
  if (gone.length > 0 && after.networks.length < before.networks.length) {
    return gone.flatMap(({ vlan, name }) => {
      const places = where(before, (port) => vlansOn(port).includes(vlan));
      return places.length === 0
        ? []
        : [`VLAN ${vlan}, ${name}, came off ${places.join("; ")}. Anything that was only on that VLAN acts like it's on VLAN 1 now.`];
    });
  }
  const now = new Map(after.devices.flatMap((device) => device.ports.map((port) => [`${device.id} ${port.id}`, port])));
  const cleared = new Map<number, Set<string>>();
  for (const device of before.devices) {
    for (const port of device.ports) {
      const still = now.get(`${device.id} ${port.id}`);
      const changed = port.config && still && !still.config && (port.config.native !== 1 || port.config.tagged.length > 0);
      if (!changed) continue;
      const vlan = port.config!.native;
      cleared.set(vlan, (cleared.get(vlan) ?? new Set()).add(`${device.id} ${port.id}`));
    }
  }
  return [...cleared].map(([vlan, keys]) => {
    const places = where(before, (port, deviceId) => keys.has(`${deviceId} ${port.id}`));
    return `${places.join("; ")} has no VLAN set now, so it acts like VLAN 1. It was on VLAN ${vlan}.`;
  });
}
