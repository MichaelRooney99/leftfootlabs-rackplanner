import { expect, it } from "vitest";
import { record, redo, startHistory, undo } from "./history";

it("steps back and forward", () => {
  const h = record(record(startHistory("a"), "b"), "c");
  expect(undo(h).present).toBe("b");
  expect(redo(undo(h)).present).toBe("c");
  expect(undo(undo(undo(h))).present).toBe("a");
});

it("forgets what was undone once something new happens", () => {
  const h = record(undo(record(startHistory("a"), "b")), "c");
  expect(redo(h).present).toBe("c");
  expect(undo(h).present).toBe("a");
});

it("ignores a change that changed nothing", () => {
  const h = startHistory("a");
  expect(record(h, "a")).toBe(h);
});
