// Where things go on the map. Distances are in map units, which are pixels
// when the zoom is 1.

import { DEVICE_SIZE, type Cable, type Device } from "./diagram";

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

export type Box = Point & Size;

const MIN_DEVICE: Size = { width: 140, height: 80 };
export const GRID = 20;
const PARALLEL_GAP = 48; // between cables that join the same two devices
const LABEL = { letter: 7.6, height: 16, gap: 6 }; // a port's name on the map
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
  const width = Math.max(...devices.map((d) => d.x + d.width)) - left;
  const height = Math.max(...devices.map((d) => d.y + d.height)) - top;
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
  [...devices].reverse().find((d) => p.x >= d.x && p.x <= d.x + d.width && p.y >= d.y && p.y <= d.y + d.height);

// Moves the view just enough to show a device.
export function bringIntoView(view: View, box: Box, screen: Size, margin = 24): View {
  const shift = (start: number, size: number, from: number, room: number) => {
    const m = margin / view.scale;
    if (start < from + m) return start - m;
    if (start + size > from + room - m) return start + size - room + m;
    return from;
  };
  return {
    ...view,
    x: shift(box.x, box.width, view.x, screen.width / view.scale),
    y: shift(box.y, box.height, view.y, screen.height / view.scale),
  };
}

// Which edge or corner is being dragged. -1 is left or top, 1 is right or bottom.
export interface Edge {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

// Resizes like a window: the dragged edge follows, and the opposite one stays.
export function resizeBox(box: Box, edge: Edge, by: Point): Box {
  const side = (start: number, size: number, way: -1 | 0 | 1, move: number, min: number) => {
    if (way === 0) return [start, size];
    if (way === 1) return [start, Math.max(min, snap(start + size + move) - start)];
    const end = start + size;
    const next = Math.min(end - min, snap(start + move));
    return [next, end - next];
  };
  const [x, width] = side(box.x, box.width, edge.x, by.x, MIN_DEVICE.width);
  const [y, height] = side(box.y, box.height, edge.y, by.y, MIN_DEVICE.height);
  return { x, y, width, height };
}

// The closest clear spot to `center` for a new device, looking outward in rings.
export function freeSpot(devices: Device[], center: Point): Point {
  const { width, height } = DEVICE_SIZE;
  const gap = 2 * GRID;
  const step = { x: width + gap, y: height + gap };
  const start = { x: snap(center.x - width / 2), y: snap(center.y - height / 2) };
  const clear = (p: Point) =>
    devices.every(
      (d) => p.x >= d.x + d.width + GRID || d.x >= p.x + width + GRID || p.y >= d.y + d.height + GRID || d.y >= p.y + height + GRID
    );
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
  const t = Math.min(reach(from.x, d.x, device.x, device.width), reach(from.y, d.y, device.y, device.height));
  // One device exactly on top of another leaves no direction to go in.
  if (!Number.isFinite(t)) return from;
  return { x: from.x + d.x * t, y: from.y + d.y * t };
}

// The middle of a label on a line leaving a device at `from`, heading in
// direction `d`. Longer names sit further out, so they never go under it.
function labelPoint(device: Device, from: Point, d: Point, text: string): Point {
  const half = { x: (text.length * LABEL.letter) / 2, y: LABEL.height / 2 };
  const onSide = Math.abs(from.x - device.x) < 0.01 || Math.abs(from.x - device.x - device.width) < 0.01;
  const t = onSide ? (half.x + LABEL.gap) / Math.abs(d.x) : (half.y + LABEL.gap) / Math.abs(d.y);
  const distance = Number.isFinite(t) ? t : 0;
  return { x: from.x + d.x * distance, y: from.y + d.y * distance };
}

export interface CableLine {
  from: Point;
  to: Point;
  middle: Point;
  labels: [Point, Point]; // where each end's port name goes
}

// A straight line between two devices. `offset` moves it sideways, for cables
// that would otherwise cover each other.
export function cableLine(a: Device, b: Device, offset = 0, names: [string, string] = ["", ""]): CableLine {
  const center = (device: Device) => ({ x: device.x + device.width / 2, y: device.y + device.height / 2 });
  const [ca, cb] = [center(a), center(b)];
  const length = Math.hypot(cb.x - ca.x, cb.y - ca.y) || 1;
  const d = { x: (cb.x - ca.x) / length, y: (cb.y - ca.y) / length };
  const shift = (p: Point) => ({ x: p.x - d.y * offset, y: p.y + d.x * offset });
  const back = { x: -d.x, y: -d.y };
  const from = edgePoint(a, shift(ca), d);
  const to = edgePoint(b, shift(cb), back);
  return {
    from,
    to,
    middle: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
    labels: [labelPoint(a, from, d, names[0]), labelPoint(b, to, back, names[1])],
  };
}

// Where a cable's VLANs are written. Cables side by side take turns along
// their length, so the numbers don't run into each other.
export function labelSpot(from: Point, to: Point, offset: number): Point {
  const t = Math.min(0.7, Math.max(0.3, 0.5 + (offset / PARALLEL_GAP) * 0.14));
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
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
