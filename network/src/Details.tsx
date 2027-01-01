import { useId, useState } from "react";
import { GUEST_TYPES, describeDevice, isHost, type Device, type Diagram, type GuestType, type Specs } from "./diagram";
import { Help } from "./Help";
import { NameField } from "./NameField";

// "M920q, 6 cores, 32 GB"
export const specSummary = ({ specs }: Device): string =>
  [specs?.model, specs?.cores && `${specs.cores} ${specs.cores === 1 ? "core" : "cores"}`, specs?.memoryGb && `${specs.memoryGb} GB`].filter(Boolean).join(", ");

// The address and the hardware. Closed until someone wants it.
export function Details({ diagram, device, onChange }: { diagram: Diagram; device: Device; onChange: (next: Diagram) => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const computes = isHost(device) || device.kind === "guest";
  const summary = [device.ip, specSummary(device)].filter(Boolean).join(", ");

  const setSpec = (change: Specs) => onChange(describeDevice(diagram, device.id, { specs: { ...device.specs, ...change } }));
  const amount = (label: string, unit: string, key: "cores" | "memoryGb" | "storageGb") => (
    <div className="field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <span className="with-unit">
        <NameField
          id={`${id}-${key}`}
          label={`${label}, ${unit}`}
          value={device.specs?.[key]?.toString() ?? ""}
          canBeBlank
          numeric
          onSave={(text) => {
            const value = Number(text);
            if (text === "" || value > 0) setSpec({ [key]: text === "" ? undefined : value });
          }}
        />
        <span className="dim">{unit}</span>
      </span>
    </div>
  );

  return (
    <section className="details">
      <button type="button" className="details-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span>Details</span>
        <span className="dim">{summary || "None yet"}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d={open ? "M2 8l4-4 4 4" : "M2 4l4 4 4-4"} />
        </svg>
      </button>
      {open && (
        <div className="details-fields" id={id}>
          {device.kind === "guest" && (
            <div className="field">
              <label htmlFor={`${id}-type`}>Type</label>
              <select
                id={`${id}-type`}
                value={device.guestType ?? "VM"}
                onChange={(e) => onChange(describeDevice(diagram, device.id, { guestType: e.target.value as GuestType }))}
              >
                {GUEST_TYPES.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </div>
          )}
          <div className="field">
            <Help topic="ip" htmlFor={`${id}-ip`} />
            <NameField
              id={`${id}-ip`}
              label="IP address"
              value={device.ip ?? ""}
              canBeBlank
              onSave={(ip) => onChange(describeDevice(diagram, device.id, { ip: ip || undefined }))}
            />
          </div>
          {device.kind !== "guest" && (
            <div className="field">
              <label htmlFor={`${id}-model`}>Model</label>
              <NameField id={`${id}-model`} label="Model" value={device.specs?.model ?? ""} canBeBlank onSave={(model) => setSpec({ model: model || undefined })} />
            </div>
          )}
          {computes && (
            <div className="amounts">
              {amount("CPU", "cores", "cores")}
              {amount("Memory", "GB", "memoryGb")}
              {amount("Storage", "GB", "storageGb")}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
