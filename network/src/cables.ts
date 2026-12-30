// How a cable is drawn. It has no settings of its own: everything comes from
// the ports at its ends. Turning a VLAN into a color happens on screen.

import { checkLink, taggedVlans, untaggedVlan, type PortConfig } from "./ports";

export interface CableEnd {
  base: number; // the VLAN that colors this half: the access VLAN, or a trunk's native
  stripes: number[]; // the tagged VLANs
}

export interface CableLook {
  ends: [CableEnd, CableEnd] | null; // null: nothing set at either end, so a plain black cable
  warn: boolean;
}

const end = (port: PortConfig): CableEnd => ({ base: untaggedVlan(port), stripes: taggedVlans(port) });

export function cableLook(a: PortConfig | undefined, b: PortConfig | undefined): CableLook {
  const known = a ?? b;
  if (!known) return { ends: null, warn: false };
  // An end with nothing set is drawn like the end that is set.
  return {
    ends: [end(a ?? known), end(b ?? known)],
    warn: checkLink(a, b).some((finding) => finding.level !== "note"),
  };
}
