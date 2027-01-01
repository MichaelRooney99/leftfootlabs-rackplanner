import { describe, expect, it } from "vitest";
import { checkDiagram } from "./checks";
import { EMPTY, addDevice, addNetwork, connect, editNetwork, editPort, removeNetwork, type Diagram } from "./diagram";
import { lostVlans, newProblems } from "./effects";

const at = { x: 0, y: 0 };
const port = (deviceId: string, n: number) => ({ deviceId, portId: `p${n}` });
const set = (d: Diagram, id: string, n: number, native?: number, tagged: number[] = []) =>
  editPort(d, port(id, n), { config: native === undefined ? undefined : { native, tagged } });

// A router and a switch joined by a trunk that carries VLAN 10, which port 3
// is also on.
const base = () => {
  let d = addNetwork(addDevice(addDevice(EMPTY, "router", at, "r"), "managed-switch", at, "s"));
  d = connect(d, port("r", 2), port("s", 1));
  return set(set(set(d, "r", 2, 1, [10]), "s", 1, 1, [10]), "s", 3, 10);
};

describe("newProblems", () => {
  const between = (before: Diagram, after: Diagram) => newProblems(checkDiagram(before), checkDiagram(after));

  it("finds what a change just broke", () => {
    expect(between(base(), set(base(), "s", 1, 1, []))).toEqual([]); // one VLAN is all an access port needs
    expect(between(base(), set(base(), "s", 1, 10, []))).toMatchObject([{ level: "mismatch" }]);
  });

  it("doesn't repeat a problem that was already there", () => {
    const broken = set(base(), "s", 1, 10, []);
    expect(between(broken, set(broken, "s", 3, 1))).toEqual([]);
  });
});

describe("lostVlans", () => {
  it("says where a removed VLAN came off", () => {
    const [message, ...rest] = lostVlans(base(), removeNetwork(base(), 10));
    expect(rest).toEqual([]);
    expect(message).toContain("Router port LAN; Switch ports 1, 3");
  });

  it("says when a port goes back to not set", () => {
    expect(lostVlans(base(), set(base(), "s", 3))).toEqual([expect.stringContaining("It was on VLAN 10")]);
  });

  it("is quiet when nothing really changed", () => {
    expect(lostVlans(base(), editNetwork(base(), 10, { vlan: 99 }))).toEqual([]);
    expect(lostVlans(set(base(), "s", 4, 1), set(base(), "s", 4))).toEqual([]);
    expect(lostVlans(base(), base())).toEqual([]);
  });
});
