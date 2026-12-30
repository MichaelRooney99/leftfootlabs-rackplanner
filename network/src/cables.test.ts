import { describe, expect, it } from "vitest";
import { cableLook } from "./cables";
import type { PortConfig } from "./ports";

const access = (vlan: number): PortConfig => ({ mode: "access", vlan });
const trunk = (native: number, ...tagged: number[]): PortConfig => ({ mode: "trunk", native, tagged });

describe("cableLook", () => {
  it("is a plain cable when nothing is set", () => {
    expect(cableLook(undefined, undefined)).toEqual({ ends: null, warn: false });
  });

  it("takes an access port's VLAN, even when only one end is set", () => {
    const vlan20 = { base: 20, stripes: [] };
    expect(cableLook(access(20), access(20))).toEqual({ ends: [vlan20, vlan20], warn: false });
    expect(cableLook(undefined, access(20))).toEqual({ ends: [vlan20, vlan20], warn: false });
  });

  it("gives a trunk its native color with a stripe for each tagged VLAN", () => {
    const end = { base: 10, stripes: [20, 30] };
    expect(cableLook(trunk(10, 30, 20), trunk(10, 20, 30))).toEqual({ ends: [end, end], warn: false });
  });

  it("shows each end as itself, with a warning, when they disagree", () => {
    expect(cableLook(access(10), access(20))).toEqual({
      ends: [{ base: 10, stripes: [] }, { base: 20, stripes: [] }],
      warn: true,
    });
    expect(cableLook(trunk(10, 20), trunk(10)).warn).toBe(true);
  });

  it("doesn't warn about a trunk to an access port that works", () => {
    expect(cableLook(trunk(10, 20), access(10)).warn).toBe(false);
  });
});
