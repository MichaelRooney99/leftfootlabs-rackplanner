import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useBuildSelection, useCablingSelection, useShelfSelection } from "./lib/buildSelection";
import { powerSummary, type PowerSummary } from "./lib/power";
import { filamentSummary, type FilamentSummary } from "./lib/filament";
import { loadSavedRack, type SavedRack } from "./lib/savedRack";
import { Filament } from "./pages/Filament";
import { Library } from "./pages/Library";
import { Power } from "./pages/Power";
import { RackBuilder } from "./pages/RackBuilder";
import { SharedLayoutView } from "./pages/SharedLayoutView";

type View = "build" | "catalog" | "power" | "filament" | "shared";

// A shared-layout link is just ?layout=<id> — read once on load to pick
// the initial view, not a real router. Switching to Build/Catalog after
// landing on a shared link just changes local state; it doesn't need to
// touch the URL, since there's nothing else in this app the URL needs to
// address yet.
function sharedLayoutIdFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get("layout");
}

function scrollToTop() {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
}

export default function App() {
  const [sharedId] = useState<string | null>(sharedLayoutIdFromUrl);
  const [view, setView] = useState<View>(sharedId ? "shared" : "build");
  const buildSelection = useBuildSelection();
  const shelfSelection = useShelfSelection();
  const cablingSelection = useCablingSelection();
  // The rack lives in RackBuilder, which reports its power draw here so
  // the Power page can show it.
  const [power, setPower] = useState<PowerSummary>(() => powerSummary([], new Map()));

  const [filament, setFilament] = useState<FilamentSummary>(() => filamentSummary([], new Set()));
  const [printed, setPrinted] = useState<ReadonlySet<string>>(() => new Set(loadSavedRack().printed));
  // Only marks for parts still in the rack are kept, so old ones don't pile up.
  const togglePrinted = (key: string) =>
    setPrinted((current) => new Set(filament.parts.map((p) => p.key).filter((k) => (k === key ? !current.has(k) : current.has(k)))));

  // Each page keeps its own scroll position. They share one window, and with
  // the nav always in reach, switching from halfway down one page would
  // otherwise land halfway down the next.
  const scrollPositions = useRef<Partial<Record<View, number>>>({});
  const showView = useCallback(
    (next: View) => {
      // Pressing the page you're already on goes back to its top.
      if (next === view) {
        scrollToTop();
        return;
      }
      scrollPositions.current[view] = window.scrollY;
      setView(next);
    },
    [view]
  );
  useLayoutEffect(() => {
    // In braces so nothing is returned: newer browsers return a promise
    // from scrollTo, and React would try to run it as the effect's cleanup.
    window.scrollTo(0, scrollPositions.current[view] ?? 0);
  }, [view]);

  // "Top" shows in the nav once there's a good way to scroll back.
  const [scrolledDown, setScrolledDown] = useState(false);
  useEffect(() => {
    const check = () => setScrolledDown(window.scrollY > window.innerHeight * 0.75);
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  // Switches page and moves focus to its nav button. For links inside a
  // page: the one just pressed is about to be hidden, which would
  // otherwise drop keyboard focus.
  const openView = (next: View) => {
    showView(next);
    document.getElementById(`view-${next}`)?.focus({ preventScroll: true });
  };

  // A shared layout's copy on its way to the Build page.
  const [incoming, setIncoming] = useState<SavedRack | null>(null);
  const editCopy = (copy: SavedRack | null) => {
    setIncoming(copy);
    // From here on it's their own rack, so a refresh should open that and not
    // the shared layout again.
    window.history.replaceState(null, "", window.location.pathname);
    scrollPositions.current.build = 0;
    openView("build");
  };

  return (
    <>
      <header className="tools-bar">
        <a className="brand" href="https://leftfootlabs.com">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
          leftfootLabs
        </a>
        <nav aria-label="Tools">
          <a href="/" aria-current="page">
            Rack
          </a>
          <a href="/network/">Network</a>
        </nav>
      </header>
      <div className="page">
        <nav className="view-nav" aria-label="Rack Planner">
          <button type="button" id="view-build" className={view === "build" ? "active" : ""} onClick={() => showView("build")}>
            Build
          </button>
          <button type="button" id="view-catalog" className={view === "catalog" ? "active" : ""} onClick={() => showView("catalog")}>
            Catalog
          </button>
          <button type="button" id="view-power" className={view === "power" ? "active" : ""} onClick={() => showView("power")}>
            Power
          </button>
          <button type="button" id="view-filament" className={view === "filament" ? "active" : ""} onClick={() => showView("filament")}>
            Filament
          </button>
          {sharedId && (
            <button type="button" id="view-shared" className={view === "shared" ? "active" : ""} onClick={() => showView("shared")}>
              Shared<span className="view-nav-long"> layout</span>
            </button>
          )}
          {scrolledDown && (
            <button
              type="button"
              className="view-nav-top"
              onClick={() => {
                // This button goes away at the top, so focus moves to the page's own.
                document.getElementById(`view-${view}`)?.focus({ preventScroll: true });
                scrollToTop();
              }}
            >
              <span aria-hidden="true">
                ↑<span className="view-nav-long"> Top</span>
              </span>
              <span className="sr-only">Top of page</span>
            </button>
          )}
        </nav>
        {/* Build and Catalog both stay mounted and are hidden when not in
            view, so switching to the Catalog to pick more devices doesn't
            throw away the rack being built. */}
        <div hidden={view !== "build"}>
          <RackBuilder
            selectedDeviceIds={buildSelection.selected}
            savedShelfIds={shelfSelection.saved}
            savedCablingIds={cablingSelection.saved}
            onOpenCatalog={() => showView("catalog")}
            onPowerChange={setPower}
            onOpenPower={() => openView("power")}
            onFilamentChange={setFilament}
            onOpenFilament={() => openView("filament")}
            printed={printed}
            onPrintedChange={setPrinted}
            incoming={incoming}
            onIncomingTaken={() => setIncoming(null)}
            active={view === "build"}
          />
        </div>
        <div hidden={view !== "catalog"}>
          <Library
            selectedDeviceIds={buildSelection.selected}
            onToggleDevice={buildSelection.toggle}
            onClearDevices={buildSelection.clear}
            clearedDeviceIds={buildSelection.cleared}
            onUndoClearDevices={buildSelection.undoClear}
            savedShelfIds={shelfSelection.saved}
            onToggleShelf={shelfSelection.toggle}
            savedCablingIds={cablingSelection.saved}
            onToggleCabling={cablingSelection.toggle}
          />
        </div>
        {view === "power" && <Power summary={power} onOpenBuild={() => openView("build")} />}
        {view === "filament" && (
          <Filament summary={filament} printed={printed} onTogglePrinted={togglePrinted} onOpenBuild={() => openView("build")} />
        )}
        {view === "shared" && sharedId && <SharedLayoutView layoutId={sharedId} onEditCopy={editCopy} />}
      </div>
    </>
  );
}
