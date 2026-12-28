// The 40mm fan mount: an opening with a guard, cut into a panel. A fan goes
// on the panel's back with the screws it came with, or M3 screws and nuts.
//
// It's placed and spaced like the cable pass-throughs, so it shares their
// table. A panel only: behind a tray's faceplate, a fan runs into the
// tray's front beam.
export const FAN_ID = "fan-40mm";
export const isFan = (id: string) => id === FAN_ID;

// The fan is 40mm. 0.5mm is added on both sides, which with the 2mm every
// cabling part keeps leaves room beside a keystone cage.
export const FAN_FOOTPRINT = 41;
export const FAN_OPENING = 38; // diameter
export const FAN_HOLE_SPACING = 32;
export const FAN_HOLE_DIAMETER = 4.3;

// The guard: two crossed bars and a ring. 3mm of the plate's 5mm, so it
// stays 2mm clear of the blades. 82% of the opening is open.
export const FAN_GUARD_THICKNESS = 3;
export const FAN_GUARD_BAR = 1.6;
export const FAN_GUARD_RING = 18; // diameter, at the middle of the bar

export const NEEDS_PANEL_REASON = "Goes on a panel, not a tray's faceplate";
