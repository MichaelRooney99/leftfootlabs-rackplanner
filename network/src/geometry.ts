// Where things go on the map. Distances are in map units, which are pixels
// when the zoom is 1.

import type { Cable, Device } from "./diagram";

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

// The part of the map on screen: the point in the top left corner, and the zoom.
export interface View extends Point {
  scale: number;
}

export const DEVICE: Size = { width: 160, height: 64 };
export const GRID = 20;
const PARALLEL_GAP = 32; // between cables that join the same two devices
const LABEL_DISTANCE = 20; // from a device's edge to its port label
const SCALE = { min: 0.1, max: 2.5 };

export const snap = (value: number): number => Math.round(value / GRID) * GRID;

export const toMap = (view: View, p: Point): Point => ({ x: view.x + p.x / view.scale, y: view.y + p.y / view.scale });

// Zooms while keeping the map still under one point on screen.
export function zoomAt(view: View, at: Point, factor: number): View {
  const scale = Math.min(SCALE.max, Math.max(SCALE.min, view.scale * factor));
  const fixed = toMap(view, at);
  return { scale, x: fixed.x - at.x / scale, y: fixed.y - at.y / scale };
}

// Shows every device, without zooming in past normal size.
export function fitView(devices: Device[], screen: Size, margin = 48): View {
  if (devices.length === 0) return { x: -screen.width / 2, y: -screen.height / 2, scale: 1 };
  const left = Math.min(...devices.map((d) => d.x));
  const top = Math.min(...devices.map((d) => d.y));
  const width = Math.max(...devices.map((d) => d.x)) + DEVICE.width - left;
  const height = Math.max(...devices.map((d) => d.y)) + DEVICE.height - top;
  const room = Math.min((screen.width - 2 * margin) / width, (screen.height - 2 * margin) / height);
  const scale = Math.min(1, Math.max(SCALE.min, room));
  return {
    scale,
    x: left + width / 2 - screen.width / 2 / scale,
    y: top + height / 2 - screen.height / 2 / scale,
  };
}

export const deviceAt = (devices: Device[], p: Point): Device | undefined =>
  // The last one drawn is on top.
  [...devices].reverse().find((d) => p.x >= d.x && p.x <= d.x + DEVICE.width && p.y >= d.y && p.y <= d.y + DEVICE.height);

// The closest clear spot to `center` for a new device, looking outward in rings.
export function freeSpot(devices: Device[], center: Point): Point {
  const gap = 2 * GRID;
  const step = { x: DEVICE.width + gap, y: DEVICE.height + gap };
  const start = { x: snap(center.x - DEVICE.width / 2), y: snap(center.y - DEVICE.height / 2) };
  const clear = (p: Point) =>
    devices.every((d) => Math.abs(d.x - p.x) >= DEVICE.width + GRID || Math.abs(d.y - p.y) >= DEVICE.height + GRID);
  for (let ring = 0; ring <= devices.length + 1; ring++) {
    const spots: Point[] = [];
    for (let row = -ring; row <= ring; row++) {
      for (let col = -ring; col <= ring; col++) {
        if (Math.max(Math.abs(row), Math.abs(col)) === ring) spots.push({ x: snap(start.x + col * step.x), y: snap(start.y + row * step.y) });
      }
    }
    const distance = (p: Point) => Math.hypot(p.x - start.x, p.y - start.y);
    const spot = spots.sort((a, b) => distance(a) - distance(b)).find(clear);
    if (spot) return spot;
  }
  return start;
}

// Where a line from inside a device, heading in direction `d`, reaches its edge.
function edgePoint(device: Device, from: Point, d: Point): Point {
  const reach = (start: number, direction: number, low: number, size: number) =>
    direction === 0 ? Infinity : ((direction > 0 ? low + size : low) - start) / direction;
  const t = Math.min(reach(from.x, d.x, device.x, DEVICE.width), reach(from.y, d.y, device.y, DEVICE.height));
  // One device exactly on top of another leaves no direction to go in.
  if (!Number.isFinite(t)) return from;
  return { x: from.x + d.x * t, y: from.y + d.y * t };
}

export interface CableLine {
  from: Point;
  to: Point;
  labels: [Point, Point]; // where each end's port name goes
}

// A straight line between two devices. `offset` moves it sideways, for cables
// that would otherwise cover each other.
export function cableLine(a: Device, b: Device, offset = 0): CableLine {
  const center = (device: Device) => ({ x: device.x + DEVICE.width / 2, y: device.y + DEVICE.height / 2 });
  const [ca, cb] = [center(a), center(b)];
  const length = Math.hypot(cb.x - ca.x, cb.y - ca.y) || 1;
  const d = { x: (cb.x - ca.x) / length, y: (cb.y - ca.y) / length };
  const shift = (p: Point) => ({ x: p.x - d.y * offset, y: p.y + d.x * offset });
  const back = { x: -d.x, y: -d.y };
  const from = edgePoint(a, shift(ca), d);
  const to = edgePoint(b, shift(cb), back);
  const along = (p: Point, way: Point) => ({ x: p.x + way.x * LABEL_DISTANCE, y: p.y + way.y * LABEL_DISTANCE });
  return { from, to, labels: [along(from, d), along(to, back)] };
}

// How far sideways each cable goes, so several between the same two devices
// sit next to each other.
export function cableOffsets(cables: Cable[]): Map<string, number> {
  const groups = new Map<string, Cable[]>();
  for (const cable of cables) {
    const key = cable.ends.map((end) => end.deviceId).sort().join(" ");
    groups.set(key, [...(groups.get(key) ?? []), cable]);
  }
  const offsets = new Map<string, number>();
  for (const group of groups.values()) {
    group.forEach((cable, i) => {
      // Cables run whichever way they were plugged in, and "sideways" flips
      // with the direction, so count from the same end every time.
      const direction = cable.ends[0].deviceId <= cable.ends[1].deviceId ? 1 : -1;
      offsets.set(cable.id, direction * (i - (group.length - 1) / 2) * PARALLEL_GAP);
    });
  }
  return offsets;
}
