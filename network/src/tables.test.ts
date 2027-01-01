import { describe, expect, it } from "vitest";
import { EMPTY, addDevice, connect, describeDevice, editNetwork, editPort, renameDevice, setHost, type Diagram } from "./diagram";
import { buildTables, toCsv } from "./tables";

const at = { x: 0, y: 0 };
const port = (deviceId: string, n: number) => ({ deviceId, portId: `p${n}` });
const table = (d: Diagram, id: string) => buildTables(d).find((t) => t.id === id)!;
// A row as { column: value }, leaving out the blanks.
const rows = (d: Diagram, id: string) => {
  const { columns, rows: all } = table(d, id);
  return all.map((row) => Object.fromEntries(columns.map((column, i) => [column, row[i]]).filter(([, value]) => value)));
};

const home = () => {
  let d = editNetwork(EMPTY, 1, { cidr: "10.0.0.0/24", gateway: "10.0.0.1" });
  d = addDevice(addDevice(addDevice(d, "managed-switch", at, "sw"), "server", at, "srv"), "guest", at, "vm");
  d = setHost(d, "vm", "srv");
  d = describeDevice(d, "srv", { ip: "10.0.0.20", specs: { model: "M920q", cores: 6, memoryGb: 32 } });
  d = describeDevice(d, "vm", { ip: "10.0.0.3", guestType: "LXC" });
  d = editPort(d, port("sw", 2), { config: { native: 1, tagged: [] }, description: "To the server" });
  return connect(d, port("sw", 2), port("srv", 1));
};

describe("tables", () => {
  it("list the devices, and what runs on what", () => {
    expect(rows(home(), "devices")).toEqual([
      { Name: "Switch", Type: "Managed switch", "Ports in use": "1 of 5" },
      { Name: "Server", Type: "Server", "IP address": "10.0.0.20", Model: "M920q", Cores: "6", Memory: "32 GB", "Ports in use": "1 of 1" },
      { Name: "VM", Type: "LXC", "Runs on": "Server", "IP address": "10.0.0.3", "Ports in use": "0 of 1" },
    ]);
  });

  it("list the connections", () => {
    expect(table(home(), "connections").rows).toEqual([["Switch", "2 (To the server)", "Server", "LAN", "1*", "Cable"]]);
  });

  it("list the VLANs and where they're set", () => {
    expect(table(home(), "vlans").rows).toEqual([["1", "Default", "10.0.0.0/24", "10.0.0.1", "254", "Switch 2"]]);
  });

  it("put the addresses in number order, with the gateways", () => {
    expect(table(home(), "addresses").rows).toEqual([
      ["10.0.0.1", "Gateway for Default", "1 Default"],
      ["10.0.0.3", "VM", "1 Default"],
      ["10.0.0.20", "Server", "1 Default"],
    ]);
  });

  it("say when an address doesn't fit anywhere", () => {
    const d = describeDevice(describeDevice(home(), "vm", { ip: "192.168.9.9" }), "srv", { ip: "soon" });
    expect(table(d, "addresses").rows.slice(1)).toEqual([
      ["192.168.9.9", "VM", "Not in any subnet here"],
      ["soon", "Server", "Not an address"],
    ]);
  });
});

describe("toCsv", () => {
  it("keeps commas and quotes inside one cell", () => {
    const d = renameDevice(home(), "sw", 'The "big" one, upstairs');
    expect(toCsv(table(d, "devices"))).toContain('"The ""big"" one, upstairs",Managed switch');
  });

  it("doesn't let a name run as a formula", () => {
    expect(toCsv(table(renameDevice(home(), "sw", "=1+1"), "devices"))).toContain("'=1+1,");
  });
});
