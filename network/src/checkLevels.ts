import type { Finding } from "./ports";

// Traffic goes missing or to the wrong place. With the others, things still work.
export const isBroken = (finding: Finding): boolean => ["mismatch", "stops", "overlap"].includes(finding.level);
