// What a rack might add to the electric bill. The planner's watts are
// closer to a maximum than an average, so the bill uses a share of them,
// the "typical load".

// A starting point, not a rule: one real six-PC rack, read from its UPS on
// normal days, ran at 36–41% of the planner's estimate for those PCs.
export const DEFAULT_LOAD_PERCENT = 40;
export const MIN_LOAD_PERCENT = 10;
export const MAX_LOAD_PERCENT = 100;
export const LOAD_STEP_PERCENT = 5;

// About the average US home price in 2026 (Energy Information Administration).
export const DEFAULT_CENTS_PER_KWH = 18;
const MAX_CENTS_PER_KWH = 500; // anything past this is a typo

const HOURS_PER_YEAR = 24 * 365;

export interface BillEstimate {
  averageWatts: number;
  kwhPerMonth: number;
  dollarsPerMonth: number;
  dollarsPerYear: number;
}

export function estimateBill(estimatedWatts: number, loadPercent: number, centsPerKwh: number): BillEstimate {
  const averageWatts = estimatedWatts * (loadPercent / 100);
  const kwhPerYear = (averageWatts * HOURS_PER_YEAR) / 1000;
  const dollarsPerYear = (kwhPerYear * centsPerKwh) / 100;
  return {
    averageWatts,
    kwhPerMonth: kwhPerYear / 12,
    dollarsPerMonth: dollarsPerYear / 12,
    dollarsPerYear,
  };
}

// Reads what someone typed as a price in cents. null = not a usable price.
export function parseCents(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const cents = Number(trimmed);
  return Number.isFinite(cents) && cents > 0 && cents <= MAX_CENTS_PER_KWH ? cents : null;
}

export interface BillSettings {
  loadPercent: number;
  centsPerKwh: number;
}

// Saved in this browser, so a price only has to be typed once.
export const BILL_SETTINGS_KEY = "rackplanner.electricBill";

// Anything missing or damaged falls back to its default, one value at a time.
export function loadBillSettings(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): BillSettings {
  let saved: Partial<Record<keyof BillSettings, unknown>> = {};
  try {
    saved = JSON.parse(storage?.getItem(BILL_SETTINGS_KEY) ?? "{}") ?? {};
  } catch {
    // Unreadable: use the defaults.
  }
  const load = saved.loadPercent;
  const loadIsValid = typeof load === "number" && load >= MIN_LOAD_PERCENT && load <= MAX_LOAD_PERCENT;
  const cents = typeof saved.centsPerKwh === "number" ? parseCents(String(saved.centsPerKwh)) : null;
  return {
    loadPercent: loadIsValid ? load : DEFAULT_LOAD_PERCENT,
    centsPerKwh: cents ?? DEFAULT_CENTS_PER_KWH,
  };
}

export function saveBillSettings(settings: BillSettings, storage: Pick<Storage, "setItem"> | undefined = safeStorage()): void {
  try {
    storage?.setItem(BILL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked: the page still works, it just won't remember.
  }
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
