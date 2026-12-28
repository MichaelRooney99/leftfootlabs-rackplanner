import { useEffect, useMemo, useRef, useState } from "react";
import {
  createLayout,
  fetchDevices,
  fetchKeystones,
  fetchRackProfile,
  fetchShelves,
  LayoutValidationError,
  type Device,
  type Keystone,
  type PlacedShelf,
  type RackProfile,
  type Shelf,
  type ValidationResult,
} from "../lib/api";
import { canPlaceAt } from "../lib/placement";
import { firstCleanSpot, previewDrop, type DropPreview, type DropPreviewInput } from "../lib/dropPreview";
import { validateLayoutClient } from "../lib/validate";
import { printListFor, type PrintLine } from "../lib/printList";
import { CABLE_ALLOWANCE_MM, faceWidthOf, needsMountingGrid, shelfHasMountingGrid } from "../lib/boardFootprint";
import { movePlacedItem, removePlacedItem, type PlacedItemRef } from "../lib/shelfEdits";
import { initialCursor, moveCursor, type CursorKey, type PlacementCursor } from "../lib/placementCursor";
import { edgeMarginFor } from "../lib/faceGaps";
import { FACEPLATE_HEIGHT, isPanel, TRAY_HEIGHT, trayDepthOf } from "../lib/trayFit";
import { placedCarrierPlates, type PlacedCarrierPlate } from "../lib/carrierPlateFit";
import { componentDescription, driveSpec } from "../lib/components";
import { placedDrivePlates, type PlacedDrivePlates } from "../lib/drives";
import { isFan } from "../lib/fan";
import { isCableClip, type KeystoneOpening } from "../lib/cableClip";
import { cableWindowKind, isCableWindow } from "../lib/cableWindow";
import { EXAMPLE_RACK } from "../lib/exampleRack";
import { cablingDescription, isKeystoneJack } from "../lib/cabling";
import { CopyLink } from "../components/CopyLink";
import { isKeystoneBlank } from "../lib/keystoneBlank";
import { PartsLicense } from "../components/PartsLicense";
import { CategorySwatch, categoryColorClass, type ColorKey } from "../components/CategorySwatch";
import { offeredCablingIds, offeredShelfIds } from "../lib/buildSelection";
import { formatWatts, powerSummary, type PowerSummary } from "../lib/power";
import { filamentParts, filamentSummary, type FilamentSummary } from "../lib/filament";
import { usePlateEstimates } from "../lib/usePlateEstimates";
import { PrintTime } from "../components/PrintTime";
import { knownPartsOnly, loadSavedRack, RACK_SIZE_OPTIONS, sameRack, saveRack, type SavedRack } from "../lib/savedRack";
import { lazy, Suspense } from "react";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";

// Lazy-loaded, not a static import — this component alone pulls in
// three.js, and pairs with the dynamic import()s in
// handleGenerateFaceplate below for the JSCAD generation code. A real
// production build confirmed why this matters: the main bundle went
// from ~164KB to 823KB (227KB gzipped) with these bundled statically —
// most people visiting this page never touch the faceplate feature and
// shouldn't have to download three.js and JSCAD to see the rack builder
// at all.
const FaceplatePreview = lazy(() =>
  import("../components/FaceplatePreview").then((m) => ({ default: m.FaceplatePreview }))
);

// Drops and clicks snap to 0.5mm. It was 2mm, but a real layout — an
// M920q beside a stacked keystone pair on the 208mm tray face — fits with
// zero slack (2.5 + 16 + 8 + 179 + 2.5 = 208), and only lands exactly on
// a 0.5mm grid. Arrow keys still move 2mm (Shift 10mm).
const HORIZONTAL_GRID_MM = 0.5;
const PX_PER_MM = 2; // real to-scale rendering: 1mm = 2px

// Only tracks shelf selection for vertical rack placement. Devices and
// keystones have their own pick-up state (`held`, below), since they
// can be placed by drag OR by click/keyboard.
type Selection = { type: "shelf"; id: string } | null;

// What's actually being dragged, read out of the native HTML5 drag
// event's dataTransfer payload — real browser drag-and-drop, not a
// library, per the same "don't reach for a dependency before it's
// justified" call already made for the main rack elevation.
//
// `from` is set when the item is already on a shelf (a move), absent when
// it's coming from the parts list (a new placement). `grabOffsetMm` is how
// far into the item the cursor grabbed it, so a moved item stays under the
// cursor where it was picked up instead of jumping its left edge to the
// cursor — 0 for new parts, which have always dropped left-edge-at-cursor.
type DragPayload = {
  kind: "device" | "keystone";
  id: string;
  from?: PlacedItemRef;
  grabOffsetMm: number;
};

// Which shelf face the cursor is over mid-drag, and what would happen if
// it were released right there — drives the ghost highlight.
type DropTarget = { startU: number; preview: DropPreview; widthMm: number | null };

type SaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "saved"; id: string }
  | { status: "rejected"; validation: ValidationResult }
  | { status: "error"; message: string };

// Real outcome of a generation attempt, not just a boolean — "ready"
// needs the real geometry to preview and download, "blocked" needs a
// real reason (either the layout fails validation, or this specific
// shelf has no real usableWidthMm to generate from).
type GenerationState =
  | { status: "idle" }
  | { status: "blocked"; startU: number; reason: string }
  | { status: "ready"; startU: number; geometry: Geom3; clips: KeystoneOpening[]; blanks: KeystoneOpening[]; carrierPlates: PlacedCarrierPlate[]; drivePlates: PlacedDrivePlates[] };

interface RackBuilderProps {
  // Devices picked in the Catalog. Only these are offered for placement;
  // anything already placed keeps rendering even if it's later unpicked.
  selectedDeviceIds: Set<string>;
  // Shelves picked in the Catalog, or null if none yet (then the standard
  // ones — the leftfootLabs trays — are offered). Same rule as devices:
  // a placed shelf keeps rendering even if it's later unpicked or retired.
  savedShelfIds: Set<string> | null;
  // Cabling parts picked in the Catalog, or null if none yet (then the jacks).
  savedCablingIds: Set<string> | null;
  onOpenCatalog: () => void;
  // Told whenever what's placed changes the rack's power draw, so the
  // Power page can show the breakdown.
  onPowerChange: (summary: PowerSummary) => void;
  onOpenPower: () => void;
  // The same for the Filament page. What's marked as already printed belongs
  // to the rack, so it's saved and cleared with it, but that page changes it.
  onFilamentChange: (summary: FilamentSummary) => void;
  onOpenFilament: () => void;
  printed: ReadonlySet<string>;
  onPrintedChange: (printed: ReadonlySet<string>) => void;
  // A shared layout's copy, to take over as the rack being built.
  incoming: SavedRack | null;
  onIncomingTaken: () => void;
  // False while another page is in view. The page stays mounted (so the
  // build survives), but nothing it holds should keep reacting to keys.
  active: boolean;
}

export function RackBuilder({
  selectedDeviceIds,
  savedShelfIds,
  savedCablingIds,
  onOpenCatalog,
  onPowerChange,
  onOpenPower,
  onFilamentChange,
  onOpenFilament,
  printed,
  onPrintedChange,
  incoming,
  onIncomingTaken,
  active,
}: RackBuilderProps) {
  const [shelves, setShelves] = useState<Shelf[] | null>(null);
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [keystones, setKeystones] = useState<Keystone[] | null>(null);
  const [rackProfile, setRackProfile] = useState<RackProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Picks up where the last visit left off (see lib/savedRack.ts).
  const [restored] = useState(loadSavedRack);
  const [rackSizeU, setRackSizeU] = useState<number>(restored.rackSizeU);
  const [placedShelves, setPlacedShelves] = useState<PlacedShelf[]>(restored.placedShelves);
  // The rack that "Clear rack" or a shared layout's copy took the place of,
  // and what it left there. It can come back until that's changed.
  const [replaced, setReplaced] = useState<{ was: SavedRack; now: SavedRack } | null>(null);
  // The welcome, for someone who arrives with an empty rack. It stays put
  // while they place their first parts (the page would jump under them
  // otherwise) and goes once a whole rack is loaded, or on the next visit.
  const [welcome, setWelcome] = useState(restored.placedShelves.length === 0);
  const [selection, setSelection] = useState<Selection>(null);
  const [layoutName, setLayoutName] = useState(restored.name);
  const [saveState, setSaveState] = useState<SaveState>({ status: "idle" });
  const [generationState, setGenerationState] = useState<GenerationState>({ status: "idle" });
  const [previewCollapsed, setPreviewCollapsed] = useState(false);
  // Held in state, not read from dataTransfer during dragover: browsers
  // only expose dataTransfer's contents on drop (its "protected mode"),
  // so dragover can see THAT something is being dragged, not WHAT.
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  // The non-drag way to place and move: an item "held" after a click or
  // Enter, and the cursor aiming it (see lib/placementCursor.ts). Same
  // payload shape as a drag, so both paths end in the same placement code.
  const [held, setHeld] = useState<DragPayload | null>(null);
  const [cursor, setCursor] = useState<PlacementCursor | null>(null);
  // Set when a new part was picked up and no placed shelf has room for it.
  const [noRoom, setNoRoom] = useState(false);
  // Text for the screen-reader live region — what a sighted user gets
  // from the outline and the hint line, said out loud.
  const [announcement, setAnnouncement] = useState("");
  // Whatever had focus when an item was picked up, so focus can go back
  // there afterward — a keyboard user can place three keystones in a row
  // without tabbing back to the parts list each time.
  const pickedUpFromRef = useRef<HTMLElement | null>(null);
  // After an item is deleted from the keyboard, the shelf (by U) whose
  // remaining items should get focus — the deleted element is gone, and
  // focus shouldn't fall back to the top of the page.
  const [focusAfterDeleteU, setFocusAfterDeleteU] = useState<number | null>(null);
  const faceplatePanelRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    saveRack({ rackSizeU, name: layoutName, placedShelves, printed: [...printed] });
  }, [rackSizeU, layoutName, placedShelves, printed]);

  // Undoing would throw away anything changed since, so the offer ends there.
  useEffect(() => {
    setReplaced((current) => (current && sameRack(current.now, { ...current.now, rackSizeU, placedShelves }) ? current : null));
  }, [rackSizeU, placedShelves]);

  useEffect(() => {
    if (!incoming) return;
    onIncomingTaken();
    loadRack(incoming, "Copied to your Build page.");
    // Only a new copy should do this, not a change to the rack it reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming]);

  // Any change to the layout makes an already-generated faceplate stale —
  // without this, you could generate, drag in another keystone, and still
  // download the old STL with no hint that it no longer matches the rack.
  // Clearing it is the honest option: one click regenerates it.
  useEffect(() => {
    setGenerationState({ status: "idle" });
  }, [placedShelves]);

  // The result panel sits under the rack in the workspace column; on a
  // tall rack it can land below the fold, so bring it into view once
  // there's something to look at. "nearest" means no jump at all when
  // it's already visible.
  useEffect(() => {
    if (generationState.status !== "idle") {
      faceplatePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [generationState]);

  useEffect(() => {
    Promise.all([fetchShelves(), fetchDevices(), fetchKeystones(), fetchRackProfile()])
      .then(([shelfData, deviceData, keystoneData, rackProfileData]) => {
        setShelves(shelfData);
        setDevices(deviceData);
        setKeystones(keystoneData);
        setRackProfile(rackProfileData);
        setPlacedShelves((current) => knownPartsOnly(current, shelfData, deviceData, keystoneData));
      })
      .catch((err) => setError(err.message));
  }, []);

  // The shelves the picker offers: picked in the Catalog, never retired.
  const offeredShelves = useMemo(() => {
    if (!shelves) return [];
    const ids = offeredShelfIds(savedShelfIds, shelves);
    return shelves.filter((s) => ids.has(s.id));
  }, [shelves, savedShelfIds]);

  const shelvesById = useMemo(() => {
    const map = new Map<string, Shelf>();
    for (const s of shelves ?? []) map.set(s.id, s);
    return map;
  }, [shelves]);

  const devicesById = useMemo(() => {
    const map = new Map<string, Device>();
    for (const d of devices ?? []) map.set(d.id, d);
    return map;
  }, [devices]);

  const power = useMemo(() => powerSummary(placedShelves, devicesById), [placedShelves, devicesById]);
  useEffect(() => onPowerChange(power), [power, onPowerChange]);

  const pickableDevices = useMemo(
    () => (devices ?? []).filter((d) => !d.isKitItem && selectedDeviceIds.has(d.id)),
    [devices, selectedDeviceIds]
  );

  const pickableKeystones = useMemo(() => {
    const ids = offeredCablingIds(savedCablingIds, keystones ?? []);
    return (keystones ?? []).filter((k) => ids.has(k.id));
  }, [keystones, savedCablingIds]);

  // Drives and fans are listed together, apart from the devices and cabling
  // they're placed like.
  const pickableComponents = useMemo(
    () => [
      ...pickableDevices
        .filter((d) => d.category === "component")
        .map((d) => ({ kind: "device" as const, id: d.id, name: d.name, spec: `${faceWidthOf(d)}mm on the face · ${driveSpec(d.id)} · ${d.weightKg}kg · ${d.wattage}W` })),
      ...pickableKeystones.filter((k) => isFan(k.id)).map((k) => ({ kind: "keystone" as const, id: k.id, name: k.name, spec: `${k.widthMm}mm on the face · panel only` })),
    ],
    [pickableDevices, pickableKeystones]
  );
  const plainDevices = pickableDevices.filter((d) => d.category !== "component");
  const pickableCabling = pickableKeystones.filter((k) => !isFan(k.id));

  const keystonesById = useMemo(() => {
    const map = new Map<string, Keystone>();
    for (const k of keystones ?? []) map.set(k.id, k);
    return map;
  }, [keystones]);

  const plateEstimates = usePlateEstimates(placedShelves, shelvesById, devicesById, keystonesById);
  const filament = useMemo(
    () => filamentSummary(filamentParts(placedShelves, devicesById, keystonesById, plateEstimates), printed),
    [placedShelves, devicesById, keystonesById, plateEstimates, printed]
  );
  useEffect(() => onFilamentChange(filament), [filament, onFilamentChange]);

  const validation = useMemo(() => {
    if (!rackProfile) return null;
    return validateLayoutClient(rackSizeU, placedShelves, shelvesById, devicesById, keystonesById, rackProfile);
  }, [rackSizeU, placedShelves, shelvesById, devicesById, keystonesById, rackProfile]);

  // The width a shelf's face is drawn at: the measured usable width when
  // known, otherwise the shelf's full width as a labeled stand-in.
  function faceWidthFor(shelf: Shelf | undefined): number {
    return shelf?.usableWidthMm ?? shelf?.widthMm ?? 254;
  }

  const cursorShelves = useMemo(
    () =>
      placedShelves.map((p) => ({ startU: p.startU, faceWidthMm: faceWidthFor(shelvesById.get(p.shelfId)) })),
    [placedShelves, shelvesById]
  );

  function selectShelf(id: string) {
    setSelection((current) => (current?.type === "shelf" && current.id === id ? null : { type: "shelf", id }));
  }

  function handleRackSizeChange(newSize: number) {
    const highestOccupiedU = placedShelves.reduce((max, p) => {
      const shelf = shelvesById.get(p.shelfId);
      const endU = shelf ? p.startU + shelf.uHeight - 1 : p.startU;
      return Math.max(max, endU);
    }, 0);
    if (newSize < highestOccupiedU) {
      setError(`Can't shrink to ${newSize}U — a placed shelf already occupies U${highestOccupiedU}. Remove it first.`);
      return;
    }
    setError(null);
    setRackSizeU(newSize);
  }

  function showRack(rack: SavedRack) {
    dropHeld(null);
    setSelection(null);
    setRackSizeU(rack.rackSizeU);
    setPlacedShelves(rack.placedShelves);
    setLayoutName(rack.name);
    onPrintedChange(new Set(rack.printed));
    setSaveState({ status: "idle" });
    setError(null);
  }

  // Puts another rack in this one's place, with a way back unless this one
  // was empty.
  function replaceRack(next: SavedRack, said: string) {
    const was: SavedRack = { rackSizeU, name: layoutName, placedShelves, printed: [...printed] };
    setReplaced(placedShelves.length > 0 ? { was, now: next } : null);
    showRack(next);
    setAnnouncement(said);
  }

  // A whole rack from somewhere else: a shared layout's copy, or the example.
  // Parts the catalog no longer has are left out. If it hasn't loaded yet,
  // that happens when it does.
  function loadRack(rack: SavedRack, said: string) {
    const known = shelves && devices && keystones ? knownPartsOnly(rack.placedShelves, shelves, devices, keystones) : rack.placedShelves;
    replaceRack({ ...rack, placedShelves: known }, said);
    setWelcome(false);
  }

  function loadExample() {
    loadRack(EXAMPLE_RACK, "Example rack loaded.");
    headingRef.current?.focus(); // its button is about to go away
  }

  const clearRack = () => replaceRack({ rackSizeU, name: "", placedShelves: [], printed: [] }, "Rack cleared.");

  function undoReplace() {
    if (!replaced) return;
    showRack(replaced.was);
    setReplaced(null);
    setAnnouncement("Rack brought back.");
  }

  function placeSelectedShelfAt(startU: number) {
    if (selection?.type !== "shelf") return;
    const shelf = shelvesById.get(selection.id);
    if (!shelf) return;
    if (!canPlaceAt(shelf, startU, rackSizeU, placedShelves, shelvesById)) return;

    setPlacedShelves((prev) => [...prev, { shelfId: selection.id, startU, placedDevices: [], placedKeystones: [] }]);
    setSelection(null);
  }

  function removeShelfAt(startU: number) {
    setPlacedShelves((prev) => prev.filter((p) => p.startU !== startU));
  }

  // One click removes one item — see lib/shelfEdits.ts for why this
  // matches on id + position and only removes the first match.
  //
  // Removing anything first puts down whatever is held, without placing
  // it. If the held item IS the one being removed, it no longer exists;
  // otherwise its cursor is aiming at a shelf that just changed. Before
  // this, clicking × on an item that was picked up removed it while the
  // planner still thought it was holding it, and the next click tried to
  // place a ghost.
  function removeItemFromShelf(
    startU: number,
    kind: "device" | "keystone",
    id: string,
    xPositionMm: number,
    fromKeyboard = false
  ) {
    if (held) {
      setHeld(null);
      setCursor(null);
      pickedUpFromRef.current = null;
    }
    setPlacedShelves((prev) => removePlacedItem(prev, startU, kind, id, xPositionMm));
    setAnnouncement(`Removed ${nameOf({ kind, id, grabOffsetMm: 0 })} from the U${startU} shelf.`);
    if (fromKeyboard) setFocusAfterDeleteU(startU);
  }

  // Delete/Backspace on a placed item (focused or held) removes it.
  function isDeleteKey(e: { key: string }) {
    return e.key === "Delete" || e.key === "Backspace";
  }

  useEffect(() => {
    if (focusAfterDeleteU === null) return;
    setFocusAfterDeleteU(null);
    // The next item left on that shelf, or the shelf's own × if it's empty now.
    const row = document.querySelector<HTMLElement>(`[data-shelf-u="${focusAfterDeleteU}"]`);
    const next = row?.querySelector<HTMLElement>(".shelf-face-item") ?? row?.querySelector<HTMLElement>(".rack-row-remove");
    next?.focus();
  }, [focusAfterDeleteU]);

  // A device's width along the face — for a bare board, the board plus
  // its cable allowance, which nothing else may sit in.
  function deviceFaceWidth(deviceId: string): number | null {
    const device = devicesById.get(deviceId);
    return device ? faceWidthOf(device) : null;
  }

  function widthOf(payload: DragPayload): number | null {
    return payload.kind === "device" ? deviceFaceWidth(payload.id) : (keystonesById.get(payload.id)?.widthMm ?? null);
  }

  // Said with a board's name wherever it's listed or placed.
  function cableNote(cableSide: "left" | "right" | "none"): string {
    return cableSide === "none" ? "" : `, cable room on its ${cableSide}`;
  }

  function nameOf(payload: DragPayload): string {
    return payload.kind === "device"
      ? (devicesById.get(payload.id)?.name ?? payload.id)
      : (keystonesById.get(payload.id)?.name ?? payload.id);
  }

  // Asks previewDrop what would happen if `payload` landed at `rawMm` on
  // the shelf at `startU`. Every way of placing goes through here —
  // dragover, drop, the held item's outline, and click/Enter — so the
  // outline you see and the placement you get can't disagree.
  function computeDropAt(startU: number, rawMm: number, payload: DragPayload): DropPreview | null {
    const input = dropInputFor(startU, payload);
    return input && previewDrop({ ...input, rawMm });
  }

  // Everything previewDrop needs to know about that shelf and item.
  function dropInputFor(startU: number, payload: DragPayload): Omit<DropPreviewInput, "rawMm"> | null {
    const placement = placedShelves.find((p) => p.startU === startU);
    const shelf = placement ? shelvesById.get(placement.shelfId) : undefined;
    if (!placement || !shelf || !rackProfile) return null;

    const existingItems = [
      ...placement.placedDevices.map((pd) => ({
        kind: "device" as const,
        id: pd.deviceId,
        xPositionMm: pd.xPositionMm ?? 0,
        widthMm: deviceFaceWidth(pd.deviceId),
      })),
      ...(placement.placedKeystones ?? []).map((pk) => ({
        kind: "keystone" as const,
        id: pk.keystoneId,
        xPositionMm: pk.xPositionMm,
        widthMm: keystonesById.get(pk.keystoneId)?.widthMm ?? null,
      })),
    ];

    // When moving an item along its own shelf, its current spot mustn't
    // count against it — otherwise nudging something 2mm would always
    // "overlap" itself. Same first-match rule as removePlacedItem.
    const from = payload.from;
    if (from && from.startU === startU) {
      const selfIndex = existingItems.findIndex(
        (item) => item.kind === from.kind && item.id === from.id && item.xPositionMm === from.xPositionMm
      );
      if (selfIndex !== -1) existingItems.splice(selfIndex, 1);
    }

    return {
      gridMm: HORIZONTAL_GRID_MM,
      faceWidthMm: faceWidthFor(shelf),
      usableWidthMm: shelf.usableWidthMm,
      gaps: rackProfile,
      kind: payload.kind,
      widthMm: widthOf(payload),
      existingItems,
      needsTray: payload.kind === "device" && isPanel(shelf.id),
      needsPanel: payload.kind === "keystone" && isFan(payload.id) && !isPanel(shelf.id),
      needsMountingGrid: payload.kind === "device" && needsMountingGrid(devicesById.get(payload.id)) && !shelfHasMountingGrid(shelf.id),
    };
  }

  // A pointer position over a face bar, in mm from the bar's left edge.
  function mmFromPointer(e: React.MouseEvent<HTMLDivElement>, grabOffsetMm: number): number {
    return (e.clientX - e.currentTarget.getBoundingClientRect().left) / PX_PER_MM - grabOffsetMm;
  }

  // The one place an item actually lands, whichever way it got there.
  function commitPlacement(payload: DragPayload, startU: number, xPositionMm: number) {
    const from = payload.from;
    if (from) {
      setPlacedShelves((prev) => movePlacedItem(prev, from, startU, xPositionMm));
      return;
    }
    setPlacedShelves((prev) =>
      prev.map((p) => {
        if (p.startU !== startU) return p;
        return payload.kind === "device"
          ? { ...p, placedDevices: [...p.placedDevices, { deviceId: payload.id, xPositionMm }] }
          : { ...p, placedKeystones: [...(p.placedKeystones ?? []), { keystoneId: payload.id, xPositionMm }] };
      })
    );
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>, startU: number) {
    if (!dragging) return; // something dragged in from outside the page — not ours to handle
    const preview = computeDropAt(startU, mmFromPointer(e, dragging.grabOffsetMm), dragging);
    if (!preview) return;

    // Only allow the drop (preventDefault) when it would actually be
    // accepted — the browser then shows a "not allowed" cursor on its own
    // for blocked spots, matching the red ghost.
    if (preview.status !== "blocked") e.preventDefault();
    // dropEffect has to match what the drag started with (effectAllowed),
    // or the browser refuses the drop: "move" for a placed item, "copy"
    // for a new part.
    e.dataTransfer.dropEffect = preview.status === "blocked" ? "none" : dragging.from ? "move" : "copy";

    // dragover fires many times a second even when the cursor is still;
    // only re-render when the snapped spot or outcome actually changes.
    setDropTarget((current) =>
      current &&
      current.startU === startU &&
      current.preview.xPositionMm === preview.xPositionMm &&
      current.preview.status === preview.status
        ? current
        : { startU, preview, widthMm: widthOf(dragging) }
    );
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    // dragleave also fires when moving onto a child of the bar (a placed
    // item) — only clear when the cursor has really left the bar.
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDropTarget(null);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>, startU: number) {
    e.preventDefault();
    setDropTarget(null);
    const raw = e.dataTransfer.getData("application/json");
    if (!raw) return;
    const payload: DragPayload = JSON.parse(raw);

    const preview = computeDropAt(startU, mmFromPointer(e, payload.grabOffsetMm), payload);
    if (!preview || preview.status === "blocked") return;
    commitPlacement(payload, startU, preview.xPositionMm);
  }

  function handleDragStart(e: React.DragEvent, kind: "device" | "keystone", id: string) {
    dropHeld(null); // starting a drag puts down anything held by click/keyboard
    const payload: DragPayload = { kind, id, grabOffsetMm: 0 };
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copy";
    setDragging(payload);
  }

  // Picking up an item that's already on a shelf. stopPropagation keeps
  // the drag from also registering on the shelf row around it.
  function handlePlacedDragStart(e: React.DragEvent<HTMLDivElement>, from: PlacedItemRef) {
    e.stopPropagation();
    dropHeld(null);
    const grabOffsetMm = (e.clientX - e.currentTarget.getBoundingClientRect().left) / PX_PER_MM;
    const payload: DragPayload = { kind: from.kind, id: from.id, from, grabOffsetMm };
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
    setDragging(payload);
  }

  function isBeingMoved(startU: number, kind: "device" | "keystone", id: string, xPositionMm: number) {
    const from = dragging?.from ?? held?.from;
    return !!from && from.startU === startU && from.kind === kind && from.id === id && from.xPositionMm === xPositionMm;
  }

  // Fires on the dragged element whether the drop landed, was rejected,
  // or was cancelled with Esc — the one reliable place to clean up.
  function handleDragEnd() {
    setDragging(null);
    setDropTarget(null);
  }

  // ── Click / keyboard placement ──────────────────────────────────────
  // Pick up → aim → put down, with clicks or keys. See
  // lib/placementCursor.ts for why one mode serves both.

  function isHeld(kind: "device" | "keystone", id: string, from?: PlacedItemRef): boolean {
    if (!held || held.kind !== kind || held.id !== id) return false;
    if (!from) return !held.from;
    return !!held.from && held.from.startU === from.startU && held.from.xPositionMm === from.xPositionMm;
  }

  function pickUp(payload: DragPayload, trigger: HTMLElement) {
    // Picking up the item that's already held puts it back down — the
    // same click that picked it up can undo it.
    if (isHeld(payload.kind, payload.id, payload.from)) {
      dropHeld("Put back down.");
      return;
    }
    const start = initialCursor(cursorShelves, payload.from ?? null, firstGridPointAfterEdge(payload.kind));
    if (!start) {
      setAnnouncement("Place a shelf in the rack first, then pick up a part.");
      return;
    }
    pickedUpFromRef.current = trigger;
    setHeld(payload);
    const spot = payload.from ? start : firstOpenSpot(start, payload);
    setCursor(spot ?? start);
    setNoRoom(spot === null);
  }

  // A new part's cursor starts at the leftmost spot that fits cleanly, on
  // the topmost shelf that has one, so it doesn't open on red just because
  // something already sits at the default position. Null when no shelf has
  // room: then it does open on red, and the banner says why.
  function firstOpenSpot(start: PlacementCursor, payload: DragPayload): PlacementCursor | null {
    const topDown = [...cursorShelves].sort((a, b) => b.startU - a.startU);
    const below = topDown.filter((s) => s.startU <= start.startU);
    for (const { startU } of [...below, ...topDown.filter((s) => s.startU > start.startU)]) {
      const input = dropInputFor(startU, payload);
      const xMm = input && firstCleanSpot(input);
      if (xMm !== null) return { startU, xMm };
    }
    return null;
  }

  // The first snap-grid position that clears the face's edge margin —
  // where a new part's cursor starts scanning (devices and keystones have
  // different margins). firstOpenSpot tries the exact margin before this.
  function firstGridPointAfterEdge(kind: "device" | "keystone" = "device"): number {
    const margin = rackProfile ? edgeMarginFor(kind, rackProfile) : 0;
    return Math.ceil(margin / HORIZONTAL_GRID_MM) * HORIZONTAL_GRID_MM;
  }

  // Ends holding without placing anything. `message` is announced, or
  // pass null when something else (a drag starting) is taking over.
  function dropHeld(message: string | null) {
    if (!held) return;
    setHeld(null);
    setCursor(null);
    if (message !== null) setAnnouncement(message);
    restoreFocus();
  }

  function restoreFocus() {
    const el = pickedUpFromRef.current;
    pickedUpFromRef.current = null;
    // A moved item's element is replaced when it lands (its key includes
    // its position), so only refocus what's still on the page.
    if (el && el.isConnected) el.focus();
  }

  function placeHeldAt(startU: number, rawMm: number) {
    if (!held) return;
    const preview = computeDropAt(startU, rawMm, held);
    if (!preview) return;
    if (preview.status === "blocked") {
      setAnnouncement(`Can't place here: ${preview.reason}.`);
      return;
    }
    commitPlacement(held, startU, preview.xPositionMm);
    setAnnouncement(`Placed ${nameOf(held)} at ${preview.xPositionMm}mm on the U${startU} shelf.`);
    setHeld(null);
    setCursor(null);
    restoreFocus();
  }

  // Enter/Space on a part or a placed item picks it up. Only when nothing
  // is held: once something is, Enter means "put it down here", handled
  // by the window listener below.
  function handlePickUpKey(e: React.KeyboardEvent<HTMLElement>, payload: DragPayload) {
    if (held || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault(); // Space would otherwise scroll the page
    e.stopPropagation();
    pickUp(payload, e.currentTarget);
  }

  // Leaving the page puts down whatever was held, so the arrow keys and
  // Enter don't keep steering an item nobody can see.
  useEffect(() => {
    if (!active && held) dropHeld(null);
  }, [active, held]);

  // While something is held, arrows/Enter/Esc work wherever focus is —
  // the cursor lives on the shelves, not on any one focusable element.
  // Real buttons keep their own Enter (so "Cancel" still cancels).
  useEffect(() => {
    if (!held) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        dropHeld("Cancelled.");
        return;
      }
      if (isDeleteKey(e)) {
        if (e.target instanceof HTMLInputElement) return; // typing in the layout name
        e.preventDefault(); // Backspace would otherwise navigate back in some browsers
        // A placed item that's been picked up is deleted; a new part from
        // the list was never placed, so Delete just puts it back.
        if (held?.from) removeItemFromShelf(held.from.startU, held.kind, held.id, held.from.xPositionMm, true);
        else dropHeld("Put back.");
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
        e.preventDefault();
        if (cursor) placeHeldAt(cursor.startU, cursor.xMm);
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault(); // otherwise the page scrolls under the cursor
        setCursor((c) => (c ? moveCursor(c, e.key as CursorKey, e.shiftKey, cursorShelves) : c));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // If the shelf being aimed at is removed while holding, jump to a shelf
  // that still exists — or put the item down if there are none left.
  useEffect(() => {
    if (!held || !cursor) return;
    if (cursorShelves.some((s) => s.startU === cursor.startU)) return;
    const next = initialCursor(cursorShelves, null, firstGridPointAfterEdge(held.kind));
    if (next) setCursor(next);
    else dropHeld("No shelves left — put back down.");
  });

  // What the held item would do at the cursor: the same DropTarget shape
  // a drag produces, so the outline and hint render identically.
  const heldTarget: DropTarget | null = useMemo(() => {
    if (!held || !cursor) return null;
    const preview = computeDropAt(cursor.startU, cursor.xMm, held);
    return preview ? { startU: cursor.startU, preview, widthMm: widthOf(held) } : null;
    // computeDropAt reads placedShelves and the catalog maps directly,
    // so those are listed as dependencies even though it isn't.
  }, [held, cursor, placedShelves, shelvesById, devicesById, keystonesById, rackProfile]);

  const activeTarget = dropTarget ?? heldTarget;

  // Say where the held item is aimed every time it moves. The visual
  // hint line shows the same text.
  useEffect(() => {
    if (!held || !heldTarget) return;
    const { preview, startU } = heldTarget;
    setAnnouncement(
      `${nameOf(held)}, U${startU} shelf, ${preview.xPositionMm}mm, ${preview.reason ?? "fits"}.`
    );
    // Keyed on what's actually said, not the heldTarget object — it's a
    // new object every render, which would re-announce on every render.
  }, [heldTarget?.startU, heldTarget?.preview.xPositionMm, heldTarget?.preview.status]);

  async function handleSave() {
    setSaveState({ status: "saving" });
    try {
      const { id } = await createLayout(layoutName || "Untitled layout", rackSizeU, placedShelves);
      setSaveState({ status: "saved", id });
      setAnnouncement("Saved. The link to share is below the button.");
    } catch (err) {
      if (err instanceof LayoutValidationError) {
        setSaveState({ status: "rejected", validation: err.validation });
      } else {
        setSaveState({ status: "error", message: err instanceof Error ? err.message : "Unknown error" });
      }
    }
  }

  async function handleGenerateFaceplate(startU: number) {
    if (validation && !validation.valid) {
      setGenerationState({
        status: "blocked",
        startU,
        reason: `This layout has ${validation.errors.length} real issue${validation.errors.length === 1 ? "" : "s"} — fix them before generating a ${isPanel(placedShelves.find((p) => p.startU === startU)?.shelfId ?? "") ? "panel" : "faceplate"}.`,
      });
      return;
    }

    const placement = placedShelves.find((p) => p.startU === startU);
    const shelf = placement ? shelvesById.get(placement.shelfId) : undefined;
    if (!placement || !shelf || !rackProfile) return;

    if (shelf.usableWidthMm === null) {
      setGenerationState({
        status: "blocked",
        startU,
        reason: `${shelf.name} has no real measured usable width — can't generate a faceplate for it yet.`,
      });
      return;
    }

    try {
      const { openingsOf, generateFaceplateGeometry } = await import("../lib/faceplateGeneration");
      const panel = isPanel(shelf.id);
      const face = shelf.usableWidthMm;
      const geometry = panel
        ? (await import("../lib/panelGeneration")).generatePanelGeometry(placement, keystonesById)
        : generateFaceplateGeometry(shelf, placement, keystonesById, devicesById);
      // Shown in the preview only; the STL is always just the plate.
      const [clips, blanks] = [isCableClip, isKeystoneBlank].map((isPart) =>
        openingsOf(isPart, placement, keystonesById, panel ? TRAY_HEIGHT : FACEPLATE_HEIGHT, face)
      );
      setGenerationState({ status: "ready", startU, geometry, clips, blanks, carrierPlates: placedCarrierPlates(placement, devicesById), drivePlates: placedDrivePlates(placement, devicesById) });
      setPreviewCollapsed(false);
    } catch (err) {
      setGenerationState({
        status: "blocked",
        startU,
        reason: err instanceof Error ? err.message : "Unknown error generating the faceplate.",
      });
    }
  }

  // Which tray depth the generated faceplate's shelf is, to link that tray.
  const generatedTrayDepth =
    generationState.status === "ready"
      ? trayDepthOf(placedShelves.find((p) => p.startU === generationState.startU)?.shelfId ?? "")
      : null;

  // Everything else that shelf needs: its tray, carrier plates, hardware.
  const generatedPlacement =
    generationState.status === "ready" ? placedShelves.find((p) => p.startU === generationState.startU) : undefined;
  // A panel is the whole part: no tray behind it and nothing else to print.
  const generatedIsPanel = generatedPlacement !== undefined && isPanel(generatedPlacement.shelfId);
  const generatedPart = generatedIsPanel ? "panel" : "faceplate";
  const generatedPrintList = generatedPlacement ? printListFor(generatedPlacement, devicesById, generatedTrayDepth, keystonesById) : null;

  async function handleDownloadSTL() {
    if (generationState.status !== "ready") return;
    const { exportFaceplateSTL } = await import("../lib/faceplateGeneration");
    const buffer = exportFaceplateSTL(generationState.geometry);
    const blob = new Blob([buffer], { type: "model/stl" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${generatedPart}-u${generationState.startU}.stl`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Rendered top-down (highest U first) to match how a physical rack
  // actually reads — U1 is the bottom of the rack, not the top.
  const rows = [];
  const consumedUs = new Set<number>();
  for (let u = rackSizeU; u >= 1; u--) {
    if (consumedUs.has(u)) continue;

    const placement = placedShelves.find((p) => p.startU === u);
    if (placement) {
      const shelf = shelvesById.get(placement.shelfId);
      const uHeight = shelf?.uHeight ?? 1;
      for (let i = 0; i < uHeight; i++) consumedUs.add(u + i);

      // Real to-scale rendering when usableWidthMm is measured (only
      // one of the seven real seeded shelves has this so far); shelf.
      // widthMm — always known, rack-compliant — is used as an honest
      // approximate stand-in otherwise, clearly labeled as such rather
      // than silently treated as if it were the real usable figure.
      const faceWidthMm = faceWidthFor(shelf);
      const isApproximate = !shelf?.usableWidthMm;
      const faceWidthPx = faceWidthMm * PX_PER_MM;

      const placedItems = [
        ...placement.placedDevices.map((pd) => ({
          kind: "device" as const,
          id: pd.deviceId,
          xPositionMm: pd.xPositionMm ?? 0,
          name: devicesById.get(pd.deviceId)?.name ?? pd.deviceId,
          widthMm: deviceFaceWidth(pd.deviceId),
          cableSide: devicesById.get(pd.deviceId)?.board?.cableSide ?? ("none" as const),
          color: (devicesById.get(pd.deviceId)?.category ?? "misc") as ColorKey,
        })),
        ...(placement.placedKeystones ?? []).map((pk) => ({
          kind: "keystone" as const,
          id: pk.keystoneId,
          xPositionMm: pk.xPositionMm,
          name: keystonesById.get(pk.keystoneId)?.name ?? pk.keystoneId,
          widthMm: keystonesById.get(pk.keystoneId)?.widthMm ?? null,
          cableSide: "none" as const,
          color: (isFan(pk.keystoneId) ? "component" : "keystone") as ColorKey,
        })),
        // Left-to-right, matching the physical face — otherwise a moved
        // item jumps to the bottom of the list below, since a move is
        // remove-then-append under the hood.
      ].sort((a, b) => a.xPositionMm - b.xPositionMm);

      rows.push(
        <div key={`filled-${u}`} className="rack-row rack-row--filled" data-shelf-u={u}>
          <span className="rack-row-label">U{u}</span>
          <div className="rack-row-shelf">
            <div className="rack-row-shelf-header">
              <span className="rack-row-content">{shelf?.name ?? placement.shelfId}</span>
              {shelf?.usableWidthMm !== null && shelf?.usableWidthMm !== undefined && (
                <button
                  type="button"
                  className="generate-faceplate-button"
                  onClick={() => handleGenerateFaceplate(u)}
                >
                  {shelf && isPanel(shelf.id) ? "Generate Panel" : "Generate Faceplate"}
                </button>
              )}
              <button
                type="button"
                className="rack-row-remove"
                onClick={(e) => {
                  e.stopPropagation();
                  removeShelfAt(u);
                }}
                aria-label={`Remove ${shelf?.name ?? "shelf"} from U${u}`}
              >
                ×
              </button>
            </div>

            <div
              className={`shelf-face-bar ${held ? "shelf-face-bar--aiming" : ""}`}
              style={{ width: `${faceWidthPx}px` }}
              onDragOver={(e) => handleDragOver(e, u)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, u)}
              // While an item is held, the outline follows the mouse and a
              // click puts it down — the single-click alternative to a drag.
              onMouseMove={
                held
                  ? (e) =>
                      setCursor({
                        startU: u,
                        // snapped, so arrow keys continue from a grid point
                        xMm: Math.round(mmFromPointer(e, 0) / HORIZONTAL_GRID_MM) * HORIZONTAL_GRID_MM,
                      })
                  : undefined
              }
              onClick={held ? (e) => placeHeldAt(u, mmFromPointer(e, 0)) : undefined}
            >
              {placedItems.map((item, i) => (
                <div
                  key={`${item.kind}-${item.id}-${item.xPositionMm}-${i}`}
                  className={`shelf-face-item ${categoryColorClass(item.color)} ${
                    isBeingMoved(u, item.kind, item.id, item.xPositionMm) ? "shelf-face-item--moving" : ""
                  }`}
                  style={{
                    left: `${item.xPositionMm * PX_PER_MM}px`,
                    width: item.widthMm ? `${item.widthMm * PX_PER_MM}px` : "12px",
                  }}
                  title={`${item.name} @ ${item.xPositionMm}mm${cableNote(item.cableSide)} — drag, or click to pick up`}
                  draggable
                  role="button"
                  tabIndex={0}
                  aria-label={`${item.name} at ${item.xPositionMm}mm on the U${u} shelf${cableNote(item.cableSide)}. Press Enter to pick up and move, Delete to remove.`}
                  aria-pressed={isHeld(item.kind, item.id, {
                    startU: u,
                    kind: item.kind,
                    id: item.id,
                    xPositionMm: item.xPositionMm,
                  })}
                  onDragStart={(e) =>
                    handlePlacedDragStart(e, { startU: u, kind: item.kind, id: item.id, xPositionMm: item.xPositionMm })
                  }
                  onDragEnd={handleDragEnd}
                  onClick={(e) => {
                    // While something is held, a click here is a click on
                    // the shelf face — let it reach the bar and place.
                    if (held) return;
                    e.stopPropagation();
                    const from = { startU: u, kind: item.kind, id: item.id, xPositionMm: item.xPositionMm };
                    pickUp({ kind: item.kind, id: item.id, from, grabOffsetMm: 0 }, e.currentTarget);
                  }}
                  onKeyDown={(e) => {
                    // Delete on a focused item removes it straight away (while
                    // something is held, the window listener handles Delete).
                    if (!held && isDeleteKey(e)) {
                      e.preventDefault();
                      e.stopPropagation();
                      removeItemFromShelf(u, item.kind, item.id, item.xPositionMm, true);
                      return;
                    }
                    const from = { startU: u, kind: item.kind, id: item.id, xPositionMm: item.xPositionMm };
                    handlePickUpKey(e, { kind: item.kind, id: item.id, from, grabOffsetMm: 0 });
                  }}
                >
                  {item.cableSide !== "none" && (
                    // The board's cable room, shown inside its footprint.
                    <span
                      className="shelf-face-item-cable-room"
                      style={{ [item.cableSide]: 0, width: `${CABLE_ALLOWANCE_MM * PX_PER_MM}px` }}
                      aria-hidden="true"
                    />
                  )}
                </div>
              ))}
              {activeTarget?.startU === u && (
                <div
                  className={`shelf-face-ghost shelf-face-ghost--${activeTarget.preview.status}`}
                  style={{
                    left: `${activeTarget.preview.xPositionMm * PX_PER_MM}px`,
                    width: activeTarget.widthMm ? `${activeTarget.widthMm * PX_PER_MM}px` : "12px",
                  }}
                  aria-hidden="true"
                />
              )}
            </div>
            {activeTarget?.startU === u && (
              <span
                className={`shelf-face-drop-hint shelf-face-drop-hint--${activeTarget.preview.status}`}
                aria-hidden="true" /* the live region already says this out loud */
              >
                {activeTarget.preview.xPositionMm}mm
                {activeTarget.preview.reason ? ` — ${activeTarget.preview.reason}` : " — fits"}
              </span>
            )}
            {isApproximate && (
              <span className="shelf-face-note">
                Approximate — real usable width not yet measured for this shelf.
              </span>
            )}

            {placedItems.length > 0 && (
              <ul className="rack-row-devices">
                {placedItems.map((item, i) => (
                  <li key={`list-${item.kind}-${item.id}-${item.xPositionMm}-${i}`}>
                    <span>
                      <CategorySwatch category={item.color} />
                      {item.name} <span className="shelf-face-position">@ {item.xPositionMm}mm</span>
                    </span>
                    <button
                      type="button"
                      className="rack-row-remove rack-row-remove--small"
                      onClick={() => removeItemFromShelf(u, item.kind, item.id, item.xPositionMm)}
                      aria-label={`Remove ${item.name} at ${item.xPositionMm}mm from ${shelf?.name ?? "shelf"}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      );
      continue;
    }

    const selectedShelf = selection?.type === "shelf" ? shelvesById.get(selection.id) : null;
    const eligible = selectedShelf ? canPlaceAt(selectedShelf, u, rackSizeU, placedShelves, shelvesById) : false;

    rows.push(
      <div
        key={`empty-${u}`}
        className={`rack-row rack-row--empty ${eligible ? "rack-row--eligible" : ""}`}
        onClick={eligible ? () => placeSelectedShelfAt(u) : undefined}
        role={eligible ? "button" : undefined}
        tabIndex={eligible ? 0 : undefined}
      >
        <span className="rack-row-label">U{u}</span>
        {eligible && <span className="rack-row-hint">Click to place {selectedShelf?.name}</span>}
      </div>
    );
  }

  return (
    <>
      {welcome && (
        <section className="welcome" aria-labelledby="welcome-heading">
          <h2 id="welcome-heading">Start with what you have. Build the rack you want. Grow it as you go.</h2>
          <p>
            Lay out your gear in a 10-inch rack, see that it all fits, and download the trays, faceplates and panels to print.
            It's free, and there's nothing to sign up for.
          </p>
          <div className="welcome-actions">
            <button type="button" className="save-button" onClick={loadExample}>
              Load an example rack
            </button>
            <button type="button" className="link-button" onClick={onOpenCatalog}>
              Pick the devices you have
            </button>
          </div>
        </section>
      )}
      <div className="builder-header">
        <header className="page-header">
          <h1 ref={headingRef} tabIndex={-1}>
            Build a rack
          </h1>
          <p>
            Pick a tray or panel and click an open slot to place it, then drag devices and cabling from the parts list onto
            its face — or click one and then click a spot. Move a placed item the same way.
          </p>
        </header>
        <div className="stat-cards">
          <button type="button" className="stat-card" onClick={onOpenPower}>
            <span className="stat-card-label">Estimated watts</span>{" "}
            <span className="stat-card-value">
              {formatWatts(power.totalWatts)} <span className="stat-card-unit">W</span>
            </span>{" "}
            <span className="stat-card-link">See the breakdown</span>
          </button>
          <button type="button" className="stat-card" onClick={onOpenFilament}>
            <span className="stat-card-label">Filament to print</span>{" "}
            <span className="stat-card-value">
              {filament.toPrint.grams} <span className="stat-card-unit">g</span>
            </span>{" "}
            <span className="stat-card-detail">
              <PrintTime minutes={filament.toPrint.minutes} />
            </span>{" "}
            <span className="stat-card-link">See each part</span>
          </button>
        </div>
      </div>

      {error && <p className="state-message error">{error}</p>}

      {/*
        Two columns: the parts you drag FROM on the left, the rack you drop
        ONTO (and everything it produces) on the right. The parts column is
        sticky with its own scroll, so a keystone is always one short drag
        from the shelf face — the old single-column page put the catalog
        below the rack, so every placement meant scrolling mid-drag.
      */}
      <div className="builder-layout">
        <aside className="builder-parts" aria-label="Parts">
          <div className="rack-size-picker">
            <label htmlFor="rack-size">Rack size</label>
            <select id="rack-size" value={rackSizeU} onChange={(e) => handleRackSizeChange(Number(e.target.value))}>
              {RACK_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}U
                </option>
              ))}
            </select>
            {/* One button that changes its words, so keyboard focus stays on it. */}
            {(placedShelves.length > 0 || replaced) && (
              <button type="button" className="link-button" onClick={replaced ? undoReplace : clearRack}>
                {!replaced ? "Clear rack" : placedShelves.length > 0 ? "Bring back your own rack" : "Undo clear"}
              </button>
            )}
          </div>

          <section className="catalog-section" aria-labelledby="shelf-picker-heading">
            <h2 id="shelf-picker-heading">Shelf</h2>
            <p className="section-note">
              Trays hold devices: every depth takes the same faceplate, and a device deeper than the tray is flagged. The
              panel bolts flat to the posts, front or back, for a patch panel or a blank cover. Pick the ones you print in
              the Catalog.
            </p>
            {!error && shelves === null && <p className="state-message">Loading shelves…</p>}
            {shelves !== null && offeredShelves.length === 0 && (
              <p className="state-message">
                No shelves picked.{" "}
                <button type="button" className="link-button" onClick={onOpenCatalog}>
                  Choose the tray depths you print in the Catalog
                </button>{" "}
                and they'll show up here.
              </p>
            )}
            {offeredShelves.length > 0 && (
              <ul className="shelf-picker">
                {offeredShelves.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      className={`shelf-picker-item ${selection?.type === "shelf" && selection.id === s.id ? "shelf-picker-item--selected" : ""}`}
                      onClick={() => selectShelf(s.id)}
                    >
                      <span className="item-name">{s.name}</span>
                      <span className="shelf-picker-spec">
                        {s.widthMm}mm × {s.uHeight}U · {isPanel(s.id) ? "cabling, fans or blank, no devices" : `devices up to ${s.maxDepthMm}mm deep`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="catalog-section" aria-labelledby="keystone-picker-heading">
            <h2 id="keystone-picker-heading">Cabling</h2>
            <p className="section-note">
              Jacks, cable clips and blanks fit the same openings. A cable pass-through is an open window, for cables running front to back. All of them go on a tray's faceplate or a panel. Drag one onto a placed shelf's face — or click it (or press Enter), then click a spot.
            </p>
            {!error && keystones === null && <p className="state-message">Loading cabling…</p>}
            {keystones !== null && pickableCabling.length === 0 && (
              <p className="state-message">
                No cabling picked.{" "}
                <button type="button" className="link-button" onClick={onOpenCatalog}>
                  Choose cabling in the Catalog
                </button>{" "}
                and they'll show up here.
              </p>
            )}
            {pickableCabling.length > 0 && (
              <ul className="shelf-picker">
                {pickableCabling.map((k) => (
                  <li key={k.id}>
                    <div
                      className="shelf-picker-item shelf-picker-item--draggable"
                      draggable
                      role="button"
                      tabIndex={0}
                      aria-pressed={isHeld("keystone", k.id)}
                      onDragStart={(e) => handleDragStart(e, "keystone", k.id)}
                      onDragEnd={handleDragEnd}
                      onClick={(e) => pickUp({ kind: "keystone", id: k.id, grabOffsetMm: 0 }, e.currentTarget)}
                      onKeyDown={(e) => handlePickUpKey(e, { kind: "keystone", id: k.id, grabOffsetMm: 0 })}
                    >
                      <span className="item-name">
                        <CategorySwatch category="keystone" />
                        {k.name}
                      </span>
                      <span className="shelf-picker-note">{cablingDescription(k.id)}</span>
                      <span className="shelf-picker-spec">
                        {k.widthMm}mm × {k.heightMm}mm{k.stackCount > 1 ? ` each, ${k.stackCount} stacked` : ""}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {pickableCabling.length > 0 && (
              <p className="section-note">
                <button type="button" className="link-button" onClick={onOpenCatalog}>
                  Add or remove cabling in the Catalog
                </button>
              </p>
            )}
          </section>

          <section className="catalog-section" aria-labelledby="device-picker-heading">
            <h2 id="device-picker-heading">Devices</h2>
            <p className="section-note">
              Drag a device onto a placed shelf's face — or click it (or press Enter), then click a spot.
            </p>
            {!error && devices === null && <p className="state-message">Loading devices…</p>}
            {devices !== null && plainDevices.length === 0 && (
              <p className="state-message">
                No devices picked yet.{" "}
                <button type="button" className="link-button" onClick={onOpenCatalog}>
                  Choose the devices you own in the Catalog
                </button>{" "}
                and they'll show up here.
              </p>
            )}
            {devices !== null && plainDevices.length > 0 && (
              <ul className="shelf-picker">
                {plainDevices.map((d) => (
                    <li key={d.id}>
                      <div
                        className="shelf-picker-item shelf-picker-item--draggable"
                        draggable
                        role="button"
                        tabIndex={0}
                        aria-pressed={isHeld("device", d.id)}
                        onDragStart={(e) => handleDragStart(e, "device", d.id)}
                        onDragEnd={handleDragEnd}
                        onClick={(e) => pickUp({ kind: "device", id: d.id, grabOffsetMm: 0 }, e.currentTarget)}
                        onKeyDown={(e) => handlePickUpKey(e, { kind: "device", id: d.id, grabOffsetMm: 0 })}
                      >
                        <span className="item-name">
                          <CategorySwatch category={d.category} />
                          {d.name}
                        </span>
                        <span className="shelf-picker-spec">
                          {d.board
                            ? `board ${d.widthMm} × ${d.depthMm}mm on a carrier plate${d.board.cableSide === "none" ? "" : ` · cables ${d.board.cableSide}, +${CABLE_ALLOWANCE_MM}mm`}`
                            : `${d.widthMm ? `${d.widthMm}mm wide` : "width unmeasured"} · ${d.depthMm}mm deep`}{" "}
                          · {d.weightKg === null ? "weight unpublished" : `${d.weightKg}kg`} · {d.wattage}W
                        </span>
                      </div>
                    </li>
                ))}
              </ul>
            )}
            {plainDevices.length > 0 && (
              <p className="section-note">
                <button type="button" className="link-button" onClick={onOpenCatalog}>
                  Add or remove devices in the Catalog
                </button>
              </p>
            )}
          </section>

          <section className="catalog-section" aria-labelledby="component-picker-heading">
            <h2 id="component-picker-heading">Components</h2>
            <p className="section-note">Drives go on a tray, and fans in a panel. Place them the same way.</p>
            {devices !== null && keystones !== null && pickableComponents.length === 0 && (
              <p className="state-message">
                No components picked.{" "}
                <button type="button" className="link-button" onClick={onOpenCatalog}>
                  Choose drives and fans in the Catalog
                </button>{" "}
                and they'll show up here.
              </p>
            )}
            {pickableComponents.length > 0 && (
              <>
                <ul className="shelf-picker">
                  {pickableComponents.map(({ kind, id, name, spec }) => (
                    <li key={id}>
                      <div
                        className="shelf-picker-item shelf-picker-item--draggable"
                        draggable
                        role="button"
                        tabIndex={0}
                        aria-pressed={isHeld(kind, id)}
                        onDragStart={(e) => handleDragStart(e, kind, id)}
                        onDragEnd={handleDragEnd}
                        onClick={(e) => pickUp({ kind, id, grabOffsetMm: 0 }, e.currentTarget)}
                        onKeyDown={(e) => handlePickUpKey(e, { kind, id, grabOffsetMm: 0 })}
                      >
                        <span className="item-name">
                          <CategorySwatch category="component" />
                          {name}
                        </span>
                        <span className="shelf-picker-note">{componentDescription(id)}</span>
                        <span className="shelf-picker-spec">{spec}</span>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="section-note">
                  <button type="button" className="link-button" onClick={onOpenCatalog}>
                    Add or remove components in the Catalog
                  </button>
                </p>
              </>
            )}
          </section>
        </aside>

        <div className="builder-workspace">
          {/* Always rendered (empty when idle) — a live region has to exist
              before its text changes for screen readers to announce it. */}
          <div className="sr-only" aria-live="polite" aria-atomic="true">
            {announcement}
          </div>

          {held && (
            <div className="holding-banner">
              <span>
                <strong>{held.from ? "Moving" : "Placing"} {nameOf(held)}.</strong> Click a spot on a shelf, or use ←/→ to
                move (Shift for 10mm), ↑/↓ to change shelf, Enter to place{held.from ? ", Delete to remove" : ""}.
                {noRoom && !held.from && (
                  <span className="holding-banner-no-room">
                    {" "}
                    No shelf you've placed has enough open space for it. Make room, or add another shelf.
                  </span>
                )}
              </span>
              <button type="button" className="generate-faceplate-button" onClick={() => dropHeld("Cancelled.")}>
                Cancel
              </button>
            </div>
          )}

          <div className="rack-elevation">{rows}</div>

          {generationState.status === "blocked" && (
            <div ref={faceplatePanelRef} className="state-message error faceplate-blocked">
              <span>Not generated: {generationState.reason}</span>
              <button
                type="button"
                className="rack-row-remove"
                onClick={() => setGenerationState({ status: "idle" })}
                aria-label="Dismiss message"
              >
                ×
              </button>
            </div>
          )}

          {generationState.status === "ready" && (
            <div ref={faceplatePanelRef} className="faceplate-generation-result">
              <div className="faceplate-generation-header">
                <h2 className="validation-panel-heading">Generated {generatedIsPanel ? "Panel" : "Faceplate"} — U{generationState.startU}</h2>
                <div className="faceplate-generation-actions">
                  <button
                    type="button"
                    className="generate-faceplate-button"
                    onClick={() => setPreviewCollapsed((c) => !c)}
                    aria-expanded={!previewCollapsed}
                    aria-controls="faceplate-preview-region"
                  >
                    {previewCollapsed ? "Show preview" : "Hide preview"}
                  </button>
                  <button
                    type="button"
                    className="rack-row-remove"
                    onClick={() => setGenerationState({ status: "idle" })}
                    aria-label={`Close ${generatedPart} preview`}
                  >
                    ×
                  </button>
                </div>
              </div>
              {generatedPrintList && (
                <section className="print-list" aria-labelledby="print-list-heading">
                  <h3 id="print-list-heading" className="print-list-heading">
                    Print list
                  </h3>
                  <ul>
                    <li>
                      <span className="print-list-count">1 ×</span> {/* One line among the rest, not a button above
                          them: that read as "download everything below". */}
                      <button type="button" className="link-button print-list-download" onClick={handleDownloadSTL}>
                        {generatedIsPanel ? "Panel" : "Faceplate"} for U{generationState.startU} (STL)
                      </button>
                      <span className="print-list-note"> — made for this layout</span>
                    </li>
                    {generatedPrintList.print.map((line, i) => (
                      <PrintListItem key={`${i}-${line.label}`} line={line} />
                    ))}
                  </ul>
                  <p className="faceplate-fit-note">
                    Print in <strong>PETG</strong>. PLA can soften and sag against gear that runs warm all day.
                  </p>
                  <p className="faceplate-fit-note">
                    <PartsLicense />
                  </p>
                </section>
              )}
              {generatedIsPanel ? (
                <p className="faceplate-fit-note">
                  Bolts straight to the rack's posts, front or back, through the same six holes as the trays. The STL comes ready to
                  print front face down. Use <strong>0.2mm layers</strong>. It doesn't need supports.
                </p>
              ) : (
                <p className="faceplate-fit-note">
                  Drops into the slots of the{" "}
                  leftfootLabs {generatedTrayDepth ?? 200}mm tray, or any of its depths; the front is the same on all four. The STL comes ready to print front face down, so keystone cages print without bridging. Use{" "}
                  <strong>0.2mm layers</strong>, which the fit in the slots depends on. It doesn't need supports.
                </p>
              )}
              {generatedPlacement?.placedKeystones?.some((k) => isKeystoneJack(k.keystoneId)) && (
                <p className="faceplate-fit-note">
                  Keystone jacks go in from behind, latch up. In a stacked pair they lie sideways, latches toward the middle of the
                  plate.
                </p>
              )}
              {(generationState.clips.length > 0 || generationState.blanks.length > 0) && (
                <p className="faceplate-fit-note">
                  Cable clips and keystone blanks go in from behind, heel of the footprint first, until the toes click. To take
                  one out, press on the toes from the front.
                </p>
              )}
              {generatedPlacement?.placedKeystones?.some((k) => isCableWindow(k.keystoneId)) && (
                <p className="faceplate-fit-note">
                  Cables go through a pass-through's open middle, plug first.
                  {generatedPlacement.placedKeystones.some((k) => (cableWindowKind(k.keystoneId) ?? "empty") !== "empty") &&
                    " Then press each one into a slot or the ring: thin slots and the ring fit 3.8mm patch cables, and thick slots fit 5.3 to 5.5mm Ethernet."}
                </p>
              )}
              {generationState.drivePlates.length > 0 && (
                <p className="faceplate-fit-note">
                  Start a drive's four side screws, lower it into its plate's open slots, then tighten them so the heads sit in
                  their recesses.
                  {generationState.drivePlates.some((p) => p.count > 1) &&
                    " Build a stack from the bottom up: the tabs line each plate up with the one below, and the standoffs hold them together."}{" "}
                  Each drive needs a power and data cable of its own, or a USB adapter.
                </p>
              )}
              {generatedPlacement?.placedKeystones?.some((k) => isFan(k.keystoneId)) && (
                <p className="faceplate-fit-note">
                  A fan goes on the panel's back, held from the front by the screws it came with, or M3 screws and nuts. Check
                  its voltage: a 5V fan can run from a USB port, a 12V one can't.
                </p>
              )}
              {/* Collapsing unmounts the three.js scene rather than hiding
                  it with CSS — no point keeping a WebGL render loop running
                  for a canvas nobody can see. The geometry stays in state,
                  so Download still works while collapsed. */}
              {!previewCollapsed && (
                <div id="faceplate-preview-region">
                  <Suspense fallback={<p className="state-message">Loading 3D preview…</p>}>
                    <FaceplatePreview
                      geometry={generationState.geometry}
                      clips={generationState.clips}
                      blanks={generationState.blanks}
                      carrierPlates={generationState.carrierPlates}
                      drivePlates={generationState.drivePlates}
                      trayDepth={generatedTrayDepth}
                      part={generatedPart}
                    />
                  </Suspense>
                </div>
              )}
            </div>
          )}

          {validation && !validation.valid && (
            <div className="validation-panel" role="alert">
              <h2 className="validation-panel-heading">Issues ({validation.errors.length})</h2>
              <ul>
                {validation.errors.map((e, i) => (
                  <li key={i} className={`validation-item validation-item--${e.kind}`}>
                    {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="save-share">
            <input
              type="text"
              className="layout-name-input"
              placeholder="Name this layout"
              value={layoutName}
              onChange={(e) => setLayoutName(e.target.value)}
            />
            <button type="button" className="save-button" onClick={handleSave} disabled={saveState.status === "saving"}>
              {saveState.status === "saving" ? "Saving…" : "Save & Share"}
            </button>
          </div>

          <p className="section-note save-share-note">
            Your rack is kept in this browser as you work. Save &amp; Share makes a link anyone can open, and edit a copy of.
          </p>

          {saveState.status === "saved" && (
            <CopyLink
              key={saveState.id}
              label="Saved. Share this link:"
              href={`${window.location.origin}${window.location.pathname}?layout=${saveState.id}`}
            />
          )}

          {saveState.status === "rejected" && (
            <div className="validation-panel" role="alert">
              <h2 className="validation-panel-heading">
                The server rejected this save ({saveState.validation.errors.length} issue
                {saveState.validation.errors.length === 1 ? "" : "s"})
              </h2>
              <ul>
                {saveState.validation.errors.map((e, i) => (
                  <li key={i} className={`validation-item validation-item--${e.kind}`}>
                    {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {saveState.status === "error" && <p className="state-message error">Save failed: {saveState.message}</p>}

        </div>
      </div>
    </>
  );
}

// One line of the print list: a count, the part (a download link when
// it's a file), and what it's for. A carrier plate lists its own
// hardware beneath it.
function PrintListItem({ line }: { line: PrintLine }) {
  return (
    <li>
      <span className="print-list-count">{line.count} ×</span>{" "}
      {line.href ? (
        <a href={line.href} download>
          {line.label} (STL)
        </a>
      ) : (
        line.label
      )}
      {line.color && (
        <>
          {" "}
          <CategorySwatch category={line.color} />
        </>
      )}
      {line.note && <span className="print-list-note"> — {line.note}</span>}
      {line.hardware && line.hardware.length > 0 && (
        <ul className="print-list-hardware" aria-label={`Hardware for ${line.note ?? line.label}`}>
          {line.hardware.map((item) => (
            <PrintListItem key={item.label} line={item} />
          ))}
        </ul>
      )}
    </li>
  );
}
