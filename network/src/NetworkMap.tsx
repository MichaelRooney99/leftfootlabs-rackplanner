import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cableLook, type CableEnd } from "./cables";
import { configAt, portName, type Check } from "./checks";
import { isBroken } from "./checkLevels";
import { specSummary } from "./Details";
import { cableOn, findNetwork, findPort, isGuest, isHost, isWireless, kindLabel, type Device, type Diagram } from "./diagram";
import { DeviceIcon } from "./DeviceIcon";
import {
  GRID, cableLine, cableOffsets, deviceAt, labelSpot, resizeBox, snap, toMap, zoomAt, type Box, type Edge, type Point, type Size, type View,
} from "./geometry";
import { layOut, titleMiddle } from "./layout";
import type { Selection } from "./Panel";
import { vlanSummary } from "./ports";

interface Props {
  diagram: Diagram;
  checks: Check[];
  view: View;
  onView: (change: (view: View) => View) => void;
  onResize: (size: Size) => void;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  connectFrom: string | null; // picked "Connect", and the next device chosen is the other end
  onStartConnect: (deviceId: string) => void;
  onLink: (from: string, to: string) => void;
  onMove: (deviceId: string, to: Point) => void;
  onResizeDevice: (deviceId: string, box: Box) => void;
  onPutIn: (deviceId: string, hostId: string) => void;
  onTakeOut: (deviceId: string, to: Point) => void;
  onRemove: (selection: Selection) => void;
}

// What the pointer is doing. "press" hasn't moved far enough to be a drag,
// so letting go counts as a click.
type Gesture =
  | { type: "press"; on: "map" | "device" | "handle" | "remove" | "cable" | "edge"; id: string; edge: Edge; start: Point }
  | { type: "pan"; last: Point }
  | { type: "drag"; id: string; grab: Point; box: Box; into?: string } // `into` is the host it would land in
  | { type: "resize"; id: string; edge: Edge; start: Point; from: Box; box: Box }
  | { type: "link"; from: string; to: Point }
  | { type: "pinch"; distance: number; middle: Point };

const DRAG_THRESHOLD = 5;

const EDGES: { edge: Edge; cursor: string }[] = [
  { edge: { x: 0, y: -1 }, cursor: "ns-resize" },
  { edge: { x: 0, y: 1 }, cursor: "ns-resize" },
  { edge: { x: -1, y: 0 }, cursor: "ew-resize" },
  { edge: { x: 1, y: 0 }, cursor: "ew-resize" },
  // Corners last, so they win where they overlap a side.
  { edge: { x: -1, y: -1 }, cursor: "nwse-resize" },
  { edge: { x: 1, y: 1 }, cursor: "nwse-resize" },
  { edge: { x: 1, y: -1 }, cursor: "nesw-resize" },
  { edge: { x: -1, y: 1 }, cursor: "nesw-resize" },
];

const boxOf = ({ x, y, width, height }: Box): Box => ({ x, y, width, height });

// As much of a name as fits.
const fit = (text: string, width: number, letter: number) => {
  const room = Math.max(2, Math.floor(width / letter));
  return text.length > room ? `${text.slice(0, room - 1)}…` : text;
};

// "5 of 8 ports", and for an access point, how many Wi-Fi networks.
function portCount(diagram: Diagram, device: Device): string {
  const ports = device.ports.filter((port) => !port.wlan && !port.radio);
  const used = ports.filter((port) => cableOn(diagram, { deviceId: device.id, portId: port.id })).length;
  const wlans = device.ports.filter((port) => port.wlan).length;
  const onWifi = device.ports.some((port) => port.radio && cableOn(diagram, { deviceId: device.id, portId: port.id }));
  if (onWifi && used === 0) return "On Wi-Fi";
  return `${used} of ${ports.length} ${ports.length === 1 ? "port" : "ports"}${wlans ? `, ${wlans} Wi-Fi` : ""}`;
}

// A virtual machine is described by what it's given until it has a cable.
function lastLine(diagram: Diagram, device: Device): string {
  const plugged = device.ports.some((port) => cableOn(diagram, { deviceId: device.id, portId: port.id }));
  if (device.kind === "guest" && !plugged) return specSummary(device) || device.ip || (device.hostId ? "" : portCount(diagram, device));
  return portCount(diagram, device);
}

export function NetworkMap(props: Props) {
  const { diagram, checks, view, onView, onResize, selection, onSelect, connectFrom, onStartConnect, onLink, onMove, onResizeDevice, onPutIn, onTakeOut, onRemove } = props;
  const placed = useMemo(() => layOut(diagram), [diagram]);
  const find = (id: string) => placed.find((device) => device.id === id);
  const svg = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, Point>());
  // The ref is the truth while a gesture runs. The state is a copy that
  // redraws the map.
  const gesture = useRef<Gesture | null>(null);
  const [shown, setShown] = useState<Gesture | null>(null);
  const setGesture = (next: Gesture | null) => {
    gesture.current = next;
    setShown(next);
  };

  useEffect(() => {
    const el = svg.current!;
    const observer = new ResizeObserver(() => el.clientWidth > 0 && onResize({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    // React's wheel handler can't stop the page from scrolling, so this one
    // is added by hand.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      const at = { x: e.clientX - box.left, y: e.clientY - box.top };
      onView((now) => zoomAt(now, at, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", onWheel);
    };
  }, [onResize, onView]);

  const onScreen = (e: PointerEvent): Point => {
    const box = svg.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  const pinch = (): Gesture => {
    const [a, b] = [...pointers.current.values()];
    return { type: "pinch", distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  const choose = (deviceId: string) => {
    if (connectFrom && connectFrom !== deviceId) onLink(connectFrom, deviceId);
    else onSelect({ type: "device", id: deviceId });
  };

  // The host under the pointer, if what's being dragged can run on it.
  function hostAt(id: string, p: Point): string | undefined {
    const dragged = find(id);
    if (!dragged || !isGuest(dragged)) return undefined;
    const under = deviceAt(placed.filter((device) => device.id !== id), p);
    const host = under?.hostId ? find(under.hostId) : under;
    return host && isHost(host) ? host.id : undefined;
  }

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    const at = onScreen(e);
    pointers.current.set(e.pointerId, at);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) return setGesture(pinch());
    if (pointers.current.size > 2) return;
    const hit = (e.target as Element).closest<SVGElement>("[data-on]");
    const on = (hit?.dataset.on ?? "map") as Extract<Gesture, { type: "press" }>["on"];
    const edge = { x: Number(hit?.dataset.x ?? 0), y: Number(hit?.dataset.y ?? 0) } as Edge;
    setGesture({ type: "press", on, id: hit?.dataset.id ?? "", edge, start: at });
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    const at = onScreen(e);
    pointers.current.set(e.pointerId, at);
    const now = gesture.current;
    if (!now) return;

    if (now.type === "pinch") {
      if (pointers.current.size !== 2) return;
      const next = pinch() as Extract<Gesture, { type: "pinch" }>;
      onView((v) => {
        const moved = { ...v, x: v.x - (next.middle.x - now.middle.x) / v.scale, y: v.y - (next.middle.y - now.middle.y) / v.scale };
        return zoomAt(moved, next.middle, next.distance / now.distance);
      });
      return setGesture(next);
    }
    if (now.type === "press") {
      if (Math.hypot(at.x - now.start.x, at.y - now.start.y) < DRAG_THRESHOLD) return;
      // Sliding off the X is a change of mind.
      if (now.on === "remove") return setGesture(null);
      if (now.on === "handle") return setGesture({ type: "link", from: now.id, to: toMap(view, at) });
      const device = now.on === "device" || now.on === "edge" ? find(now.id) : undefined;
      if (device) {
        const start = toMap(view, now.start);
        if (now.on === "edge") return setGesture({ type: "resize", id: device.id, edge: now.edge, start, from: boxOf(device), box: boxOf(device) });
        const grab = { x: start.x - device.x, y: start.y - device.y };
        const p = toMap(view, at);
        return setGesture({ type: "drag", id: device.id, grab, box: { ...boxOf(device), x: snap(p.x - grab.x), y: snap(p.y - grab.y) }, into: hostAt(device.id, p) });
      }
      onView((v) => ({ ...v, x: v.x - (at.x - now.start.x) / v.scale, y: v.y - (at.y - now.start.y) / v.scale }));
      return setGesture({ type: "pan", last: at });
    }
    if (now.type === "pan") {
      onView((v) => ({ ...v, x: v.x - (at.x - now.last.x) / v.scale, y: v.y - (at.y - now.last.y) / v.scale }));
      return setGesture({ type: "pan", last: at });
    }
    const p = toMap(view, at);
    if (now.type === "drag") setGesture({ ...now, box: { ...now.box, x: snap(p.x - now.grab.x), y: snap(p.y - now.grab.y) }, into: hostAt(now.id, p) });
    if (now.type === "resize") setGesture({ ...now, box: resizeBox(now.from, now.edge, { x: p.x - now.start.x, y: p.y - now.start.y }) });
    if (now.type === "link") setGesture({ ...now, to: p });
  }

  function onPointerUp(e: PointerEvent<SVGSVGElement>) {
    if (!pointers.current.delete(e.pointerId)) return;
    const done = gesture.current;
    // After a pinch, the finger that's still down doesn't start anything.
    setGesture(null);
    if (!done || pointers.current.size > 0) return;
    if (done.type === "press") {
      if (done.on === "device" || done.on === "edge") choose(done.id);
      else if (done.on === "handle") onStartConnect(done.id);
      else if (done.on === "remove") onRemove({ type: "device", id: done.id });
      else if (done.on === "cable") onSelect({ type: "cable", id: done.id });
      else onSelect(null);
    }
    if (done.type === "resize") onResizeDevice(done.id, done.box);
    if (done.type === "drag") {
      if (done.into) onPutIn(done.id, done.into);
      else if (find(done.id)?.hostId) onTakeOut(done.id, done.box);
      else onMove(done.id, done.box);
    }
    if (done.type === "link") {
      const target = deviceAt(placed, done.to);
      if (target && target.id !== done.from) onLink(done.from, target.id);
    }
  }

  function onPointerCancel(e: PointerEvent<SVGSVGElement>) {
    pointers.current.delete(e.pointerId);
    setGesture(null);
  }

  function onDeviceKey(e: KeyboardEvent, device: Device) {
    const steps: Record<string, Point> = {
      ArrowLeft: { x: -GRID, y: 0 },
      ArrowRight: { x: GRID, y: 0 },
      ArrowUp: { x: 0, y: -GRID },
      ArrowDown: { x: 0, y: GRID },
    };
    const step = steps[e.key];
    // Its host decides where a guest goes. The panel can take it out.
    if (step && device.hostId) return e.preventDefault();
    if (step && e.shiftKey) onResizeDevice(device.id, resizeBox(device, { x: step.x ? 1 : 0, y: step.y ? 1 : 0 }, step));
    else if (step) onMove(device.id, { x: device.x + step.x, y: device.y + step.y });
    else if (e.key === "Enter" || e.key === " ") choose(device.id);
    else if (e.key === "Delete" || e.key === "Backspace") onRemove({ type: "device", id: device.id });
    else return;
    e.preventDefault();
  }

  // The device being dragged or resized is drawn the way it would land.
  const moving = shown?.type === "drag" || shown?.type === "resize" ? shown : null;
  const devices = useMemo(() => {
    if (!moving) return placed;
    const preview = diagram.devices.map((d) => (d.id === moving.id ? { ...d, ...moving.box, hostId: undefined } : d));
    const all = layOut({ ...diagram, devices: preview });
    // On top of everything while it's being dragged, with its guests.
    const held = (d: Device) => d.id === moving.id || d.hostId === moving.id;
    return [...all.filter((d) => !held(d)), ...all.filter(held)];
  }, [diagram, moving, placed]);
  const hosting = new Set(devices.map((device) => device.hostId));
  const color = (vlan: number) => findNetwork(diagram, vlan)?.color ?? "#a9acae";
  const problems = (type: "device" | "cable", id: string) => checks.filter((c) => c.level !== "note" && c.on.type === type && c.on.id === id);
  const offsets = useMemo(() => cableOffsets(diagram.cables), [diagram.cables]);
  const linkFrom = shown?.type === "link" ? devices.find((d) => d.id === shown.from) : undefined;
  const linkTarget = shown?.type === "link" ? deviceAt(devices, shown.to) : undefined;
  const selectedDevice = selection?.type === "device" ? devices.find((d) => d.id === selection.id) : undefined;

  const cables = diagram.cables.map((cable) => {
    const [a, b] = cable.ends.map((end) => devices.find((d) => d.id === end.deviceId)!);
    const offset = offsets.get(cable.id) ?? 0;
    const names = cable.ends.map((end) => fit(findPort(diagram, end)?.name ?? "", 84, 7.6)) as [string, string];
    const line = cableLine(a, b, offset, names);
    const configs = cable.ends.map((end) => configAt(diagram, end));
    const config = configs[0] ?? configs[1];
    const warn = problems("cable", cable.id).length > 0;
    return {
      cable,
      ...line,
      names,
      look: cableLook(configs[0], configs[1]),
      wireless: isWireless(diagram, cable),
      warn,
      vlans: !warn && config ? vlanSummary(config) : "",
      spot: labelSpot(line.from, line.to, offset),
      roomy: Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y) > 110,
    };
  });

  const drawTitle = (device: Device) => {
    const room = device.width - 60;
    const middle = titleMiddle(diagram, device);
    return (
      <>
        <DeviceIcon kind={device.kind} x={14} y={middle - 13} size={26} />
        <text x={52} y={middle - 15} className="device-kind">
          {fit(kindLabel(device), room, 6.2)}
        </text>
        <text x={52} y={middle + 5} className="device-name">
          {fit(device.name, room, 8.2)}
        </text>
        <text x={52} y={middle + 24} className="device-ports">
          {fit(lastLine(diagram, device), room, 5.9)}
        </text>
      </>
    );
  };

  const drawDevice = (device: Device) => {
    const found = problems("device", device.id);
    const selected = selectedDevice?.id === device.id;
    const target = (linkTarget?.id === device.id && linkFrom?.id !== device.id) || (shown?.type === "drag" && shown.into === device.id);
    const source = connectFrom === device.id || linkFrom?.id === device.id;
    return (
      <g
        key={device.id}
        data-on="device"
        data-id={device.id}
        className={`device${selected ? " selected" : ""}${target ? " target" : ""}${source ? " source" : ""}`}
        transform={`translate(${device.x} ${device.y})`}
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        aria-label={`${device.name}, ${kindLabel(device)}, ${portCount(diagram, device)}${device.hostId ? `, runs on ${find(device.hostId)?.name}` : ""}${found.length > 0 ? ", has a problem" : ""}`}
        onKeyDown={(e) => onDeviceKey(e, device)}
      >
        <rect width={device.width} height={device.height} rx={6} />
        {!hosting.has(device.id) && drawTitle(device)}
        {found.length > 0 && <Warning at={{ x: 0, y: 0 }} broken={found.some(isBroken)} />}
      </g>
    );
  };

  return (
    <svg
      ref={svg}
      className={`map${shown?.type === "pan" ? " panning" : ""}`}
      role="group"
      aria-label="Network map"
      tabIndex={-1}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <defs>
        <pattern id="grid" width={GRID} height={GRID} patternUnits="userSpaceOnUse" patternTransform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
          <circle cx={GRID / 2} cy={GRID / 2} r={1} className="grid-dot" />
        </pattern>
      </defs>
      {view.scale > 0.45 && <rect width="100%" height="100%" fill="url(#grid)" />}
      <g id="drawing" transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
        {/* Under the cables, so one can be followed to a guest inside. */}
        {devices.filter((device) => hosting.has(device.id)).map(drawDevice)}

        {cables.map(({ cable, from, to, middle, look, wireless, warn, vlans }) => {
          const line = { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
          const halves = [
            { x1: from.x, y1: from.y, x2: middle.x, y2: middle.y },
            { x1: to.x, y1: to.y, x2: middle.x, y2: middle.y },
          ];
          const selected = selection?.type === "cable" && selection.id === cable.id;
          return (
            <g
              key={cable.id}
              data-on="cable"
              data-id={cable.id}
              className={`cable${selected ? " selected" : ""}${look.ends ? " colored" : ""}${wireless ? " wireless" : ""}${warn ? " broken" : ""}`}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={`${wireless ? "Wireless connection" : "Cable"} from ${portName(diagram, cable.ends[0])} to ${portName(diagram, cable.ends[1])}${vlans ? `, VLAN ${vlans}` : ""}${warn ? ", has a problem" : ""}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onSelect({ type: "cable", id: cable.id });
                else if (e.key === "Delete" || e.key === "Backspace") onRemove({ type: "cable", id: cable.id });
                else return;
                e.preventDefault();
              }}
            >
              <line {...line} className="cable-grab" />
              <line {...line} className="cable-outline" />
              {look.ends ? look.ends.map((half, i) => <HalfCable key={i} line={halves[i]} end={half} color={color} />) : <line {...line} className="cable-core" />}
              {warn && <Warning at={middle} broken />}
            </g>
          );
        })}

        {/* On top of every cable, so one never crosses out another's numbers. */}
        <g className="labels" aria-hidden="true">
          {cables.map(({ cable, labels, names, vlans, spot, roomy }) => (
            <g key={cable.id}>
              {labels.map((p, i) => (
                <text key={i} x={p.x} y={p.y} className="port-label" textAnchor="middle" dominantBaseline="central">
                  {names[i]}
                </text>
              ))}
              {vlans && roomy && (
                <text x={spot.x} y={spot.y} className="port-label vlans" textAnchor="middle" dominantBaseline="central">
                  {vlans}
                </text>
              )}
            </g>
          ))}
        </g>

        {devices
          .filter((device) => hosting.has(device.id))
          .map((device) => (
            <g key={device.id} className="host-title" transform={`translate(${device.x} ${device.y})`} aria-hidden="true">
              {drawTitle(device)}
            </g>
          ))}
        {devices.filter((device) => !hosting.has(device.id)).map(drawDevice)}

        {linkFrom && shown?.type === "link" && (
          <line x1={linkFrom.x + linkFrom.width / 2} y1={linkFrom.y + linkFrom.height} x2={shown.to.x} y2={shown.to.y} className="link-preview" />
        )}
        {selectedDevice &&
          !selectedDevice.hostId &&
          !connectFrom &&
          EDGES.map(({ edge, cursor }) => {
            // Shift and the arrow keys do the same.
            const side = (way: number, start: number, size: number) =>
              way === 0 ? { at: start, size } : { at: start + (way === 1 ? size : 0) - 8, size: 16 };
            const x = side(edge.x, selectedDevice.x, selectedDevice.width);
            const y = side(edge.y, selectedDevice.y, selectedDevice.height);
            return (
              <rect
                key={`${edge.x} ${edge.y}`}
                data-on="edge"
                data-id={selectedDevice.id}
                data-x={edge.x}
                data-y={edge.y}
                className="edge"
                style={{ cursor }}
                x={x.at}
                y={y.at}
                width={x.size}
                height={y.size}
                aria-hidden="true"
              />
            );
          })}
        {selectedDevice && !connectFrom && shown?.type !== "link" && (
          // Dragging this to another device connects them. The panel's
          // Connect button does the same, so the keyboard skips this one.
          <g data-on="handle" data-id={selectedDevice.id} className="handle" transform={`translate(${selectedDevice.x + selectedDevice.width / 2} ${selectedDevice.y + selectedDevice.height})`} aria-hidden="true">
            <circle r={22} className="handle-grab" />
            <circle r={11} />
            <path d="M-5 0H5M0 -5V5" />
          </g>
        )}
        {selectedDevice && !connectFrom && !shown && (
          // The Delete key and the panel's Remove button do the same.
          <g data-on="remove" data-id={selectedDevice.id} className="handle remove" transform={`translate(${selectedDevice.x + selectedDevice.width} ${selectedDevice.y})`} aria-hidden="true">
            <circle r={18} className="handle-grab" />
            <circle r={11} />
            <path d="M-5 0H5M0 -5V5" transform="rotate(45)" />
          </g>
        )}
      </g>
    </svg>
  );
}

type Line = { x1: number; y1: number; x2: number; y2: number };

// From one end to the middle: its untagged VLAN's color, with a band for each
// tagged one.
function HalfCable({ line, end, color }: { line: Line; end: CableEnd; color: (vlan: number) => string }) {
  const BAND = 7;
  const repeat = 2 * BAND * (end.stripes.length + 1);
  return (
    <>
      <line {...line} className="cable-core" style={{ stroke: color(end.base) }} />
      {end.stripes.map((vlan, i) => (
        <line
          key={vlan}
          {...line}
          className="cable-core band"
          style={{ stroke: color(vlan) }}
          strokeDasharray={`${BAND} ${repeat - BAND}`}
          strokeDashoffset={-2 * BAND * (i + 1)}
        />
      ))}
    </>
  );
}

function Warning({ at, broken }: { at: Point; broken: boolean }) {
  return (
    <g className={`warning${broken ? " broken" : ""}`} transform={`translate(${at.x} ${at.y})`}>
      <circle r={11} />
      <path d="M0 -5.5V1M0 4.6V5" />
    </g>
  );
}
