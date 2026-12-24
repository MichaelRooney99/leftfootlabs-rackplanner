import { describe, it, expect } from "vitest";
import {
  BILL_SETTINGS_KEY,
  DEFAULT_CENTS_PER_KWH,
  DEFAULT_LOAD_PERCENT,
  estimateBill,
  loadBillSettings,
  parseCents,
  saveBillSettings,
} from "./electricBill";

const holding = (value: string | null) => ({ getItem: () => value });
const defaults = { loadPercent: DEFAULT_LOAD_PERCENT, centsPerKwh: DEFAULT_CENTS_PER_KWH };

describe("estimateBill", () => {
  it("charges a steady 1000 W for every hour of the year", () => {
    const bill = estimateBill(1000, 100, 10);
    expect(bill.kwhPerMonth).toBeCloseTo(730, 6);
    expect(bill.dollarsPerMonth).toBeCloseTo(73, 6);
    expect(bill.dollarsPerYear).toBeCloseTo(876, 6);
  });

  it("uses only the typical share of the estimate", () => {
    const bill = estimateBill(221.03, 40, 18);
    expect(bill.averageWatts).toBeCloseTo(88.41, 2);
    expect(bill.dollarsPerMonth).toBeCloseTo(11.62, 2);
    expect(bill.dollarsPerYear).toBeCloseTo(139.41, 2);
  });

  it("is free for a rack that draws nothing", () => {
    expect(estimateBill(0, 40, 18).dollarsPerYear).toBe(0);
  });
});

describe("parseCents", () => {
  it("reads whole and decimal cents", () => {
    expect(parseCents("18")).toBe(18);
    expect(parseCents(" 14.7 ")).toBe(14.7);
  });

  it("refuses blanks, words, zero, negatives and typos", () => {
    for (const text of ["", " ", "abc", "0", "-5", "1800", "Infinity"]) expect(parseCents(text)).toBeNull();
  });
});

describe("saved settings", () => {
  it("come back as they were saved", () => {
    const store = new Map<string, string>();
    saveBillSettings({ loadPercent: 55, centsPerKwh: 14.7 }, { setItem: (k, v) => void store.set(k, v) });
    expect(loadBillSettings({ getItem: (k) => store.get(k) ?? null })).toEqual({ loadPercent: 55, centsPerKwh: 14.7 });
    expect([...store.keys()]).toEqual([BILL_SETTINGS_KEY]);
  });

  it("fall back to the defaults when missing or damaged", () => {
    for (const value of [null, "", "not json", "null", "[]", '{"loadPercent":900,"centsPerKwh":-1}']) {
      expect(loadBillSettings(holding(value))).toEqual(defaults);
    }
    expect(loadBillSettings(undefined)).toEqual(defaults);
  });

  it("keep the good value when only one is damaged", () => {
    expect(loadBillSettings(holding('{"loadPercent":"x","centsPerKwh":25}'))).toEqual({ ...defaults, centsPerKwh: 25 });
  });

  it("never break the page when storage is blocked", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    expect(loadBillSettings({ getItem: blocked })).toEqual(defaults);
    expect(() => saveBillSettings(defaults, { setItem: blocked })).not.toThrow();
  });
});
