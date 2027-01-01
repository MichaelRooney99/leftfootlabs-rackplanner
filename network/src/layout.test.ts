import { describe, expect, it } from "vitest";
import { EMPTY, addDevice, connect, findDevice, setHost, type DeviceKind, type Diagram } from "./diagram";
import { deviceAt } from "./geometry";
import { layOut, removeAndKeepGuests, takeOut } from "./layout";

const build = (...kinds: DeviceKind[]) => kinds.reduce<Diagram>((d, kind, i) => addDevice(d, kind, { x: i * 400, y: 0 }, `d${i}`), EMPTY);
// A server running a router and three virtual machines.
const node = () => ["d1", "d2", "d3", "d4"].reduce((d, id) => setHost(d, id, "d0"), build("server", "router", "guest", "guest", "guest"));
const placed = (d: Diagram, id: string) => layOut(d).find((device) => device.id === id)!;

describe("devices inside a device", () => {
  it("fit inside it without touching each other", () => {
    const host = placed(node(), "d0");
    const guests = ["d1", "d2", "d3", "d4"].map((id) => placed(node(), id));
    for (const g of guests) {
      expect(g.x).toBeGreaterThan(host.x);
      expect(g.x + g.width).toBeLessThan(host.x + host.width);
      expect(g.y + g.height).toBeLessThan(host.y + host.height);
      for (const other of guests) {
        if (other !== g) expect(g.x + g.width <= other.x || other.x + other.width <= g.x || g.y + g.height <= other.y || other.y + other.height <= g.y).toBe(true);
      }
    }
  });

  it("sit side by side in a wider host", () => {
    const d = node();
    const wide = { ...d, devices: d.devices.map((device) => (device.id === "d0" ? { ...device, width: 400 } : device)) };
    expect(placed(wide, "d1").y).toBe(placed(wide, "d2").y);
    expect(placed(wide, "d0").height).toBeLessThan(placed(d, "d0").height);
  });

  it("are the ones you pick when you press on them", () => {
    const guest = placed(node(), "d2");
    expect(deviceAt(layOut(node()), { x: guest.x + 5, y: guest.y + 5 })?.id).toBe("d2");
  });

  it("only go in hardware, and only if they can run on it", () => {
    const d = build("server", "guest", "managed-switch", "guest");
    expect(setHost(d, "d2", "d0")).toBe(d);
    expect(setHost(d, "d1", "d2")).toBe(d);
    expect(setHost(d, "d1", "d3")).toBe(d);
  });

  it("don't need a cable to their own host", () => {
    const d = setHost(build("server", "guest"), "d1", "d0");
    expect(connect(d, { deviceId: "d0", portId: "p1" }, { deviceId: "d1", portId: "p1" })).toBe(d);
  });

  it("can be taken out, and outlive their host", () => {
    expect(findDevice(takeOut(node(), "d1", { x: 9, y: 9 }), "d1")).toMatchObject({ x: 9, y: 9, hostId: undefined });
    const without = removeAndKeepGuests(node(), "d0");
    expect(without.devices.map((device) => device.hostId)).toEqual([undefined, undefined, undefined, undefined]);
  });
});
