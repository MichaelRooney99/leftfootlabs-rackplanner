import { isCableClip } from "./cableClip";
import { isCableWindow } from "./cableWindow";
import { isFan } from "./fan";
import { isKeystoneBlank } from "./keystoneBlank";

// The catalog's cabling parts share one table, sized and placed the same
// way, with the fan mount, which is a component. A jack is any that isn't one
// of the printed ones.
export const isCabling = (id: string) => !isFan(id);
export const isKeystoneJack = (id: string) => !isCableClip(id) && !isKeystoneBlank(id) && !isCableWindow(id) && !isFan(id);

// What each part is for, shown under its name. By catalog id.
const DESCRIPTIONS: Record<string, string> = {
  "keystone-standard": "One upright opening, for Ethernet, HDMI and other keystone jacks.",
  "keystone-stacked-pair": "Two openings turned sideways, one above the other.",
  "keystone-cable-clip": "Manages cables inside the rack, running side to side.",
  "keystone-cable-clip-pair": "Manage cables inside the rack, running up and down.",
  "keystone-blank": "Covers a keystone opening you're not using.",
  "cable-window-clip": "Secures cables coming in and going out: thin ones bundled in the center, up to 4 thick ones at the sides.",
  "cable-window-comb": "Keeps cables coming in and going out apart: up to 14 thin ones on top, 10 thick ones below.",
  "cable-window-empty": "An open window, for cables and plugs too big for the other two.",
};
export const cablingDescription = (id: string): string | undefined => DESCRIPTIONS[id];
