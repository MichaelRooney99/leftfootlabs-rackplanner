import { isCableClip } from "./cableClip";
import { isCableWindow } from "./cableWindow";
import { isKeystoneBlank } from "./keystoneBlank";

// The catalog's cabling parts share one table, sized and placed the same
// way. A jack is any that isn't one of the printed ones.
export const isKeystoneJack = (id: string) => !isCableClip(id) && !isKeystoneBlank(id) && !isCableWindow(id);
