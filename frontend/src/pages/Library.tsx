import { useEffect, useMemo, useState } from "react";
import { fetchDevices, fetchKeystones, fetchShelves, type Device, type DeviceCategory, type Keystone, type Shelf } from "../lib/api";
import { offeredShelfIds } from "../lib/buildSelection";
import { groupByCategory, matchesQuery } from "../lib/catalogSearch";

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
  // Shelves picked for the Build page, or null if none have been picked
  // yet (then the standard ones — the leftfootLabs trays — are offered).
  savedShelfIds: Set<string> | null;
  onToggleShelf: (shelfId: string, offered: Set<string>) => void;
}

export function Library({ selectedDeviceIds, onToggleDevice, savedShelfIds, onToggleShelf }: LibraryProps) {
  const [shelves, setShelves] = useState<Shelf[] | null>(null);
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [keystones, setKeystones] = useState<Keystone[] | null>(null);
  // Categories the visitor has folded shut. Not saved: every visit starts
  // with everything open.
  const [collapsed, setCollapsed] = useState<Set<DeviceCategory>>(new Set());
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

  // The rack kit is a product record, not something you place on a shelf,
  // so the Catalog doesn't list it. It stays in the data (and the API).
  const listedDevices = useMemo(() => devices?.filter((d) => !d.isKitItem) ?? null, [devices]);
  const matching = useMemo(() => listedDevices?.filter((d) => matchesQuery(d, query)) ?? null, [listedDevices, query]);
  const categories = useMemo(() => (matching ? groupByCategory(matching) : []), [matching]);
  // A search opens every category it matches, whatever was folded.
  const searching = query.trim() !== "";
  const isOpen = (category: DeviceCategory) => searching || !collapsed.has(category);
  const setOpen = (category: DeviceCategory, open: boolean) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (open) next.delete(category);
      else next.add(category);
      return next;
    });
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
          Tick the tray depths you print to make them available on the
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
                  <td className="numeric">{s.maxDepthMm}</td>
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

        {categories.length > 1 && (
          <nav className="catalog-jump" aria-label="Device categories">
            <ul>
              {categories.map((c) => (
                <li key={c.category}>
                  <a href={`#devices-${c.category}`} onClick={() => setOpen(c.category, true)}>
                    {c.label} <span className="catalog-group-count">{c.count}</span>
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
                {category.label}{" "}
                <span className="catalog-group-count">
                  {category.count} device{category.count === 1 ? "" : "s"}
                </span>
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

      <section className="catalog-section" aria-labelledby="keystones-heading">
        <h2 id="keystones-heading">Keystones</h2>
        <p className="section-note">
          Snap-in jacks that sit in a faceplate beside your devices — always available on the Build page, so there's
          nothing to pick here. Every keystone shares one standard face; the faceplate prints a cage for each.
        </p>
        {!error && keystones === null && <p className="state-message">Loading keystones…</p>}
        {keystones !== null && keystones.length === 0 && <p className="state-message">No keystones in the catalog yet.</p>}
        {keystones !== null && keystones.length > 0 && (
          <table className="spec-table">
            <thead>
              <tr>
                <th>Name</th>
                <th className="numeric">Width (mm)</th>
                <th className="numeric">Height (mm)</th>
                <th className="numeric">Jacks</th>
              </tr>
            </thead>
            <tbody>
              {keystones.map((k) => (
                <tr key={k.id}>
                  <td>
                    <span className="item-name">{k.name}</span>
                  </td>
                  <td className="numeric">{k.widthMm}</td>
                  <td className="numeric">{k.heightMm}</td>
                  <td className="numeric">{k.stackCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
