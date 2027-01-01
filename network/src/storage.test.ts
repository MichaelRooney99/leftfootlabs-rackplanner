import { describe, expect, it } from "vitest";
import { EMPTY, addDevice, addNetwork, connect } from "./diagram";
import { fromFile, toFile } from "./storage";

const at = { x: 0, y: 0 };
const drawing = connect(
  addDevice(addDevice(addNetwork(EMPTY), "router", at, "a"), "managed-switch", at, "b"),
  { deviceId: "a", portId: "p2" },
  { deviceId: "b", portId: "p1" },
  "c"
);

describe("saved drawings", () => {
  it("come back the same", () => {
    expect(fromFile(toFile(drawing))).toEqual(drawing);
  });

  it("are refused when they're something else", () => {
    for (const bad of ["", "not json", "null", "[]", "{}", JSON.stringify({ app: "leftfootlabs-network", version: 1 })]) {
      expect(fromFile(bad)).toBeNull();
    }
  });

  it("drop a cable to a device that isn't there", () => {
    const broken = { ...drawing, devices: drawing.devices.slice(0, 1) };
    expect(fromFile(toFile(broken))?.cables).toEqual([]);
  });
});
