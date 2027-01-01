import { describe, expect, it } from "vitest";
import { checkSubnets, parseCidr, subnetFacts, suggestCidr, type Network } from "./subnets";

const lan = (name: string, cidr?: string): Network => ({ name, side: "lan", cidr });
const pairs = (...networks: Network[]) => checkSubnets(networks).map((clash) => clash.names);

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

  it("says it once when several networks share addresses", () => {
    const same = "192.168.1.0/24";
    expect(pairs(lan("A", same), lan("B", same), lan("C", same), lan("D", "10.0.0.0/24"))).toEqual([["A", "B", "C"]]);
  });

  it("joins networks that only overlap through a bigger one", () => {
    expect(pairs(lan("A", "10.0.1.0/24"), lan("B", "10.0.2.0/24"), lan("Big", "10.0.0.0/16"))).toEqual([["A", "B", "Big"]]);
  });
});

describe("subnetFacts", () => {
  it("works out a home network", () => {
    expect(subnetFacts("192.168.20.77/24")).toEqual({
      cidr: "192.168.20.0/24",
      mask: "255.255.255.0",
      firstUsable: "192.168.20.1",
      lastUsable: "192.168.20.254",
      broadcast: "192.168.20.255",
      devices: 254,
    });
  });

  it("works out ranges that don't end on a dot", () => {
    expect(subnetFacts("10.0.0.200/26")).toMatchObject({ cidr: "10.0.0.192/26", mask: "255.255.255.192", lastUsable: "10.0.0.254", devices: 62 });
    expect(subnetFacts("172.16.5.0/20")).toMatchObject({ cidr: "172.16.0.0/20", mask: "255.255.240.0", broadcast: "172.16.15.255", devices: 4094 });
    expect(subnetFacts("10.0.0.5/30")).toMatchObject({ firstUsable: "10.0.0.5", lastUsable: "10.0.0.6", devices: 2 });
  });

  it("has nothing for what it can't read, or ranges too small to share", () => {
    for (const bad of ["", "10.0.0/24", "10.0.0.0/31"]) expect(subnetFacts(bad)).toBeNull();
  });
});

describe("suggestCidr", () => {
  it("follows the networks that are there, and the VLAN number", () => {
    expect(suggestCidr(20, ["10.10.10.0/24"])).toBe("10.10.20.0/24");
    expect(suggestCidr(1, [])).toBe("192.168.1.0/24");
  });

  it("moves on when that one is taken or the number is too big", () => {
    expect(suggestCidr(20, ["192.168.20.0/24"])).toBe("192.168.1.0/24");
    expect(suggestCidr(300, ["192.168.1.0/24"])).toBe("192.168.2.0/24");
  });
});
