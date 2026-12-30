import { useCallback, useEffect, useRef, useState } from "react";
import { ConnectDialog } from "./ConnectDialog";
import { DeviceIcon } from "./DeviceIcon";
import {
  EMPTY, KINDS, addDevice, addPort, connect, findDevice, moveDevice, newId, removeCable, removeDevice, type DeviceKind, type Diagram,
} from "./diagram";
import { DEVICE, fitView, freeSpot, toMap, zoomAt, type Size, type View } from "./geometry";
import { record, redo, startHistory, undo } from "./history";
import { NetworkMap } from "./NetworkMap";
import { Panel, type Selection } from "./Panel";

const SHORT_LABEL: Record<DeviceKind, string> = {
  router: "Router",
  "managed-switch": "Managed switch",
  switch: "Switch",
  ap: "Access point",
  server: "Server",
  computer: "Computer",
};

export default function App() {
  const [history, setHistory] = useState(() => startHistory<Diagram>(EMPTY));
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const [picked, setPicked] = useState<Selection>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [linking, setLinking] = useState<[string, string] | null>(null);
  const size = useRef<Size>({ width: 0, height: 0 });
  const diagram = history.present;

  // Undo can take away what was selected.
  const exists = (s: Selection) => s && (s.type === "device" ? diagram.devices : diagram.cables).some((item) => item.id === s.id);
  const selection = exists(picked) ? picked : null;
  const connectFrom = connecting && findDevice(diagram, connecting) ? connecting : null;

  const change = (next: Diagram) => setHistory((h) => record(h, next));
  const select = (next: Selection) => {
    setPicked(next);
    setConnecting(null);
  };
  const step = (move: typeof undo) => {
    setHistory((h) => move(h));
    setConnecting(null);
  };
  const onResize = useCallback((next: Size) => {
    size.current = next;
  }, []);
  const zoom = (factor: number) => setView((v) => zoomAt(v, { x: size.current.width / 2, y: size.current.height / 2 }, factor));

  // Some steps remove the button that was just used. This keeps the keyboard
  // on the map, at a device when there's one to go back to.
  const focusMap = (deviceId?: string) =>
    requestAnimationFrame(() => {
      const target = deviceId && document.querySelector<SVGElement>(`[data-on="device"][data-id="${deviceId}"]`);
      (target || document.querySelector<SVGElement>(".map"))?.focus({ preventScroll: true });
    });

  function startConnect(deviceId: string) {
    setConnecting(deviceId);
    focusMap(deviceId);
  }

  function endLink() {
    if (linking) focusMap(linking[0]);
    setLinking(null);
    setConnecting(null);
  }

  function remove(target: Selection) {
    if (!target) return;
    change(target.type === "device" ? removeDevice(diagram, target.id) : removeCable(diagram, target.id));
    focusMap();
  }

  function add(kind: DeviceKind) {
    const { width, height } = size.current;
    const spot = freeSpot(diagram.devices, toMap(view, { x: width / 2, y: height / 2 }));
    const next = addDevice(diagram, kind, spot, newId());
    change(next);
    setConnecting(null);
    // Keep a new device on screen when there was no room near the middle.
    const [start, end] = [toMap(view, { x: 0, y: 0 }), toMap(view, { x: width, y: height })];
    const inside = spot.x >= start.x && spot.y >= start.y && spot.x + DEVICE.width <= end.x && spot.y + DEVICE.height <= end.y;
    if (!inside) setView(fitView(next.devices, size.current));
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
      if (typing || linking) return;
      if (e.key === "Escape") {
        if (connecting) setConnecting(null);
        else setPicked(null);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        step(e.shiftKey ? redo : undo);
      }
      if (e.ctrlKey && e.key.toLowerCase() === "y") {
        e.preventDefault();
        step(redo);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="app">
      <header className="tools-bar">
        <h1>
          leftfoot<span>Labs</span>
        </h1>
        <nav aria-label="Tools">
          <a href="https://planner.leftfootlabs.com">Rack</a>
          <a href="./" aria-current="page">
            Network
          </a>
        </nav>
      </header>

      <div className="add-bar" role="group" aria-label="Add a device">
        {(Object.keys(KINDS) as DeviceKind[]).map((kind) => (
          <button type="button" key={kind} aria-label={`Add ${KINDS[kind].label.toLowerCase()}`} onClick={() => add(kind)}>
            <DeviceIcon kind={kind} size={20} />
            {SHORT_LABEL[kind]}
          </button>
        ))}
      </div>

      <main className="workspace">
        <div className="map-area">
          <NetworkMap
            diagram={diagram}
            view={view}
            onView={setView}
            onResize={onResize}
            selection={selection}
            onSelect={select}
            connectFrom={connectFrom}
            onStartConnect={startConnect}
            onLink={(from, to) => setLinking([from, to])}
            onMove={(id, to) => change(moveDevice(diagram, id, to))}
            onRemove={remove}
          />
          {diagram.devices.length === 0 && (
            <div className="empty">
              <p>Start with your router.</p>
              <p>Add your gear from the bar above, then connect it.</p>
            </div>
          )}
          <p className="hint" role="status">
            {connectFrom && `Pick the device to connect to ${findDevice(diagram, connectFrom)!.name}.`}
          </p>
          {connectFrom && (
            <button type="button" className="cancel-connect" onClick={() => setConnecting(null)}>
              Cancel
            </button>
          )}
          <div className="map-controls" role="group" aria-label="Map controls">
            <button type="button" onClick={() => step(undo)} disabled={history.past.length === 0}>
              Undo
            </button>
            <button type="button" onClick={() => step(redo)} disabled={history.future.length === 0}>
              Redo
            </button>
            <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}>
              −
            </button>
            <button type="button" aria-label="Zoom in" onClick={() => zoom(1.25)}>
              +
            </button>
            <button type="button" onClick={() => setView(fitView(diagram.devices, size.current))}>
              Fit
            </button>
          </div>
        </div>
        {!connectFrom && <Panel diagram={diagram} selection={selection} onChange={change} onSelect={select} onStartConnect={startConnect} onRemove={remove} />}
      </main>

      {linking && (
        <ConnectDialog
          diagram={diagram}
          deviceIds={linking}
          onAddPort={(id) => change(addPort(diagram, id))}
          onCancel={endLink}
          onConnect={(a, b) => {
            change(connect(diagram, a, b));
            endLink();
          }}
        />
      )}
    </div>
  );
}
