import { describe, expect, it } from "vitest";
import {
  EMPTY, addDevice, addPort, cableOn, connect, farEnd, findDevice, moveDevice, suggestPorts,
  removeCable, removeDevice, removePort, renameDevice, renamePort, type Diagram,
} from "./diagram";

const at = { x: 0, y: 0 };
const port = (deviceId: string, n: number) => ({ deviceId, portId: `p${n}` });

// A firewall, a managed switch and two servers, nothing plugged in.
const lab = (): Diagram =>
  (["router", "managed-switch", "server", "server"] as const).reduce((d, kind, i) => addDevice(d, kind, at, `d${i}`), EMPTY);

describe("devices", () => {
  it("start with the ports their kind usually has, and nothing set", () => {
    expect(findDevice(lab(), "d1")?.ports).toHaveLength(8);
    expect(findDevice(lab(), "d0")?.ports.map((p) => p.name)).toEqual(["WAN", "LAN"]);
    expect(findDevice(lab(), "d1")?.ports.every((p) => p.config === undefined)).toBe(true);
  });

  it("get a number when the name is taken", () => {
    expect(lab().devices.map((d) => d.name)).toEqual(["Router", "Switch", "Server", "Server 2"]);
  });

  it("can be moved and renamed, and a blank name keeps the old one", () => {
    expect(findDevice(moveDevice(lab(), "d0", { x: 40, y: 60 }), "d0")).toMatchObject({ x: 40, y: 60 });
    expect(findDevice(renameDevice(lab(), "d0", " OPNsense "), "d0")?.name).toBe("OPNsense");
    expect(findDevice(renameDevice(lab(), "d0", "  "), "d0")?.name).toBe("Router");
  });

  it("take their cables with them", () => {
    const d = connect(connect(lab(), port("d0", 2), port("d1", 1)), port("d1", 2), port("d2", 1), "keep");
    expect(removeDevice(d, "d0").cables.map((c) => c.id)).toEqual(["keep"]);
  });
});

describe("cables", () => {
  it("join two ports and can be followed from either end", () => {
    const d = connect(lab(), port("d0", 2), port("d1", 1), "c");
    const cable = cableOn(d, port("d1", 1))!;
    expect(cable.id).toBe("c");
    expect(farEnd(cable, port("d1", 1))).toEqual(port("d0", 2));
    expect(farEnd(cable, port("d0", 2))).toEqual(port("d1", 1));
  });

  it("don't fit in a used port, a missing port, or the same device twice", () => {
    const d = connect(lab(), port("d0", 2), port("d1", 1));
    expect(connect(d, port("d2", 1), port("d1", 1))).toBe(d);
    expect(connect(d, port("d2", 9), port("d1", 2))).toBe(d);
    expect(connect(d, port("d1", 2), port("d1", 3))).toBe(d);
  });

  it("can be removed", () => {
    expect(removeCable(connect(lab(), port("d0", 2), port("d1", 1), "c"), "c").cables).toEqual([]);
  });
});

describe("ports", () => {
  const suggested = (d: Diagram, from: string, to: string) => suggestPorts(d, from, to).map((p) => p?.name);

  it("suggest the next free one, or nothing when they're all in use", () => {
    const d = connect(lab(), port("d1", 1), port("d2", 1));
    expect(suggested(d, "d1", "d3")).toEqual(["2", "LAN"]);
    expect(suggested(d, "d1", "d2")).toEqual(["2", undefined]);
  });

  it("suggest a router's LAN side, whichever device came first", () => {
    expect(suggested(lab(), "d0", "d1")).toEqual(["LAN", "1"]);
    expect(suggested(lab(), "d1", "d0")).toEqual(["1", "LAN"]);
  });

  it("suggest LAN to WAN between two routers", () => {
    expect(suggested(addDevice(lab(), "router", at, "d4"), "d0", "d4")).toEqual(["LAN", "WAN"]);
  });

  it("can be added, without reusing an ID or a name", () => {
    const two = addPort(addPort(removePort(lab(), port("d1", 3)), "d1"), "d1");
    const ports = findDevice(two, "d1")!.ports;
    expect(new Set(ports.map((p) => p.id)).size).toBe(ports.length);
    expect(new Set(ports.map((p) => p.name)).size).toBe(ports.length);
  });

  it("can be renamed and removed, with whatever is plugged in", () => {
    const d = connect(lab(), port("d0", 2), port("d1", 1));
    expect(findDevice(renamePort(d, port("d0", 2), "igb1"), "d0")?.ports[1].name).toBe("igb1");
    expect(removePort(d, port("d1", 1)).cables).toEqual([]);
  });
});
