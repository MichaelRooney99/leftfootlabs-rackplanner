import { describe, expect, it } from "vitest";
import { checkDiagram, configAt } from "./checks";
import { EMPTY, addDevice, addPort, connect, editNetwork, editPort, type DeviceKind, type Diagram } from "./diagram";
import type { PortConfig } from "./ports";

const at = { x: 0, y: 0 };
const port = (deviceId: string, n: number) => ({ deviceId, portId: `p${n}` });
const build = (devices: Record<string, DeviceKind>) =>
  Object.entries(devices).reduce<Diagram>((d, [id, kind]) => addDevice(d, kind, at, id), EMPTY);
const set = (d: Diagram, id: string, n: number, config: PortConfig) => editPort(d, port(id, n), { config });
const levels = (d: Diagram) => checkDiagram(d).map((check) => check.level);

const trunk: PortConfig = { native: 1, tagged: [20, 30] };

// A firewall, a managed switch, an unmanaged PoE switch and an access point
// with one WLAN on VLAN 30, all in a row.
const house = (switchPort: PortConfig) => {
  let d = build({ fw: "router", sw: "managed-switch", poe: "switch", ap: "ap" });
  d = connect(connect(connect(d, port("fw", 2), port("sw", 2)), port("sw", 4), port("poe", 5)), port("poe", 1), port("ap", 1));
  return set(set(set(set(d, "fw", 2, trunk), "sw", 2, trunk), "sw", 4, switchPort), "ap", 2, { native: 30, tagged: [] });
};

describe("checkDiagram", () => {
  it("has nothing to say about an empty drawing, or one with nothing set", () => {
    expect(checkDiagram(EMPTY)).toEqual([]);
    expect(checkDiagram(connect(build({ a: "managed-switch", b: "server" }), port("a", 1), port("b", 1)))).toEqual([]);
  });

  it("is happy when a WLAN's VLAN is tagged all the way", () => {
    expect(levels(house(trunk))).toEqual([]);
  });

  it("finds a WLAN whose VLAN isn't tagged, through an unmanaged switch", () => {
    const [check, ...rest] = checkDiagram(house({ native: 1, tagged: [20] }));
    expect(rest).toEqual([]);
    expect(check).toMatchObject({ level: "stops", vlans: [30], on: { type: "device", id: "ap" } });
    expect(check.message).toContain("Switch, port 4");
  });

  it("finds a VLAN missing from the trunk to the firewall", () => {
    const d = set(house(trunk), "sw", 2, { native: 1, tagged: [20] });
    expect(checkDiagram(d)).toMatchObject([{ level: "stops", vlans: [30], on: { type: "cable" } }]);
  });

  it("finds VLAN 1 left on a port", () => {
    expect(levels(set(build({ sw: "managed-switch" }), "sw", 5, { native: 20, tagged: [], alsoUntagged: [1] }))).toEqual(["leftover"]);
  });

  it("says it once when several ports have the same problem", () => {
    const leftover = { native: 20, tagged: [], alsoUntagged: [1] };
    const d = [3, 4, 5].reduce((now, n) => set(now, "sw", n, leftover), build({ sw: "managed-switch" }));
    expect(checkDiagram(d).map((check) => check.title)).toEqual(["Switch, ports 3, 4, 5"]);
  });

  it("finds the same subnet on both sides of the router", () => {
    const d = { ...editNetwork(EMPTY, 1, { cidr: "192.168.1.0/24" }), wanCidr: "192.168.1.0/24" };
    expect(checkDiagram(d)).toMatchObject([{ level: "overlap", on: { type: "networks" } }]);
  });

  it("puts notes after problems", () => {
    let d = build({ a: "managed-switch", b: "server", c: "server" });
    d = connect(connect(d, port("a", 1), port("b", 1)), port("a", 2), port("c", 1));
    d = set(set(d, "a", 1, trunk), "b", 1, { native: 1, tagged: [] });
    d = set(set(d, "a", 2, { native: 20, tagged: [] }), "c", 1, { native: 30, tagged: [] });
    expect(levels(d)).toEqual(["mismatch", "note"]);
  });

  it("survives unmanaged switches wired in a circle", () => {
    let d = addPort(build({ a: "switch", b: "switch", ap: "ap" }), "a");
    d = connect(connect(connect(d, port("a", 1), port("b", 1)), port("a", 2), port("b", 2)), port("ap", 1), port("a", 3));
    d = set(d, "ap", 2, { native: 30, tagged: [] });
    expect(checkDiagram(d)).toEqual([]);
    expect(configAt(d, port("a", 1))).toBeUndefined();
  });
});

describe("configAt", () => {
  it("sees what an unmanaged switch passes along", () => {
    expect(configAt(house(trunk), port("poe", 1))).toEqual(trunk);
  });
});
