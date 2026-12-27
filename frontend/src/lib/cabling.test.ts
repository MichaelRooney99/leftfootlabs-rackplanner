import { describe, expect, it } from "vitest";
import { CABLE_CLIP_ID, CABLE_CLIP_PAIR_ID } from "./cableClip";
import { CABLE_WINDOW_IDS } from "./cableWindow";
import { cablingDescription, isKeystoneJack } from "./cabling";
import { KEYSTONE_BLANK_ID } from "./keystoneBlank";

describe("cabling parts", () => {
  const printed = [CABLE_CLIP_ID, CABLE_CLIP_PAIR_ID, KEYSTONE_BLANK_ID, ...CABLE_WINDOW_IDS];
  const jacks = ["keystone-standard", "keystone-stacked-pair"];

  it("each say what they're for", () => {
    for (const id of [...printed, ...jacks]) expect(cablingDescription(id)).toBeTruthy();
  });

  it("tells jacks from the printed ones", () => {
    expect(jacks.every(isKeystoneJack)).toBe(true);
    expect(printed.some(isKeystoneJack)).toBe(false);
  });
});
