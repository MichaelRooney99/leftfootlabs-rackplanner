import { expect, it } from "vitest";
import { EMPTY, addDevice } from "./diagram";
import { pictureBox, pictureScale } from "./picture";

it("fits everything, with a margin", () => {
  const d = addDevice(addDevice(EMPTY, "router", { x: -100, y: 20 }), "server", { x: 300, y: 400 });
  expect(pictureBox(d.devices)).toEqual({ x: -140, y: -20, width: 660, height: 540 });
});

it("is twice the size, until that's too big to draw", () => {
  expect(pictureScale({ x: 0, y: 0, width: 600, height: 400 })).toBe(2);
  expect(pictureScale({ x: 0, y: 0, width: 10000, height: 400 })).toBe(0.8);
});
