import { describe, expect, it } from "vitest";
import { DEVICE_SIZE as DEVICE, type Cable, type Device } from "./diagram";
import { bringIntoView, cableLine, cableOffsets, deviceAt, fitView, freeSpot, resizeBox, toMap, zoomAt } from "./geometry";

const device = (id: string, x: number, y: number): Device => ({ id, kind: "server", name: id, x, y, ...DEVICE, ports: [] });
const cable = (id: string, a: string, b: string): Cable => ({ id, ends: [{ deviceId: a, portId: id }, { deviceId: b, portId: id }] });

describe("zoomAt", () => {
  it("keeps the point under the cursor still", () => {
    const view = { x: 10, y: -20, scale: 1 };
    const at = { x: 200, y: 120 };
    const zoomed = zoomAt(view, at, 1.7);
    expect(toMap(zoomed, at).x).toBeCloseTo(toMap(view, at).x);
    expect(toMap(zoomed, at).y).toBeCloseTo(toMap(view, at).y);
  });

  it("stops at its limits", () => {
    expect(zoomAt({ x: 0, y: 0, scale: 1 }, { x: 0, y: 0 }, 100).scale).toBe(2.5);
    expect(zoomAt({ x: 0, y: 0, scale: 1 }, { x: 0, y: 0 }, 0.001).scale).toBe(0.1);
  });
});

describe("fitView", () => {
  it("puts every device on screen", () => {
    const devices = [device("a", -900, 0), device("b", 1200, 700)];
    const screen = { width: 390, height: 600 };
    const view = fitView(devices, screen);
    const end = toMap(view, { x: screen.width, y: screen.height });
    expect(view.x).toBeLessThanOrEqual(-900);
    expect(end.x).toBeGreaterThanOrEqual(1200 + DEVICE.width);
    expect(end.y).toBeGreaterThanOrEqual(700 + DEVICE.height);
  });

  it("doesn't blow up a single device", () => {
    expect(fitView([device("a", 0, 0)], { width: 1200, height: 800 }).scale).toBe(1);
  });
});

describe("freeSpot", () => {
  it("never puts a new device on top of another", () => {
    let devices: Device[] = [];
    for (let i = 0; i < 25; i++) devices = [...devices, { ...device(`d${i}`, 0, 0), ...freeSpot(devices, { x: 0, y: 0 }) }];
    for (const a of devices) {
      for (const b of devices) {
        if (a === b) continue;
        expect(Math.abs(a.x - b.x) >= DEVICE.width || Math.abs(a.y - b.y) >= DEVICE.height).toBe(true);
      }
    }
  });
});

describe("deviceAt", () => {
  it("finds the one on top", () => {
    const devices = [device("under", 0, 0), device("over", 20, 0)];
    expect(deviceAt(devices, { x: 30, y: 30 })?.id).toBe("over");
    expect(deviceAt(devices, { x: 10, y: 30 })?.id).toBe("under");
    expect(deviceAt(devices, { x: -5, y: 30 })).toBeUndefined();
  });
});

describe("cables on the map", () => {
  it("run from edge to edge", () => {
    const line = cableLine(device("a", 0, 0), device("b", 400, 0));
    expect(line.from).toEqual({ x: DEVICE.width, y: DEVICE.height / 2 });
    expect(line.to).toEqual({ x: 400, y: DEVICE.height / 2 });
  });

  it("still have a position when one device is exactly on the other", () => {
    const { from, to, labels } = cableLine(device("a", 40, 40), device("b", 40, 40));
    for (const p of [from, to, ...labels]) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
  });

  it("sit side by side when they join the same devices, whichever way they were plugged in", () => {
    const [a, b] = [device("a", 0, 0), device("b", 400, 0)];
    const offsets = cableOffsets([cable("1", "a", "b"), cable("2", "b", "a"), cable("3", "a", "b")]);
    const heights = [
      cableLine(a, b, offsets.get("1")).from.y,
      cableLine(b, a, offsets.get("2")).from.y,
      cableLine(a, b, offsets.get("3")).from.y,
    ];
    expect(new Set(heights).size).toBe(3);
  });

  it("stay straight between different devices", () => {
    expect(cableOffsets([cable("1", "a", "b"), cable("2", "a", "c")]).get("1")).toBeCloseTo(0);
  });
});

describe("port names on the map", () => {
  const center = device("a", 0, 0);
  const halfWidth = (name: string) => (name.length * 7.6) / 2;

  it("never go under the device, however long or whatever the angle", () => {
    for (const name of ["2", "WAN", "a long name"]) {
      for (let angle = 0; angle < 360; angle += 15) {
        const far = device("b", Math.cos((angle * Math.PI) / 180) * 900, Math.sin((angle * Math.PI) / 180) * 900);
        const [p] = cableLine(center, far, 0, [name, ""]).labels;
        const clear =
          p.x - halfWidth(name) >= DEVICE.width || p.x + halfWidth(name) <= 0 || p.y - 8 >= DEVICE.height || p.y + 8 <= 0;
        expect(clear, `${name} at ${angle}`).toBe(true);
      }
    }
  });
});

describe("resizeBox", () => {
  const box = { x: 100, y: 100, width: 200, height: 100 };

  it("moves the dragged edge and leaves the opposite one", () => {
    expect(resizeBox(box, { x: 1, y: 0 }, { x: 43, y: 90 })).toEqual({ ...box, width: 240 });
    expect(resizeBox(box, { x: -1, y: -1 }, { x: -40, y: -20 })).toEqual({ x: 60, y: 80, width: 240, height: 120 });
  });

  it("stops before it's too small, without sliding along", () => {
    const small = resizeBox(box, { x: -1, y: -1 }, { x: 900, y: 900 });
    expect(small.x + small.width).toBe(300);
    expect(small.y + small.height).toBe(200);
    expect(small.width).toBeGreaterThanOrEqual(140);
  });
});

describe("bringIntoView", () => {
  const view = { x: 0, y: 0, scale: 1 };
  const screen = { width: 500, height: 400 };

  it("leaves the view alone when the device already shows", () => {
    expect(bringIntoView(view, { x: 100, y: 100, ...DEVICE }, screen)).toEqual(view);
  });

  it("moves just far enough", () => {
    const moved = bringIntoView(view, { x: 450, y: -60, ...DEVICE }, screen);
    expect(moved.x + 500).toBe(450 + DEVICE.width + 24);
    expect(moved.y).toBe(-84);
  });
});
