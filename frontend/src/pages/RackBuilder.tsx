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
import { previewDrop, type DropPreview } from "../lib/dropPreview";
import { validateLayoutClient } from "../lib/validate";
import { movePlacedItem, removePlacedItem, type PlacedItemRef } from "../lib/shelfEdits";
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

const RACK_SIZE_OPTIONS = [5, 8, 10] as const;
const HORIZONTAL_GRID_MM = 2;
const PX_PER_MM = 2; // real to-scale rendering: 1mm = 2px

// Now only tracks shelf selection for vertical rack placement — device
// and keystone placement onto a shelf's face is real drag-and-drop now,
// not click-then-click, so there's no "selected device" state left to
// track here.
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
  | { status: "ready"; startU: number; geometry: Geom3 };

export function RackBuilder() {
  const [shelves, setShelves] = useState<Shelf[] | null>(null);
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [keystones, setKeystones] = useState<Keystone[] | null>(null);
  const [rackProfile, setRackProfile] = useState<RackProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rackSizeU, setRackSizeU] = useState<number>(5);
  const [placedShelves, setPlacedShelves] = useState<PlacedShelf[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [layoutName, setLayoutName] = useState("");
  const [saveState, setSaveState] = useState<SaveState>({ status: "idle" });
  const [generationState, setGenerationState] = useState<GenerationState>({ status: "idle" });
  const [previewCollapsed, setPreviewCollapsed] = useState(false);
  // Held in state, not read from dataTransfer during dragover: browsers
  // only expose dataTransfer's contents on drop (its "protected mode"),
  // so dragover can see THAT something is being dragged, not WHAT.
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const faceplatePanelRef = useRef<HTMLDivElement>(null);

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
      })
      .catch((err) => setError(err.message));
  }, []);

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

  const keystonesById = useMemo(() => {
    const map = new Map<string, Keystone>();
    for (const k of keystones ?? []) map.set(k.id, k);
    return map;
  }, [keystones]);

  const validation = useMemo(() => {
    if (!rackProfile) return null;
    return validateLayoutClient(rackSizeU, placedShelves, shelvesById, devicesById, keystonesById, rackProfile);
  }, [rackSizeU, placedShelves, shelvesById, devicesById, keystonesById, rackProfile]);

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
  function removeItemFromShelf(startU: number, kind: "device" | "keystone", id: string, xPositionMm: number) {
    setPlacedShelves((prev) => removePlacedItem(prev, startU, kind, id, xPositionMm));
  }

  function widthOf(payload: DragPayload): number | null {
    return payload.kind === "device"
      ? (devicesById.get(payload.id)?.widthMm ?? null)
      : (keystonesById.get(payload.id)?.widthMm ?? null);
  }

  // Converts the cursor's pixel position into a real mm position relative
  // to the face bar's own left edge, then asks previewDrop what would
  // happen there. Called on every dragover AND on the drop itself, so the
  // highlight and the real placement can't disagree.
  function computeDrop(
    e: React.DragEvent<HTMLDivElement>,
    startU: number,
    faceWidthMm: number,
    payload: DragPayload
  ): DropPreview | null {
    const placement = placedShelves.find((p) => p.startU === startU);
    const shelf = placement ? shelvesById.get(placement.shelfId) : undefined;
    if (!placement || !shelf || !rackProfile) return null;

    const existingItems = [
      ...placement.placedDevices.map((pd) => ({
        kind: "device" as const,
        id: pd.deviceId,
        xPositionMm: pd.xPositionMm ?? 0,
        widthMm: devicesById.get(pd.deviceId)?.widthMm ?? null,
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

    const rect = e.currentTarget.getBoundingClientRect();
    return previewDrop({
      rawMm: (e.clientX - rect.left) / PX_PER_MM - payload.grabOffsetMm,
      gridMm: HORIZONTAL_GRID_MM,
      faceWidthMm,
      usableWidthMm: shelf.usableWidthMm,
      minSpacingMm: rackProfile.minSpacingMm,
      widthMm: widthOf(payload),
      existingItems,
    });
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>, startU: number, faceWidthMm: number) {
    if (!dragging) return; // something dragged in from outside the page — not ours to handle
    const preview = computeDrop(e, startU, faceWidthMm, dragging);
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

  function handleDrop(e: React.DragEvent<HTMLDivElement>, startU: number, faceWidthMm: number) {
    e.preventDefault();
    setDropTarget(null);
    const raw = e.dataTransfer.getData("application/json");
    if (!raw) return;
    const payload: DragPayload = JSON.parse(raw);

    const preview = computeDrop(e, startU, faceWidthMm, payload);
    if (!preview || preview.status === "blocked") return;
    const { xPositionMm } = preview;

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

  function handleDragStart(e: React.DragEvent, kind: "device" | "keystone", id: string) {
    const payload: DragPayload = { kind, id, grabOffsetMm: 0 };
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copy";
    setDragging(payload);
  }

  // Picking up an item that's already on a shelf. stopPropagation keeps
  // the drag from also registering on the shelf row around it.
  function handlePlacedDragStart(e: React.DragEvent<HTMLDivElement>, from: PlacedItemRef) {
    e.stopPropagation();
    const grabOffsetMm = (e.clientX - e.currentTarget.getBoundingClientRect().left) / PX_PER_MM;
    const payload: DragPayload = { kind: from.kind, id: from.id, from, grabOffsetMm };
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
    setDragging(payload);
  }

  function isBeingMoved(startU: number, kind: "device" | "keystone", id: string, xPositionMm: number) {
    const from = dragging?.from;
    return !!from && from.startU === startU && from.kind === kind && from.id === id && from.xPositionMm === xPositionMm;
  }

  // Fires on the dragged element whether the drop landed, was rejected,
  // or was cancelled with Esc — the one reliable place to clean up.
  function handleDragEnd() {
    setDragging(null);
    setDropTarget(null);
  }

  async function handleSave() {
    setSaveState({ status: "saving" });
    try {
      const { id } = await createLayout(layoutName || "Untitled layout", rackSizeU, placedShelves);
      setSaveState({ status: "saved", id });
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
        reason: `This layout has ${validation.errors.length} real issue${validation.errors.length === 1 ? "" : "s"} — fix them before generating a faceplate.`,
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
      const { generateFaceplateGeometry } = await import("../lib/faceplateGeneration");
      const geometry = generateFaceplateGeometry(shelf, rackProfile, placement, keystonesById);
      setGenerationState({ status: "ready", startU, geometry });
      setPreviewCollapsed(false);
    } catch (err) {
      setGenerationState({
        status: "blocked",
        startU,
        reason: err instanceof Error ? err.message : "Unknown error generating the faceplate.",
      });
    }
  }

  async function handleDownloadSTL() {
    if (generationState.status !== "ready") return;
    const { exportFaceplateSTL } = await import("../lib/faceplateGeneration");
    const buffer = exportFaceplateSTL(generationState.geometry);
    const blob = new Blob([buffer], { type: "model/stl" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `faceplate-u${generationState.startU}.stl`;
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
      const faceWidthMm = shelf?.usableWidthMm ?? shelf?.widthMm ?? 254;
      const isApproximate = !shelf?.usableWidthMm;
      const faceWidthPx = faceWidthMm * PX_PER_MM;

      const placedItems = [
        ...placement.placedDevices.map((pd) => ({
          kind: "device" as const,
          id: pd.deviceId,
          xPositionMm: pd.xPositionMm ?? 0,
          name: devicesById.get(pd.deviceId)?.name ?? pd.deviceId,
          widthMm: devicesById.get(pd.deviceId)?.widthMm ?? null,
        })),
        ...(placement.placedKeystones ?? []).map((pk) => ({
          kind: "keystone" as const,
          id: pk.keystoneId,
          xPositionMm: pk.xPositionMm,
          name: keystonesById.get(pk.keystoneId)?.name ?? pk.keystoneId,
          widthMm: keystonesById.get(pk.keystoneId)?.widthMm ?? null,
        })),
        // Left-to-right, matching the physical face — otherwise a moved
        // item jumps to the bottom of the list below, since a move is
        // remove-then-append under the hood.
      ].sort((a, b) => a.xPositionMm - b.xPositionMm);

      rows.push(
        <div key={`filled-${u}`} className="rack-row rack-row--filled">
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
                  Generate Faceplate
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
              className="shelf-face-bar"
              style={{ width: `${faceWidthPx}px` }}
              onDragOver={(e) => handleDragOver(e, u, faceWidthMm)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, u, faceWidthMm)}
            >
              {placedItems.map((item, i) => (
                <div
                  key={`${item.kind}-${item.id}-${item.xPositionMm}-${i}`}
                  className={`shelf-face-item shelf-face-item--${item.kind} ${
                    isBeingMoved(u, item.kind, item.id, item.xPositionMm) ? "shelf-face-item--moving" : ""
                  }`}
                  style={{
                    left: `${item.xPositionMm * PX_PER_MM}px`,
                    width: item.widthMm ? `${item.widthMm * PX_PER_MM}px` : "12px",
                  }}
                  title={`${item.name} @ ${item.xPositionMm}mm — drag to move`}
                  draggable
                  onDragStart={(e) =>
                    handlePlacedDragStart(e, { startU: u, kind: item.kind, id: item.id, xPositionMm: item.xPositionMm })
                  }
                  onDragEnd={handleDragEnd}
                />
              ))}
              {dropTarget?.startU === u && (
                <div
                  className={`shelf-face-ghost shelf-face-ghost--${dropTarget.preview.status}`}
                  style={{
                    left: `${dropTarget.preview.xPositionMm * PX_PER_MM}px`,
                    width: dropTarget.widthMm ? `${dropTarget.widthMm * PX_PER_MM}px` : "12px",
                  }}
                  aria-hidden="true"
                />
              )}
            </div>
            {dropTarget?.startU === u && (
              <span className={`shelf-face-drop-hint shelf-face-drop-hint--${dropTarget.preview.status}`}>
                {dropTarget.preview.xPositionMm}mm
                {dropTarget.preview.reason ? ` — ${dropTarget.preview.reason}` : " — fits"}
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
      <header className="page-header">
        <h1>Build a rack</h1>
        <p>
          Pick a shelf and click an open slot to place it, then drag devices and keystones from the parts list onto the
          shelf's face. Drag a placed item to move it.
        </p>
      </header>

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
          </div>

          <section className="catalog-section" aria-labelledby="shelf-picker-heading">
            <h2 id="shelf-picker-heading">Shelf</h2>
            <p className="section-note">
              Every real 10-inch shelf converges on ~254mm width, so building here uses the one standardized shelf —
              browse the full real catalog on the Catalog tab.
            </p>
            {!error && shelves === null && <p className="state-message">Loading shelf…</p>}
            {shelves !== null && shelves.filter((s) => s.isStandard).length === 0 && (
              <p className="state-message">No standardized shelf flagged in the catalog yet.</p>
            )}
            {shelves !== null && shelves.filter((s) => s.isStandard).length > 0 && (
              <ul className="shelf-picker">
                {shelves
                  .filter((s) => s.isStandard)
                  .map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        className={`shelf-picker-item ${selection?.type === "shelf" && selection.id === s.id ? "shelf-picker-item--selected" : ""}`}
                        onClick={() => selectShelf(s.id)}
                      >
                        <span className="item-name">{s.name}</span>
                        <span className="shelf-picker-spec">
                          {s.widthMm}mm × {s.uHeight}U
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </section>

          <section className="catalog-section" aria-labelledby="device-picker-heading">
            <h2 id="device-picker-heading">Devices</h2>
            <p className="section-note">Drag a device onto a placed shelf's face to position it.</p>
            {!error && devices === null && <p className="state-message">Loading devices…</p>}
            {devices !== null && devices.filter((d) => !d.isKitItem).length === 0 && (
              <p className="state-message">No placeable devices in the catalog yet.</p>
            )}
            {devices !== null && devices.filter((d) => !d.isKitItem).length > 0 && (
              <ul className="shelf-picker">
                {devices
                  .filter((d) => !d.isKitItem)
                  .map((d) => (
                    <li key={d.id}>
                      <div
                        className="shelf-picker-item shelf-picker-item--draggable"
                        draggable
                        role="button"
                        tabIndex={0}
                        onDragStart={(e) => handleDragStart(e, "device", d.id)}
                    onDragEnd={handleDragEnd}
                      >
                        <span className="item-name">{d.name}</span>
                        <span className="shelf-picker-spec">
                          {d.widthMm ? `${d.widthMm}mm wide` : "width unmeasured"} · {d.depthMm}mm deep · {d.weightKg}kg ·{" "}
                          {d.wattage}W
                        </span>
                      </div>
                    </li>
                  ))}
              </ul>
            )}
          </section>

          <section className="catalog-section" aria-labelledby="keystone-picker-heading">
            <h2 id="keystone-picker-heading">Keystones</h2>
            <p className="section-note">Drag a keystone onto a placed shelf's face to position it.</p>
            {!error && keystones === null && <p className="state-message">Loading keystones…</p>}
            {keystones !== null && keystones.length === 0 && (
              <p className="state-message">No keystones in the catalog yet.</p>
            )}
            {keystones !== null && keystones.length > 0 && (
              <ul className="shelf-picker">
                {keystones.map((k) => (
                  <li key={k.id}>
                    <div
                      className="shelf-picker-item shelf-picker-item--draggable"
                      draggable
                      role="button"
                      tabIndex={0}
                      onDragStart={(e) => handleDragStart(e, "keystone", k.id)}
                  onDragEnd={handleDragEnd}
                    >
                      <span className="item-name">{k.name}</span>
                      <span className="shelf-picker-spec">
                        {k.widthMm}mm × {k.heightMm}mm
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        <div className="builder-workspace">
          <div className="rack-elevation">{rows}</div>

          {generationState.status === "blocked" && (
            <div ref={faceplatePanelRef} className="state-message error faceplate-blocked">
              <span>Faceplate not generated: {generationState.reason}</span>
              <button
                type="button"
                className="rack-row-remove"
                onClick={() => setGenerationState({ status: "idle" })}
                aria-label="Dismiss faceplate message"
              >
                ×
              </button>
            </div>
          )}

          {generationState.status === "ready" && (
            <div ref={faceplatePanelRef} className="faceplate-generation-result">
              <div className="faceplate-generation-header">
                <h2 className="validation-panel-heading">Generated Faceplate — U{generationState.startU}</h2>
                <div className="faceplate-generation-actions">
                  <button type="button" className="save-button" onClick={handleDownloadSTL}>
                    Download STL
                  </button>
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
                    aria-label="Close faceplate preview"
                  >
                    ×
                  </button>
                </div>
              </div>
              {/* Collapsing unmounts the three.js scene rather than hiding
                  it with CSS — no point keeping a WebGL render loop running
                  for a canvas nobody can see. The geometry stays in state,
                  so Download still works while collapsed. */}
              {!previewCollapsed && (
                <div id="faceplate-preview-region">
                  <Suspense fallback={<p className="state-message">Loading 3D preview…</p>}>
                    <FaceplatePreview geometry={generationState.geometry} />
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

          {saveState.status === "saved" && (
            <p className="state-message save-success">
              Saved. Share this link: <code>{`${window.location.origin}${window.location.pathname}?layout=${saveState.id}`}</code>
            </p>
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
