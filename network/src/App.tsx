import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckList } from "./CheckList";
import { checkDiagram, type Check } from "./checks";
import { ConnectDialog } from "./ConnectDialog";
import { DeviceIcon } from "./DeviceIcon";
import {
  EMPTY, KINDS, addDevice, addPort, connect, findDevice, newId, placeDevice, removeCable, removeDevice, type DeviceKind, type Diagram,
} from "./diagram";
import { bringIntoView, fitView, freeSpot, toMap, zoomAt, type Size, type View } from "./geometry";
import { record, redo, startHistory, undo } from "./history";
import { NetworkMap } from "./NetworkMap";
import { NetworksPanel } from "./NetworksPanel";
import { Panel, type Selection } from "./Panel";
import { PanelHeader } from "./PanelHeader";
import { fromFile, load, save, toFile } from "./storage";

const SHORT_LABEL: Record<DeviceKind, string> = {
  router: "Router",
  "managed-switch": "Managed switch",
  switch: "Switch",
  ap: "Access point",
  server: "Server",
  computer: "Computer",
};

// Each tab keeps the map on screen. VLANs and Checks open beside it.
type Tab = "map" | "networks" | "checks";

export default function App() {
  const [history, setHistory] = useState(() => startHistory<Diagram>(load()));
  const [tab, setTab] = useState<Tab>("map");
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const [picked, setPicked] = useState<Selection>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [linking, setLinking] = useState<[string, string] | null>(null);
  const size = useRef<Size>({ width: 0, height: 0 });
  const filePicker = useRef<HTMLInputElement>(null);
  const diagram = history.present;
  const checks = useMemo(() => checkDiagram(diagram), [diagram]);
  const problems = checks.filter((check) => check.level !== "note").length;

  useEffect(() => save(diagram), [diagram]);

  // Undo can take away what was selected.
  const exists = (s: Selection) => s && (s.type === "device" ? diagram.devices : diagram.cables).some((item) => item.id === s.id);
  const selection = exists(picked) ? picked : null;
  const connectFrom = connecting && findDevice(diagram, connecting) ? connecting : null;

  const change = (next: Diagram) => {
    setHistory((h) => record(h, next));
    setNotice("");
  };
  const select = (next: Selection) => {
    setPicked(next);
    setConnecting(null);
    setJustAdded(null);
    if (next) setTab("map");
    if (next?.type === "device") showDevice(diagram, next.id);
  };
  // Once the panel has opened and the map knows its new size.
  const showDevice = (d: Diagram, id: string) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const device = findDevice(d, id);
        if (device) setView((v) => bringIntoView(v, device, size.current));
      })
    );
  const openTab = (next: Tab) => {
    select(null);
    setTab(next);
  };
  const step = (move: typeof undo) => {
    setHistory((h) => move(h));
    setConnecting(null);
  };
  const onResize = useCallback((next: Size) => {
    // A drawing from last time starts out fitted to the screen.
    if (size.current.width === 0) setView(fitView(diagram.devices, next));
    size.current = next;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- only the first drawing matters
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
    const id = newId();
    const next = addDevice(diagram, kind, spot, id);
    change(next);
    select({ type: "device", id });
    // A phone's keyboard would cover the map, so only a mouse goes straight
    // to the name.
    if (matchMedia("(pointer: fine)").matches) setJustAdded(id);
    showDevice(next, id);
  }

  function show(check: Check) {
    if (check.on.type === "networks") return openTab("networks");
    select(check.on);
  }

  function saveFile() {
    const url = URL.createObjectURL(new Blob([toFile(diagram)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "network.json" }).click();
    URL.revokeObjectURL(url);
  }

  async function openFile(file: File) {
    const opened = fromFile(await file.text());
    if (!opened) return setNotice("That file isn't a network drawing from here.");
    change(opened);
    select(null);
    setView(fitView(opened.devices, size.current));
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

      <nav className="tabs" aria-label="Network Planner">
        {(
          [
            ["map", "Map"],
            ["networks", "VLANs"],
            ["checks", problems ? `Checks (${problems})` : "Checks"],
          ] as const
        ).map(([id, label]) => (
          <button type="button" key={id} className={id === "checks" && problems ? "has-problems" : undefined} aria-pressed={tab === id} onClick={() => openTab(id)}>
            {label}
          </button>
        ))}
        <span className="file-actions">
          <button type="button" onClick={() => filePicker.current!.click()}>
            Open
          </button>
          <button type="button" onClick={saveFile} disabled={diagram.devices.length === 0}>
            Save
          </button>
          <button
            type="button"
            disabled={diagram === EMPTY}
            onClick={() => {
              change(EMPTY);
              openTab("map");
              setView(fitView([], size.current));
              setNotice("Started over. Undo brings it back.");
            }}
          >
            Start over
          </button>
        </span>
        <input
          ref={filePicker}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // so the same file can be opened twice
            if (file) void openFile(file);
          }}
        />
      </nav>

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
            checks={checks}
            view={view}
            onView={setView}
            onResize={onResize}
            selection={selection}
            onSelect={select}
            connectFrom={connectFrom}
            onStartConnect={startConnect}
            onLink={(from, to) => setLinking([from, to])}
            onPlace={(id, box) => change(placeDevice(diagram, id, box))}
            onRemove={remove}
          />
          {diagram.devices.length === 0 && (
            <div className="empty">
              <p>Start with your router.</p>
              <p>Add your gear from the bar above, then connect it.</p>
            </div>
          )}
          <p className="hint" role="status">
            {connectFrom ? `Pick the device to connect to ${findDevice(diagram, connectFrom)!.name}.` : notice}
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
        {!connectFrom && tab === "map" && (
          <Panel
            diagram={diagram}
            checks={checks}
            selection={selection}
            justAdded={justAdded}
            onChange={change}
            onSelect={select}
            onStartConnect={startConnect}
            onRemove={remove}
            onLeave={focusMap}
            onOpenNetworks={() => openTab("networks")}
          />
        )}
        {!connectFrom && tab === "networks" && <NetworksPanel diagram={diagram} checks={checks} onChange={change} onClose={() => openTab("map")} />}
        {!connectFrom && tab === "checks" && (
          <aside className="panel" aria-label="Checks">
            <PanelHeader title="Checks" onClose={() => openTab("map")} />
            {checks.length === 0 ? (
              <p className="dim">Nothing disagrees. Anything you haven't set is left out, because it works the way it did out of the box.</p>
            ) : (
              <CheckList checks={checks} onShow={show} />
            )}
          </aside>
        )}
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
