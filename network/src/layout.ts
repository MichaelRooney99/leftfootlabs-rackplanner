// Where every device is drawn. A host grows to hold what runs inside it, and
// decides where each of those goes.

import { findDevice, moveDevice, removeDevice, type Device, type Diagram } from "./diagram";

const TITLE = 80; // the host's own name and icon, above its guests
const GUEST = { width: 160, height: 64 };
const PAD = 12;

export const guestsOf = (d: Diagram, hostId: string): Device[] => d.devices.filter((device) => device.hostId === hostId);

// Hosts come first and guests last, so a guest is always on top.
export function layOut(d: Diagram): Device[] {
  const hosts: Device[] = [];
  const alone: Device[] = [];
  const inside: Device[] = [];
  for (const device of d.devices) {
    if (device.hostId && findDevice(d, device.hostId)) continue;
    const guests = guestsOf(d, device.id);
    if (guests.length === 0) {
      alone.push(device);
      continue;
    }
    const width = Math.max(device.width, GUEST.width + 2 * PAD);
    const columns = Math.min(guests.length, Math.max(1, Math.floor((width - PAD) / (GUEST.width + PAD))));
    const rows = Math.ceil(guests.length / columns);
    const each = (width - PAD) / columns - PAD;
    hosts.push({ ...device, width, height: Math.max(device.height, TITLE + rows * (GUEST.height + PAD)) });
    guests.forEach((guest, i) =>
      inside.push({
        ...guest,
        x: device.x + PAD + (i % columns) * (each + PAD),
        y: device.y + TITLE + Math.floor(i / columns) * (GUEST.height + PAD),
        width: each,
        height: GUEST.height,
      })
    );
  }
  return [...hosts, ...alone, ...inside];
}

// The middle of the part of a device that holds its name.
export const titleMiddle = (d: Diagram, device: Device): number => (guestsOf(d, device.id).length > 0 ? TITLE / 2 : device.height / 2);

// Takes a guest out of its host and leaves it at a spot of its own.
export function takeOut(d: Diagram, id: string, at: { x: number; y: number }): Diagram {
  const moved = moveDevice(d, id, at);
  return { ...moved, devices: moved.devices.map((device) => (device.id === id ? { ...device, hostId: undefined } : device)) };
}

// Removing a host leaves its guests where they were. They might be moving to
// another machine.
export function removeAndKeepGuests(d: Diagram, id: string): Diagram {
  const placed = layOut(d);
  const host = placed.find((device) => device.id === id);
  const freed = guestsOf(d, id).reduce((now, guest, i) => takeOut(now, guest.id, { x: host!.x, y: host!.y + i * 100 }), d);
  return removeDevice(freed, id);
}
