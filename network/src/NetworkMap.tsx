import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cableOn, findDevice, findPort, type Device, type Diagram } from "./diagram";
import { DeviceIcon } from "./DeviceIcon";
import { DEVICE, GRID, cableLine, cableOffsets, deviceAt, snap, toMap, zoomAt, type Point, type Size, type View } from "./geometry";
import { describeEnd, type Selection } from "./Panel";

interface Props {
  diagram: Diagram;
  view: View;
  onView: (change: (view: View) => View) => void;
  onResize: (size: Size) => void;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  connectFrom: string | null; // picked "Connect", and the next device chosen is the other end
  onStartConnect: (deviceId: string) => void;
  onLink: (from: string, to: string) => void;
  onMove: (deviceId: string, to: Point) => void;
  onRemove: (selection: Selection) => void;
}

// What the pointer is doing. "press" hasn't moved far enough to be a drag,
// so letting go counts as a click.
type Gesture =
  | { type: "press"; on: "map" | "device" | "handle" | "cable"; id: string; start: Point }
  | { type: "pan"; last: Point }
  | { type: "drag"; id: string; grab: Point; to: Point }
  | { type: "link"; from: string; to: Point }
  | { type: "pinch"; distance: number; middle: Point };

const DRAG_THRESHOLD = 5;

export function NetworkMap(props: Props) {
  const { diagram, view, onView, onResize, selection, onSelect, connectFrom, onStartConnect, onLink, onMove, onRemove } = props;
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
    const observer = new ResizeObserver(() => onResize({ width: el.clientWidth, height: el.clientHeight }));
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

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    const at = onScreen(e);
    pointers.current.set(e.pointerId, at);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) return setGesture(pinch());
    if (pointers.current.size > 2) return;
    const hit = (e.target as Element).closest<SVGElement>("[data-on]");
    const on = (hit?.dataset.on ?? "map") as "map" | "device" | "handle" | "cable";
    setGesture({ type: "press", on, id: hit?.dataset.id ?? "", start: at });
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
      if (now.on === "handle") return setGesture({ type: "link", from: now.id, to: toMap(view, at) });
      const device = now.on === "device" ? findDevice(diagram, now.id) : undefined;
      if (device) {
        const start = toMap(view, now.start);
        const grab = { x: start.x - device.x, y: start.y - device.y };
        const p = toMap(view, at);
        return setGesture({ type: "drag", id: device.id, grab, to: { x: snap(p.x - grab.x), y: snap(p.y - grab.y) } });
      }
      onView((v) => ({ ...v, x: v.x - (at.x - now.start.x) / v.scale, y: v.y - (at.y - now.start.y) / v.scale }));
      return setGesture({ type: "pan", last: at });
    }
    if (now.type === "pan") {
      onView((v) => ({ ...v, x: v.x - (at.x - now.last.x) / v.scale, y: v.y - (at.y - now.last.y) / v.scale }));
      return setGesture({ type: "pan", last: at });
    }
    const p = toMap(view, at);
    if (now.type === "drag") setGesture({ ...now, to: { x: snap(p.x - now.grab.x), y: snap(p.y - now.grab.y) } });
    if (now.type === "link") setGesture({ ...now, to: p });
  }

  function onPointerUp(e: PointerEvent<SVGSVGElement>) {
    if (!pointers.current.delete(e.pointerId)) return;
    const done = gesture.current;
    // After a pinch, the finger that's still down doesn't start anything.
    setGesture(null);
    if (!done || pointers.current.size > 0) return;
    if (done.type === "press") {
      if (done.on === "device") choose(done.id);
      else if (done.on === "handle") onStartConnect(done.id);
      else if (done.on === "cable") onSelect({ type: "cable", id: done.id });
      else onSelect(null);
    }
    if (done.type === "drag") onMove(done.id, done.to);
    if (done.type === "link") {
      const target = deviceAt(diagram.devices, done.to);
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
    if (step) onMove(device.id, { x: device.x + step.x, y: device.y + step.y });
    else if (e.key === "Enter" || e.key === " ") choose(device.id);
    else if (e.key === "Delete" || e.key === "Backspace") onRemove({ type: "device", id: device.id });
    else return;
    e.preventDefault();
  }

  // The device being dragged is drawn where it would land.
  const devices = shown?.type === "drag" ? diagram.devices.map((d) => (d.id === shown.id ? { ...d, ...shown.to } : d)) : diagram.devices;
  const offsets = useMemo(() => cableOffsets(diagram.cables), [diagram.cables]);
  const linkFrom = shown?.type === "link" ? devices.find((d) => d.id === shown.from) : undefined;
  const linkTarget = shown?.type === "link" ? deviceAt(devices, shown.to) : undefined;
  const selectedDevice = selection?.type === "device" ? devices.find((d) => d.id === selection.id) : undefined;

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
      <g transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
        {diagram.cables.map((cable) => {
          const [a, b] = cable.ends.map((end) => devices.find((d) => d.id === end.deviceId)!);
          const { from, to, labels } = cableLine(a, b, offsets.get(cable.id));
          const line = { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
          const selected = selection?.type === "cable" && selection.id === cable.id;
          return (
            <g
              key={cable.id}
              data-on="cable"
              data-id={cable.id}
              className={`cable${selected ? " selected" : ""}`}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={`Cable from ${describeEnd(diagram, cable.ends[0])} to ${describeEnd(diagram, cable.ends[1])}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onSelect({ type: "cable", id: cable.id });
                else if (e.key === "Delete" || e.key === "Backspace") onRemove({ type: "cable", id: cable.id });
                else return;
                e.preventDefault();
              }}
            >
              <line {...line} className="cable-grab" />
              <line {...line} className="cable-outline" />
              <line {...line} className="cable-core" />
              {labels.map((p, i) => (
                <text key={i} x={p.x} y={p.y} className="port-label" textAnchor="middle" dominantBaseline="central">
                  {findPort(diagram, cable.ends[i])?.name}
                </text>
              ))}
            </g>
          );
        })}

        {devices.map((device) => {
          const used = device.ports.filter((port) => cableOn(diagram, { deviceId: device.id, portId: port.id })).length;
          const selected = selectedDevice?.id === device.id;
          const target = linkTarget?.id === device.id && linkFrom?.id !== device.id;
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
              aria-label={`${device.name}, ${used} of ${device.ports.length} ${device.ports.length === 1 ? "port" : "ports"} in use`}
              onKeyDown={(e) => onDeviceKey(e, device)}
            >
              <rect width={DEVICE.width} height={DEVICE.height} rx={6} />
              <DeviceIcon kind={device.kind} x={12} y={20} />
              <text x={46} y={28} className="device-name">
                {device.name.length > 13 ? `${device.name.slice(0, 12)}…` : device.name}
              </text>
              <text x={46} y={47} className="device-ports">
                {used} of {device.ports.length} {device.ports.length === 1 ? "port" : "ports"}
              </text>
            </g>
          );
        })}

        {linkFrom && shown?.type === "link" && (
          <line x1={linkFrom.x + DEVICE.width / 2} y1={linkFrom.y + DEVICE.height} x2={shown.to.x} y2={shown.to.y} className="link-preview" />
        )}
        {selectedDevice && !connectFrom && shown?.type !== "link" && (
          // Dragging this to another device connects them. The panel's
          // Connect button does the same, so the keyboard skips this one.
          <g data-on="handle" data-id={selectedDevice.id} className="handle" transform={`translate(${selectedDevice.x + DEVICE.width / 2} ${selectedDevice.y + DEVICE.height})`} aria-hidden="true">
            <circle r={22} className="handle-grab" />
            <circle r={11} />
            <path d="M-5 0H5M0 -5V5" />
          </g>
        )}
      </g>
    </svg>
  );
}
