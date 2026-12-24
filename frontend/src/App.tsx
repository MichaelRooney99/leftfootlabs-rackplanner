import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useBuildSelection, useShelfSelection } from "./lib/buildSelection";
import { powerSummary, type PowerSummary } from "./lib/power";
import { Library } from "./pages/Library";
import { Power } from "./pages/Power";
import { RackBuilder } from "./pages/RackBuilder";
import { SharedLayoutView } from "./pages/SharedLayoutView";

type View = "build" | "catalog" | "power" | "shared";

// A shared-layout link is just ?layout=<id> — read once on load to pick
// the initial view, not a real router. Switching to Build/Catalog after
// landing on a shared link just changes local state; it doesn't need to
// touch the URL, since there's nothing else in this app the URL needs to
// address yet.
function sharedLayoutIdFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get("layout");
}

export default function App() {
  const [sharedId] = useState<string | null>(sharedLayoutIdFromUrl);
  const [view, setView] = useState<View>(sharedId ? "shared" : "build");
  const buildSelection = useBuildSelection();
  const shelfSelection = useShelfSelection();
  // The rack lives in RackBuilder, which reports its power draw here so
  // the Power page can show it.
  const [power, setPower] = useState<PowerSummary>(() => powerSummary([], new Map()));

  // Each page keeps its own scroll position. They share one window, and with
  // the nav always in reach, switching from halfway down one page would
  // otherwise land halfway down the next.
  const scrollPositions = useRef<Partial<Record<View, number>>>({});
  const showView = useCallback(
    (next: View) => {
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

  // Switches page and moves focus to its nav button. For links inside a
  // page: the one just pressed is about to be hidden, which would
  // otherwise drop keyboard focus.
  const openView = (next: View) => {
    showView(next);
    document.getElementById(`view-${next}`)?.focus({ preventScroll: true });
  };

  return (
    <>
      <nav className="view-nav">
        <button type="button" id="view-build" className={view === "build" ? "active" : ""} onClick={() => showView("build")}>
          Build
        </button>
        <button type="button" id="view-catalog" className={view === "catalog" ? "active" : ""} onClick={() => showView("catalog")}>
          Catalog
        </button>
        <button type="button" id="view-power" className={view === "power" ? "active" : ""} onClick={() => showView("power")}>
          Power
        </button>
        {sharedId && (
          <button type="button" className={view === "shared" ? "active" : ""} onClick={() => showView("shared")}>
            Shared layout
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
          onOpenCatalog={() => showView("catalog")}
          onPowerChange={setPower}
          onOpenPower={() => openView("power")}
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
        />
      </div>
      {view === "power" && <Power summary={power} onOpenBuild={() => openView("build")} />}
      {view === "shared" && sharedId && <SharedLayoutView layoutId={sharedId} />}
    </>
  );
}
