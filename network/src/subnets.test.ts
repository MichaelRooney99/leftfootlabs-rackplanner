import { describe, expect, it } from "vitest";
import { checkSubnets, parseCidr, type Network } from "./subnets";

const lan = (name: string, cidr?: string): Network => ({ name, side: "lan", cidr });
const pairs = (...networks: Network[]) => checkSubnets(networks).map(({ a, b }) => [a, b]);

describe("parseCidr", () => {
  it("treats any address in a range as the same subnet", () => {
    expect(parseCidr("192.168.1.50/24")).toEqual(parseCidr("192.168.1.0/24"));
  });

  it("finds the first and last address", () => {
    expect(parseCidr("0.0.1.64/26")).toEqual({ first: 256 + 64, last: 256 + 127 });
    expect(parseCidr("0.0.0.0/0")).toEqual({ first: 0, last: 2 ** 32 - 1 });
    expect(parseCidr("255.255.255.255/32")).toEqual({ first: 2 ** 32 - 1, last: 2 ** 32 - 1 });
  });

  it("rejects what isn't an IPv4 range", () => {
    for (const bad of ["", "192.168.1.0", "192.168.1/24", "192.168.1.256/24", "192.168.1.0/33", "lan"]) {
      expect(parseCidr(bad)).toBeNull();
    }
  });
});

describe("checkSubnets", () => {
  it("flags two networks left on the same default", () => {
    expect(pairs(lan("Home", "192.168.1.0/24"), lan("Lab", "192.168.1.0/24"))).toEqual([["Home", "Lab"]]);
  });

  it("flags a small subnet inside a bigger one", () => {
    expect(pairs(lan("Big", "10.10.0.0/16"), lan("Small", "10.10.20.0/24"))).toEqual([["Big", "Small"]]);
  });

  it("allows neighbors that don't touch", () => {
    expect(pairs(lan("A", "192.168.1.0/25"), lan("B", "192.168.1.128/25"))).toEqual([]);
  });

  it("explains the router behind a router case", () => {
    const [clash] = checkSubnets([{ name: "ISP router", side: "wan", cidr: "192.168.1.0/24" }, lan("Home", "192.168.1.0/24")]);
    expect(clash.message).toMatch(/both sides of the router/i);
  });

  it("says nothing about blank or half-typed ranges", () => {
    expect(pairs(lan("Home", "192.168.1.0/24"), lan("Lab"), lan("Typing", "192.168.1."))).toEqual([]);
  });

  it("reports every clashing pair", () => {
    const same = "192.168.1.0/24";
    expect(pairs(lan("A", same), lan("B", same), lan("C", same))).toEqual([["A", "B"], ["A", "C"], ["B", "C"]]);
  });
});
