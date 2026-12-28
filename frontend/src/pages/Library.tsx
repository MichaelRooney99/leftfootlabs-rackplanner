import { useEffect, useMemo, useRef, useState } from "react";
import { CategorySwatch } from "../components/CategorySwatch";
import { fetchDevices, fetchKeystones, fetchShelves, type Device, type DeviceCategory, type Keystone, type Shelf } from "../lib/api";
import { faceWidthOf } from "../lib/boardFootprint";
import { isPanel } from "../lib/trayFit";
import { cablingDescription, isCabling } from "../lib/cabling";
import { componentDescription, driveSpec } from "../lib/components";
import { isCableWindow } from "../lib/cableWindow";
import { countSelected, offeredCablingIds, offeredShelfIds } from "../lib/buildSelection";
import { groupByCategory, matchesQuery, type CategoryGroup } from "../lib/catalogSearch";

// Replaces DeviceLibrary.tsx's placeholder, which only ever proved the API
// round-tripped devices. This shows both shelves and devices — the real
// two-tier catalog someone building a layout actually browses, shelves
// first since that's the real build order (place a shelf, then place
// devices onto it).
interface LibraryProps {
  // Devices picked as "in my build" — these become the Build page's
  // Devices list.
  selectedDeviceIds: Set<string>;
  onToggleDevice: (deviceId: string) => void;
  // "Deselect all" unticks every device listed (never the shelves), and can be
  // undone: clearedDeviceIds is what the last one cleared, or null when
  // there's nothing to undo.
  onClearDevices: (listed: string[]) => void;
  clearedDeviceIds: Set<string> | null;
  onUndoClearDevices: () => void;
  // Shelves picked for the Build page, or null if none have been picked
  // yet (then the standard ones — the leftfootLabs trays — are offered).
  savedShelfIds: Set<string> | null;
  onToggleShelf: (shelfId: string, offered: Set<string>) => void;
  // The same for cabling, which starts with the keystone jacks.
  savedCablingIds: Set<string> | null;
  onToggleCabling: (keystoneId: string, offered: Set<string>) => void;
}

// How many in a category are picked, after its total: "(2)" on screen,
// "2 selected" to a screen reader. Nothing at all when none are.
function SelectedCount({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <>
      {" "}
      <span className="catalog-selected-count" aria-hidden="true">
        ({count})
      </span>
      <span className="sr-only">, {count} selected</span>
    </>
  );
}

export function Library({
  selectedDeviceIds,
  onToggleDevice,
  onClearDevices,
  clearedDeviceIds,
  onUndoClearDevices,
  savedShelfIds,
  onToggleShelf,
  savedCablingIds,
  onToggleCabling,
}: LibraryProps) {
  const [shelves, setShelves] = useState<Shelf[] | null>(null);
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [keystones, setKeystones] = useState<Keystone[] | null>(null);
  // Categories the visitor has opened. Not saved: every visit starts with
  // them all folded, so the whole catalog fits on a screen or two.
  const [opened, setOpened] = useState<Set<DeviceCategory | "cabling">>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    Promise.all([fetchShelves(), fetchDevices(), fetchKeystones()])
      .then(([shelfData, deviceData, keystoneData]) => {
        setShelves(shelfData);
        setDevices(deviceData);
        setKeystones(keystoneData);
      })
      .catch((err) => setError(err.message));
  }, []);

  // Retired shelves stay in the data so old layouts still load, but the
  // catalog only lists what can be picked.
  const listedShelves = shelves?.filter((s) => !s.isRetired) ?? null;
  const offered = shelves ? offeredShelfIds(savedShelfIds, shelves) : new Set<string>();

  const offeredCabling = offeredCablingIds(savedCablingIds, keystones ?? []);

  const cabling = keystones?.filter((k) => isCabling(k.id)) ?? null;
  // Components have a section of their own: drives, placed like devices, and
  // fans, placed like cabling.
  const drives = devices?.filter((d) => d.category === "component") ?? [];
  const fans = keystones?.filter((k) => !isCabling(k.id)) ?? [];

  // The rack kit is a product record, not something you place on a shelf,
  // so the Catalog doesn't list it. It stays in the data (and the API).
  const listedDevices = useMemo(() => devices?.filter((d) => !d.isKitItem && d.category !== "component") ?? null, [devices]);
  const matching = useMemo(() => listedDevices?.filter((d) => matchesQuery(d, query)) ?? null, [listedDevices, query]);
  const categories = useMemo(() => (matching ? groupByCategory(matching) : []), [matching]);
  // Counted over the whole catalog, not just what a search shows, because
  // that's what "Deselect all" clears.
  const selectedTotal = listedDevices ? countSelected(listedDevices, selectedDeviceIds) : 0;
  const clearedTotal = listedDevices && clearedDeviceIds ? countSelected(listedDevices, clearedDeviceIds) : 0;
  // Each button disappears when it's pressed, so focus moves to the one
  // that replaces it rather than being dropped at the top of the page.
  const deselectRef = useRef<HTMLButtonElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const focusNext = useRef<"undo" | "deselect" | null>(null);
  useEffect(() => {
    if (focusNext.current === "undo") undoRef.current?.focus();
    if (focusNext.current === "deselect") deselectRef.current?.focus();
    focusNext.current = null;
  }, [clearedDeviceIds]);

  // A search opens every category it matches, whatever was folded.
  const searching = query.trim() !== "";
  const isOpen = (category: DeviceCategory) => searching || opened.has(category);
  const setOpen = (category: DeviceCategory | "cabling", open: boolean) =>
    setOpened((prev) => {
      const next = new Set(prev);
      if (open) next.add(category);
      else next.delete(category);
      return next;
    });
  const selectedIn = (c: CategoryGroup) =>
    countSelected(
      c.manufacturers.flatMap((m) => m.devices),
      selectedDeviceIds
    );
  // Said out loud as the results change; empty when there's no query, so
  // the full list loading isn't announced as a "match".
  const resultsAnnouncement =
    matching === null || query.trim() === ""
      ? ""
      : `${matching.length} device${matching.length === 1 ? "" : "s"} match${matching.length === 1 ? "es" : ""}.`;

  return (
    <>
      <header className="page-header">
        <h1>Hardware catalog</h1>
        <p>
          Real measured shelves and devices. Every dimension shown is a
          real number, not an estimate — a blank capacity means it hasn't
          been measured yet, not that it's zero.
        </p>
      </header>

      {error && <p className="state-message error">Catalog failed to load: {error}</p>}

      <section className="catalog-section" aria-labelledby="shelves-heading">
        <h2 id="shelves-heading">Shelves</h2>
        <p className="section-note">
          The part that clips into a 10-inch rack's rails. Width is
          checked against the universal rack standard; max depth and max
          weight are this shelf's real capacity for whatever sits on it.
          A panel has no depth: it holds cabling, or nothing.
          Tick the trays and panel you print to make them available on the
          Build page; until you pick, all of them are. Your picks are saved
          in this browser.
        </p>
        {!error && listedShelves === null && <p className="state-message">Loading shelves…</p>}
        {listedShelves !== null && listedShelves.length === 0 && (
          <p className="state-message">No shelves in the catalog yet.</p>
        )}
        {listedShelves !== null && listedShelves.length > 0 && (
          <table className="spec-table">
            <thead>
              <tr>
                <th className="select-col">In build</th>
                <th>Name</th>
                <th className="numeric">Width (mm)</th>
                <th className="numeric">Max depth (mm)</th>
                <th className="numeric">U</th>
                <th className="numeric">Max weight (kg)</th>
              </tr>
            </thead>
            <tbody>
              {listedShelves.map((s) => (
                <tr key={s.id}>
                  <td className="select-col">
                    <input
                      type="checkbox"
                      className="build-select"
                      checked={offered.has(s.id)}
                      onChange={() => onToggleShelf(s.id, offered)}
                      aria-label={`Use ${s.name} in my build`}
                    />
                  </td>
                  <td>
                    <span className="item-name">{s.name}</span>
                    {s.manufacturer && <span className="item-manufacturer">{s.manufacturer}</span>}
                  </td>
                  <td className="numeric">{s.widthMm}</td>
                  <td className="numeric">{isPanel(s.id) ? <span className="unmeasured">no depth</span> : s.maxDepthMm}</td>
                  <td className="numeric">{s.uHeight}</td>
                  <td className="numeric">
                    {s.maxWeightKg === null ? <span className="unmeasured">—</span> : s.maxWeightKg}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="catalog-section" aria-labelledby="cabling-heading">
        <details
          className="catalog-category"
          open={opened.has("cabling")}
          onToggle={(e) => setOpen("cabling", e.currentTarget.open)}
        >
          <summary className="catalog-category-summary">
            <h2 id="cabling-heading" className="catalog-category-heading">
              <CategorySwatch category="keystone" />
              Cabling{" "}
              <span className="catalog-group-count">
                {cabling?.length ?? 0} part{cabling?.length === 1 ? "" : "s"}
              </span>
              <SelectedCount count={countSelected(cabling ?? [], offeredCabling)} />
            </h2>
          </summary>
          <p className="section-note">
            Snap-in keystone jacks sit in a faceplate beside your devices, or fill a panel to make a patch panel. A cable
            clip (a D-ring that snaps shut) fits the same opening and holds a bundle of cables behind it, and a blank covers
            an opening you're not using. A cable pass-through is a window for cables running front to back: open, with a clip
            for a bundle, or with combs that keep cables apart. Tick the ones you use to make them available on the
            Build page; until you pick, the jacks are. Your picks are saved in this browser.
          </p>
          {!error && keystones === null && <p className="state-message">Loading cabling…</p>}
          {cabling !== null && cabling.length > 0 && (
            <table className="spec-table" aria-labelledby="cabling-heading">
              <thead>
                <tr>
                  <th className="select-col">In build</th>
                  <th>Name</th>
                  <th className="numeric">Width (mm)</th>
                  <th className="numeric">Height (mm)</th>
                  <th className="numeric">Keystone openings</th>
                </tr>
              </thead>
              <tbody>
                {cabling.map((k) => (
                  <tr key={k.id}>
                    <td className="select-col">
                      <input
                        type="checkbox"
                        className="build-select"
                        checked={offeredCabling.has(k.id)}
                        onChange={() => onToggleCabling(k.id, offeredCabling)}
                        aria-label={`Use ${k.name} in my build`}
                      />
                    </td>
                    <td>
                      <span className="item-name">{k.name}</span>
                      <span className="item-note">{cablingDescription(k.id)}</span>
                    </td>
                    <td className="numeric">{k.widthMm}</td>
                    <td className="numeric">{k.heightMm}</td>
                    <td className="numeric">{isCableWindow(k.id) ? "–" : k.stackCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </details>
      </section>

      <section className="catalog-section" aria-labelledby="components-heading">
        <details
          className="catalog-category"
          open={opened.has("component")}
          onToggle={(e) => setOpen("component", e.currentTarget.open)}
        >
          <summary className="catalog-category-summary">
            <h2 id="components-heading" className="catalog-category-heading">
              <CategorySwatch category="component" />
              Components{" "}
              <span className="catalog-group-count">
                {drives.length + fans.length} part{drives.length + fans.length === 1 ? "" : "s"}
              </span>
              <SelectedCount count={countSelected(drives, selectedDeviceIds) + countSelected(fans, offeredCabling)} />
            </h2>
          </summary>
          <p className="section-note">
            Bare drives and fans, by size instead of brand: their size and screw holes are the same whoever made them. Tick
            the ones you use to make them available on the Build page. Your picks are saved in this browser.
          </p>
          {!error && devices === null && <p className="state-message">Loading components…</p>}
          {drives.length > 0 && (
            <div className="catalog-group">
              <h3 id="components-drives" className="catalog-group-heading">
                Drives
              </h3>
              <p className="section-note">
                Each drive screws to a printed plate by the holes in its sides, and the plate bolts to the front of a
                leftfootLabs tray. The faceplate stays solid in front of it. Weight and watts are from one maker's data
                sheet, as an example; yours may differ a little.
              </p>
              <table className="spec-table" aria-labelledby="components-drives">
                <thead>
                  <tr>
                    <th className="select-col">In build</th>
                    <th>Name</th>
                    <th className="numeric">Width on the face (mm)</th>
                    <th>Fits</th>
                    <th className="numeric">Weight (kg)</th>
                    <th className="numeric">Wattage (W)</th>
                  </tr>
                </thead>
                <tbody>
                  {drives.map((d) => (
                    <tr key={d.id}>
                      <td className="select-col">
                        <input
                          type="checkbox"
                          className="build-select"
                          checked={selectedDeviceIds.has(d.id)}
                          onChange={() => onToggleDevice(d.id)}
                          aria-label={`Use ${d.name} in my build`}
                        />
                      </td>
                      <td>
                        <span className="item-name">{d.name}</span>
                        <span className="item-note">
                          {componentDescription(d.id)}{" "}
                          {d.sourceUrl && (
                            <a href={d.sourceUrl} target="_blank" rel="noopener noreferrer">
                              example data sheet<span className="sr-only"> for {d.name} (opens in a new tab)</span>
                            </a>
                          )}
                        </span>
                      </td>
                      <td className="numeric">{faceWidthOf(d)}</td>
                      <td>{driveSpec(d.id)}</td>
                      <td className="numeric">{d.weightKg}</td>
                      <td className="numeric">{d.wattage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {fans.length > 0 && (
            <div className="catalog-group">
              <h3 id="components-fans" className="catalog-group-heading">
                Fans
              </h3>
              <p className="section-note">
                For a panel only: behind a tray's faceplate, a fan would run into the tray. A panel fits four. Check a fan's
                voltage before you plug it in: a 5V fan can run from a USB port, a 12V one can't. Fans aren't counted in the
                rack's watts.
              </p>
              <table className="spec-table" aria-labelledby="components-fans">
                <thead>
                  <tr>
                    <th className="select-col">In build</th>
                    <th>Name</th>
                    <th className="numeric">Width on the face (mm)</th>
                    <th>Fits</th>
                  </tr>
                </thead>
                <tbody>
                  {fans.map((k) => (
                    <tr key={k.id}>
                      <td className="select-col">
                        <input
                          type="checkbox"
                          className="build-select"
                          checked={offeredCabling.has(k.id)}
                          onChange={() => onToggleCabling(k.id, offeredCabling)}
                          aria-label={`Use ${k.name} in my build`}
                        />
                      </td>
                      <td>
                        <span className="item-name">{k.name}</span>
                        <span className="item-note">{componentDescription(k.id)}</span>
                      </td>
                      <td className="numeric">{k.widthMm}</td>
                      <td>Panel</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </details>
      </section>

      <section className="catalog-section" aria-labelledby="devices-heading">
        <h2 id="devices-heading">Devices</h2>
        <p className="section-note">
          Placed on a shelf, not directly in the rack — each device's own
          depth and weight are what get checked against whichever shelf
          it's on. Every number comes from the manufacturer's spec sheet,
          linked on each row. Tick the devices you own to make them
          available on the Build page; your picks are saved in this browser.
        </p>

        <div className="catalog-search">
          <label htmlFor="device-search">Search devices</label>
          <input
            id="device-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, maker, line or category — e.g. tiny, switches, firewalls"
            autoComplete="off"
          />
        </div>
        <p className="sr-only" aria-live="polite">
          {resultsAnnouncement}
        </p>

        <div className="catalog-selection">
          {selectedTotal > 0 && (
            <button
              ref={deselectRef}
              type="button"
              className="link-button"
              onClick={() => {
                focusNext.current = "undo";
                onClearDevices((listedDevices ?? []).map((d) => d.id));
              }}
            >
              Deselect all ({selectedTotal})
            </button>
          )}
          <span role="status">
            {clearedTotal > 0 && `${clearedTotal} device${clearedTotal === 1 ? "" : "s"} deselected.`}
          </span>
          {clearedTotal > 0 && (
            <button
              ref={undoRef}
              type="button"
              className="link-button"
              aria-label="Undo deselect all"
              onClick={() => {
                focusNext.current = "deselect";
                onUndoClearDevices();
              }}
            >
              Undo
            </button>
          )}
        </div>

        {categories.length > 1 && (
          <nav className="catalog-jump" aria-label="Device categories">
            <ul>
              {categories.map((c) => (
                <li key={c.category}>
                  <a href={`#devices-${c.category}`} onClick={() => setOpen(c.category, true)}>
                    <CategorySwatch category={c.category} />
                    {c.label} <span className="catalog-group-count">{c.count}</span>
                    <SelectedCount count={selectedIn(c)} />
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {!error && devices === null && <p className="state-message">Loading devices…</p>}
        {listedDevices !== null && listedDevices.length === 0 && (
          <p className="state-message">No devices in the catalog yet.</p>
        )}
        {listedDevices !== null && listedDevices.length > 0 && matching !== null && matching.length === 0 && (
          <p className="state-message">
            No devices match “{query.trim()}”.{" "}
            <button type="button" className="link-button" onClick={() => setQuery("")}>
              Clear the search
            </button>
          </p>
        )}
        {categories.map((category) => (
          <details
            key={category.category}
            className="catalog-category"
            open={isOpen(category.category)}
            onToggle={(e) => {
              if (!searching) setOpen(category.category, e.currentTarget.open);
            }}
          >
            <summary className="catalog-category-summary">
              <h3 id={`devices-${category.category}`} className="catalog-category-heading">
                <CategorySwatch category={category.category} />
                {category.label}{" "}
                <span className="catalog-group-count">
                  {category.count} device{category.count === 1 ? "" : "s"}
                </span>
                <SelectedCount count={selectedIn(category)} />
              </h3>
            </summary>
            {category.manufacturers.map((group) => {
              const headingId = `devices-${category.category}-${group.manufacturer.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
              return (
                <div key={group.manufacturer} className="catalog-group">
                  <h4 id={headingId} className="catalog-group-heading">
                    {group.manufacturer}{" "}
                    <span className="catalog-group-count">
                      {group.devices.length} device{group.devices.length === 1 ? "" : "s"}
                    </span>
                  </h4>
                  <table className="spec-table" aria-labelledby={headingId}>
                    <thead>
                      <tr>
                        <th className="select-col">In build</th>
                        <th>Name</th>
                        <th className="numeric">Width (mm)</th>
                        <th className="numeric">Depth (mm)</th>
                        <th className="numeric">U</th>
                        <th className="numeric">Weight (kg)</th>
                        <th className="numeric">Wattage (W)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.devices.map((d) => (
                        <tr key={d.id}>
                          <td className="select-col">
                            <input
                              type="checkbox"
                              className="build-select"
                              checked={selectedDeviceIds.has(d.id)}
                              onChange={() => onToggleDevice(d.id)}
                              aria-label={`Use ${d.name} in my build`}
                            />
                          </td>
                          <td>
                            <span className="item-name">{d.name}</span>
                            <span className="item-manufacturer">
                              {d.productLine}
                              {d.productLine && d.sourceUrl && " · "}
                              {d.sourceUrl && (
                                <a href={d.sourceUrl} target="_blank" rel="noopener noreferrer">
                                  spec sheet<span className="sr-only"> for {d.name} (opens in a new tab)</span>
                                </a>
                              )}
                            </span>
                          </td>
                          <td className="numeric">
                            {d.widthMm !== null ? (
                              d.widthMm
                            ) : (
                              <span className="unmeasured" title="No published width, so the faceplate can't cut an opening for it">
                                no cutout
                              </span>
                            )}
                          </td>
                          <td className="numeric">{d.depthMm}</td>
                          <td className="numeric">{d.uHeight}</td>
                          <td className="numeric">
                            {d.weightKg === null ? (
                              <span className="unmeasured" title="The manufacturer doesn't publish a weight">
                                —
                              </span>
                            ) : (
                              d.weightKg
                            )}
                          </td>
                          <td className="numeric">{d.wattage}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </details>
        ))}
      </section>
    </>
  );
}
