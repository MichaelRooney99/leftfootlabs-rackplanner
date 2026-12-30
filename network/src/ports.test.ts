import { describe, expect, it } from "vitest";
import { checkLink, taggedVlans, type PortConfig } from "./ports";

const access = (vlan: number): PortConfig => ({ mode: "access", vlan });
const trunk = (native: number, ...tagged: number[]): PortConfig => ({ mode: "trunk", native, tagged });
const summary = (a?: PortConfig, b?: PortConfig) => checkLink(a, b).map(({ level, vlans }) => ({ level, vlans }));

describe("checkLink", () => {
  it("says nothing when an end has nothing set", () => {
    expect(summary(undefined, undefined)).toEqual([]);
    expect(summary(trunk(10, 20), undefined)).toEqual([]);
    expect(summary(undefined, access(20))).toEqual([]);
  });

  it("says nothing when the ends agree", () => {
    expect(summary(access(10), access(10))).toEqual([]);
    expect(summary(trunk(10, 20, 30), trunk(10, 30, 20))).toEqual([]);
  });

  it("flags two trunks with different native VLANs", () => {
    expect(summary(trunk(10), trunk(20))).toEqual([{ level: "mismatch", vlans: [10, 20] }]);
  });

  it("flags a VLAN tagged on one trunk only", () => {
    expect(summary(trunk(10, 20, 30), trunk(10, 20))).toEqual([{ level: "stops", vlans: [30] }]);
  });

  it("flags two access ports in different VLANs", () => {
    expect(summary(access(10), access(20))).toEqual([{ level: "mismatch", vlans: [10, 20] }]);
  });

  it("notes that only the native VLAN gets from a trunk to an access port", () => {
    expect(summary(access(10), trunk(10, 20, 30))).toEqual([{ level: "note", vlans: [20, 30] }]);
  });

  it("is quiet about an access port and a trunk with nothing tagged", () => {
    expect(summary(access(10), trunk(10))).toEqual([]);
  });

  it("flags an access port on a trunk with a different native VLAN", () => {
    expect(summary(access(10), trunk(20))).toEqual([{ level: "mismatch", vlans: [10, 20] }]);
  });

  it("reports both problems when a link has both", () => {
    expect(summary(trunk(10, 30), trunk(20, 40))).toEqual([
      { level: "mismatch", vlans: [10, 20] },
      { level: "stops", vlans: [30, 40] },
    ]);
  });

  it("doesn't say a VLAN stops when the other end carries it untagged", () => {
    expect(summary(trunk(10, 20), trunk(20, 10))).toEqual([{ level: "mismatch", vlans: [10, 20] }]);
  });

  it("finds the same problems whichever way round the cable is", () => {
    const pairs: [PortConfig, PortConfig][] = [
      [trunk(10, 20, 30), trunk(10, 20)],
      [access(10), trunk(10, 20)],
      [access(10), trunk(20, 30)],
    ];
    const sorted = (a: PortConfig, b: PortConfig) => summary(a, b).map((f) => ({ ...f, vlans: [...f.vlans].sort() }));
    for (const [a, b] of pairs) expect(sorted(a, b)).toEqual(sorted(b, a));
  });
});

describe("taggedVlans", () => {
  it("leaves out the native VLAN and repeats", () => {
    expect(taggedVlans(trunk(10, 30, 10, 20, 30))).toEqual([20, 30]);
  });
});
