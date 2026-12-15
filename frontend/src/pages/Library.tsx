import { useEffect, useState } from "react";
import { fetchDevices, fetchShelves, type Device, type Shelf } from "../lib/api";
import { offeredShelfIds } from "../lib/buildSelection";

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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchShelves(), fetchDevices()])
      .then(([shelfData, deviceData]) => {
        setShelves(shelfData);
        setDevices(deviceData);
      })
      .catch((err) => setError(err.message));
  }, []);

  // Retired shelves stay in the data so old layouts still load, but the
  // catalog only lists what can be picked.
  const listedShelves = shelves?.filter((s) => !s.isRetired) ?? null;
  const offered = shelves ? offeredShelfIds(savedShelfIds, shelves) : new Set<string>();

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
          it's on. Tick the devices you own to make them available on the
          Build page; your picks are saved in this browser.
        </p>
        {!error && devices === null && <p className="state-message">Loading devices…</p>}
        {devices !== null && devices.length === 0 && (
          <p className="state-message">No devices in the catalog yet.</p>
        )}
        {devices !== null && devices.length > 0 && (
          <table className="spec-table">
            <thead>
              <tr>
                <th className="select-col">In build</th>
                <th>Name</th>
                <th className="numeric">U</th>
                <th className="numeric">Depth (mm)</th>
                <th className="numeric">Weight (kg)</th>
                <th className="numeric">Wattage (W)</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.id}>
                  <td className="select-col">
                    {/* Kit items ship with a shelf rather than being
                        placed on one, so there's nothing to pick. */}
                    {!d.isKitItem && (
                      <input
                        type="checkbox"
                        className="build-select"
                        checked={selectedDeviceIds.has(d.id)}
                        onChange={() => onToggleDevice(d.id)}
                        aria-label={`Use ${d.name} in my build`}
                      />
                    )}
                  </td>
                  <td>
                    <span className="item-name">
                      {d.name}
                      {d.isKitItem && <span className="kit-badge">kit</span>}
                    </span>
                    {d.manufacturer && <span className="item-manufacturer">{d.manufacturer}</span>}
                  </td>
                  <td className="numeric">{d.uHeight}</td>
                  <td className="numeric">{d.depthMm}</td>
                  <td className="numeric">{d.weightKg}</td>
                  <td className="numeric">{d.wattage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
