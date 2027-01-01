import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Callout } from "./Callout";
import { CheckList } from "./CheckList";
import { checkDiagram, type Check } from "./checks";
import { ConnectDialog } from "./ConnectDialog";
import { DeviceIcon } from "./DeviceIcon";
import {
  EMPTY, KINDS, addDevice, addPort, connect, editNetwork, findDevice, isHost, moveDevice, newId, placeDevice, removeCable, runsOn,
  setHost, type DeviceKind, type Diagram,
} from "./diagram";
import { checkKey, lostVlans, newProblems } from "./effects";
import { bringIntoView, fitView, freeSpot, toMap, zoomAt, type Size, type View } from "./geometry";
import { record, redo, startHistory, undo } from "./history";
import { layOut, removeAndKeepGuests, takeOut } from "./layout";
import { NetworkMap } from "./NetworkMap";
import { NetworksPanel } from "./NetworksPanel";
import { Panel, type Selection } from "./Panel";
import { PanelHeader } from "./PanelHeader";
import { download, pictureBox, toPng, toSvg } from "./picture";
import { SaveDialog, type SaveAs } from "./SaveDialog";
import { fromFile, load, save, toFile } from "./storage";
import { SubnetCalculator, type CalculatorFor } from "./SubnetCalculator";
import { TablesPage } from "./TablesPage";

const SHORT_LABEL: Record<DeviceKind, string> = {
  router: "Router",
  "managed-switch": "Managed switch",
  switch: "Switch",
  ap: "Access point",
  server: "Server",
  computer: "Computer",
  guest: "VM or container",
};

// VLANs and Checks open beside the map. Tables need the whole width.
type Tab = "map" | "networks" | "checks" | "tables";

// Both planners share an address once they're live.
const RACK_PLANNER = import.meta.env.DEV ? "https://planner.leftfootlabs.com" : "/";

// What floats over the map, pointing at the field it's about.
type Bubble = { at: number } & ({ type: "alert"; problems: Check[]; lost: string[] } | { type: "calculator"; subject: CalculatorFor });

export default function App() {
  const [history, setHistory] = useState(() => startHistory<Diagram>(load()));
  const [tab, setTab] = useState<Tab>("map");
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [saving, setSaving] = useState(false);
  const lastField = useRef<Element | null>(null);
  const mapArea = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const [picked, setPicked] = useState<Selection>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [linking, setLinking] = useState<[string, string] | null>(null);
  const size = useRef<Size>({ width: 0, height: 0 });
  const filePicker = useRef<HTMLInputElement>(null);
  const diagram = history.present;
  const checks = useMemo(() => checkDiagram(diagram), [diagram]);
  const problemCount = checks.filter((check) => check.level !== "note").length;

  useEffect(() => save(diagram), [diagram]);

  // Undo can take away what was selected.
  const exists = (s: Selection) => s && (s.type === "device" ? diagram.devices : diagram.cables).some((item) => item.id === s.id);
  const selection = exists(picked) ? picked : null;
  const connectFrom = connecting && findDevice(diagram, connecting) ? connecting : null;

  const change = (next: Diagram) => {
    setHistory((h) => record(h, next));
    setNotice("");
  };

  const fieldHeight = () => {
    const area = mapArea.current!.getBoundingClientRect();
    const field = lastField.current?.isConnected ? lastField.current.getBoundingClientRect() : area;
    return field.top + field.height / 2 - area.top;
  };

  // A change to a setting, rather than to the drawing. If it breaks something,
  // that gets said right away.
  const edit = (next: Diagram) => {
    const problemsNow = checkDiagram(next);
    const problems = newProblems(checks, problemsNow);
    const lost = lostVlans(diagram, next);
    change(next);
    if (problems.length > 0 || lost.length > 0) return setBubble({ type: "alert", problems, lost, at: fieldHeight() });
    // What's been fixed since goes away by itself.
    const left = new Set(problemsNow.map(checkKey));
    setBubble((now) => {
      if (now?.type !== "alert") return now;
      const still = now.problems.filter((check) => left.has(checkKey(check)));
      return still.length > 0 ? { ...now, problems: still, lost: [] } : null;
    });
  };
  const select = (next: Selection) => {
    setBubble(null);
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
        const device = layOut(d).find((placed) => placed.id === id);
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
    setBubble(null);
    setNotice("");
  };
  const onResize = useCallback((next: Size) => {
    // A drawing from last time starts out fitted to the screen.
    if (size.current.width === 0) setView(fitView(layOut(diagram), next));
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
    change(target.type === "device" ? removeAndKeepGuests(diagram, target.id) : removeCable(diagram, target.id));
    setBubble(null);
    setNotice(`${target.type === "device" ? `${findDevice(diagram, target.id)?.name} is gone` : "Disconnected"}. Undo brings it back.`);
    focusMap();
  }

  function add(kind: DeviceKind) {
    const { width, height } = size.current;
    const spot = freeSpot(layOut(diagram), toMap(view, { x: width / 2, y: height / 2 }));
    const id = newId();
    // A virtual machine goes straight into the server that's selected, or the
    // one holding whatever is.
    const current = kind === "guest" && selection?.type === "device" ? findDevice(diagram, selection.id) : undefined;
    const host = current && (isHost(current) ? current.id : current.hostId);
    const added = addDevice(diagram, kind, spot, id);
    const next = host ? setHost(added, id, host) : added;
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

  // Beside its old host, and clear of everything else.
  function moveOut(id: string) {
    const host = layOut(diagram).find((device) => device.id === findDevice(diagram, id)?.hostId);
    if (!host) return;
    edit(takeOut(diagram, id, freeSpot(layOut(diagram), { x: host.x + host.width + 130, y: host.y + 40 })));
  }

  function link(from: string, to: string) {
    if (!runsOn(diagram, from, to)) return setLinking([from, to]);
    setConnecting(null);
    setNotice("One of those runs inside the other, so they don't need a cable.");
  }

  function useSubnet(subject: CalculatorFor, cidr: string, gateway: string) {
    setBubble(null);
    edit(subject === "wan" ? { ...diagram, wanCidr: cidr } : editNetwork(diagram, subject, { cidr, gateway }));
  }

  function saveAs(as: SaveAs) {
    setSaving(false);
    if (as === "file") return download(new Blob([toFile(diagram)], { type: "application/json" }), "network.json");
    // Nothing should look selected in the picture, so this waits for the map
    // to be drawn again without it.
    select(null);
    requestAnimationFrame(() =>
      requestAnimationFrame(async () => {
        const box = pictureBox(layOut(diagram));
        const svg = toSvg(document.querySelector<SVGGElement>("#drawing")!, box);
        if (as === "svg") return download(new Blob([svg], { type: "image/svg+xml" }), "network.svg");
        try {
          download(await toPng(svg, box), "network.png");
        } catch {
          setNotice("This browser couldn't make the PNG. The SVG should work.");
        }
      })
    );
  }

  async function openFile(file: File) {
    const opened = fromFile(await file.text());
    if (!opened) return setNotice("That file isn't a network drawing from here.");
    change(opened);
    select(null);
    setView(fitView(layOut(opened), size.current));
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement && e.target.type !== "checkbox";
      if (typing || linking || saving) return;
      if (e.key === "Escape") {
        if (connecting) setConnecting(null);
        else if (bubble) setBubble(null);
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
        <a className="brand" href="https://leftfootlabs.com">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
          leftfootLabs
        </a>
        <nav aria-label="Tools">
          <a href={RACK_PLANNER}>Rack</a>
          <a href="./" aria-current="page">
            Network
          </a>
        </nav>
      </header>

      <h1 className="sr-only">Network Planner</h1>
      <nav className="tabs" aria-label="Network Planner">
        {(
          [
            ["map", "Map"],
            ["networks", "VLANs"],
            ["checks", problemCount ? `Checks (${problemCount})` : "Checks"],
            ["tables", "Tables"],
          ] as const
        ).map(([id, label]) => (
          <button type="button" key={id} className={id === "checks" && problemCount ? "has-problems" : undefined} aria-pressed={tab === id} onClick={() => openTab(id)}>
            {label}
          </button>
        ))}
        <span className="file-actions">
          <button type="button" onClick={() => filePicker.current!.click()}>
            Open
          </button>
          <button type="button" onClick={() => setSaving(true)} disabled={diagram.devices.length === 0}>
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

      {tab === "tables" && <TablesPage diagram={diagram} />}

      <div hidden={tab === "tables"} className="add-bar" role="group" aria-label="Add a device">
        {(Object.keys(KINDS) as DeviceKind[]).map((kind) => (
          <button type="button" key={kind} aria-label={`Add ${KINDS[kind].label.toLowerCase()}`} onClick={() => add(kind)}>
            <DeviceIcon kind={kind} size={20} />
            {SHORT_LABEL[kind]}
          </button>
        ))}
      </div>

      <main
        className="workspace"
        hidden={tab === "tables"}
        onFocus={(e) => {
          // What a bubble would point at.
          if (e.target.closest(".panel")) lastField.current = e.target;
        }}
      >
        <div className="map-area" ref={mapArea}>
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
            onLink={link}
            onMove={(id, to) => change(moveDevice(diagram, id, to))}
            onResizeDevice={(id, { x, y, width, height }) => change(placeDevice(diagram, id, { x, y, width, height }))}
            onPutIn={(id, hostId) => change(setHost(diagram, id, hostId))}
            onTakeOut={(id, to) => change(takeOut(diagram, id, to))}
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
            <button type="button" onClick={() => setView(fitView(layOut(diagram), size.current))}>
              Fit
            </button>
          </div>
          {bubble?.type === "alert" && (
            <Callout title={bubble.problems.length > 0 ? "That causes a problem" : "Here's what that did"} tone="alert" at={bubble.at} onClose={() => setBubble(null)}>
              {bubble.problems.map((check) => (
                <p key={checkKey(check)}>
                  <strong>{check.title}</strong>
                  {check.message}
                </p>
              ))}
              {bubble.lost.map((message) => (
                <p key={message}>{message}</p>
              ))}
              <div className="callout-actions">
                <button type="button" onClick={() => step(undo)}>
                  Undo that
                </button>
                {bubble.problems.length > 0 && (
                  <button type="button" className="plain" onClick={() => (bubble.problems.length === 1 ? show(bubble.problems[0]) : openTab("checks"))}>
                    {bubble.problems.length === 1 ? "Go to it" : "See them all"}
                  </button>
                )}
              </div>
            </Callout>
          )}
          {bubble?.type === "calculator" && (
            <Callout title="Subnet calculator" tone="tool" at={bubble.at} onClose={() => setBubble(null)}>
              <SubnetCalculator
                key={bubble.subject}
                diagram={diagram}
                subject={bubble.subject}
                onUse={(cidr, gateway) => useSubnet(bubble.subject, cidr, gateway)}
              />
            </Callout>
          )}
        </div>
        {!connectFrom && tab === "map" && (
          <Panel
            diagram={diagram}
            checks={checks}
            selection={selection}
            justAdded={justAdded}
            onChange={edit}
            onSelect={select}
            onStartConnect={startConnect}
            onRemove={remove}
            onLeave={focusMap}
            onOpenNetworks={() => openTab("networks")}
            onTakeOut={moveOut}
          />
        )}
        {!connectFrom && tab === "networks" && (
          <NetworksPanel
            diagram={diagram}
            checks={checks}
            onChange={edit}
            onClose={() => openTab("map")}
            onCalculate={(subject) => setBubble({ type: "calculator", subject, at: fieldHeight() })}
          />
        )}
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

      {saving && <SaveDialog onSave={saveAs} onClose={() => setSaving(false)} />}
      {linking && (
        <ConnectDialog
          diagram={diagram}
          deviceIds={linking}
          onAddPort={(id) => change(addPort(diagram, id))}
          onCancel={endLink}
          onConnect={(a, b) => {
            endLink();
            edit(connect(diagram, a, b));
          }}
        />
      )}
    </div>
  );
}
