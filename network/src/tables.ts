// The drawing as tables: what there is, how it's connected, and which
// addresses are taken.

import { isBroken } from "./checkLevels";
import { checkDiagram, configAt } from "./checks";
import { cableOn, findDevice, findPort, isWireless, kindLabel, type Diagram, type PortRef } from "./diagram";
import { vlanSummary } from "./ports";
import { parseCidr, subnetFacts } from "./subnets";

export interface Table {
  id: string;
  title: string;
  note: string;
  columns: string[];
  numeric: number[]; // columns that line up on the right
  rows: string[][];
}

const gb = (amount?: number) => (amount ? `${amount} GB` : "");

function devices(d: Diagram): Table {
  return {
    id: "devices",
    title: "Devices",
    note: "Everything on the map, and what each one runs on.",
    columns: ["Name", "Type", "Runs on", "IP address", "Model", "Cores", "Memory", "Storage", "Ports in use"],
    numeric: [5, 6, 7, 8],
    rows: d.devices.map((device) => {
      const ports = device.ports.filter((port) => !port.wlan && !port.radio);
      const used = ports.filter((port) => cableOn(d, { deviceId: device.id, portId: port.id })).length;
      return [
        device.name,
        kindLabel(device),
        device.hostId ? (findDevice(d, device.hostId)?.name ?? "") : "",
        device.ip ?? "",
        device.specs?.model ?? "",
        device.specs?.cores?.toString() ?? "",
        gb(device.specs?.memoryGb),
        gb(device.specs?.storageGb),
        `${used} of ${ports.length}`,
      ];
    }),
  };
}

function connections(d: Diagram): Table {
  const broken = new Set(checkDiagram(d).flatMap((check) => (isBroken(check) && check.on.type === "cable" ? check.on.id : [])));
  const end = (ref: PortRef) => {
    const port = findPort(d, ref);
    return [findDevice(d, ref.deviceId)?.name ?? "", `${port?.name ?? ""}${port?.description ? ` (${port.description})` : ""}`];
  };
  return {
    id: "connections",
    title: "Connections",
    note: "Which port goes where. A star marks the untagged VLAN.",
    columns: ["From", "Port", "To", "Port", "VLANs", "Kind"],
    numeric: [],
    rows: d.cables.map((cable) => {
      const config = configAt(d, cable.ends[0]) ?? configAt(d, cable.ends[1]);
      const vlans = broken.has(cable.id) ? "The ends don't agree" : config ? vlanSummary(config) : "";
      return [...end(cable.ends[0]), ...end(cable.ends[1]), vlans, isWireless(d, cable) ? "Wireless" : "Cable"];
    }),
  };
}

function vlans(d: Diagram): Table {
  const on = (vlan: number) =>
    d.devices.flatMap((device) => {
      const names = (wlan: boolean) =>
        device.ports
          .filter(({ config, wlan: isWlan }) => Boolean(isWlan) === wlan && config && (config.native === vlan || config.tagged.includes(vlan) || config.alsoUntagged?.includes(vlan)))
          .map((port) => port.name);
      const wired = names(false);
      return [...(wired.length > 0 ? [`${device.name} ${wired.join(", ")}`] : []), ...names(true).map((name) => `Wi-Fi ${name}`)];
    });
  return {
    id: "vlans",
    title: "VLANs",
    note: "Each network, its addresses, and the ports that carry it.",
    columns: ["VLAN", "Name", "Subnet", "Gateway", "Devices it fits", "Set on"],
    numeric: [0, 4],
    rows: d.networks.map((network) => {
      const facts = network.cidr ? subnetFacts(network.cidr) : null;
      return [
        String(network.vlan),
        network.name,
        network.cidr ?? "",
        network.gateway ?? "",
        facts ? facts.devices.toLocaleString("en-US") : "",
        on(network.vlan).join("; "),
      ];
    }),
  };
}

const ipNumber = (ip: string): number | null => parseCidr(`${ip}/32`)?.first ?? null;

function addresses(d: Diagram): Table {
  const ranges = [
    ...d.networks.map((network) => ({ name: `${network.vlan} ${network.name}`, cidr: network.cidr })),
    { name: "WAN side", cidr: d.wanCidr },
  ].flatMap(({ name, cidr }) => {
    const range = cidr ? parseCidr(cidr) : null;
    return range ? [{ name, ...range }] : [];
  });
  const taken = d.devices.flatMap((device) => (device.ip ? [{ ip: device.ip, name: device.name }] : []));
  const gateways = d.networks.flatMap(({ gateway, name }) =>
    gateway && !taken.some((entry) => entry.ip === gateway) ? [{ ip: gateway, name: `Gateway for ${name}` }] : []
  );
  return {
    id: "addresses",
    title: "Addresses",
    note: "Every address written down so far, in order.",
    columns: ["IP address", "Used by", "Network"],
    numeric: [],
    rows: [...taken, ...gateways]
      .map((entry) => ({ ...entry, number: ipNumber(entry.ip) }))
      .sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.name.localeCompare(b.name))
      .map(({ ip, name, number }) => {
        const network = number === null ? undefined : ranges.find((range) => number >= range.first && number <= range.last);
        return [ip, name, network?.name ?? (number === null ? "Not an address" : "Not in any subnet here")];
      }),
  };
}

export const buildTables = (d: Diagram): Table[] => [devices(d), connections(d), vlans(d), addresses(d)];

// A spreadsheet treats a cell that starts like a formula as one, so those get
// an apostrophe in front.
const cell = (text: string): string => {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const toCsv = (table: Table): string => [table.columns, ...table.rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
