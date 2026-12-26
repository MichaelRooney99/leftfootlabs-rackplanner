import type { DeviceCategory } from "../lib/api";

// Keystones aren't a device category, but they sit on the same shelves, so
// they have a color of their own too. "fastener" is only for the screws and
// inserts in the faceplate preview and its print list.
export type ColorKey = DeviceCategory | "keystone" | "fastener";

// One color per category, the same on every page. The colors are in
// styles.css.
export const categoryColorClass = (key: ColorKey) => `category-color--${key}`;

// The small colored square beside a name. Decoration only: the name or
// heading next to it always says what it is.
export function CategorySwatch({ category }: { category: ColorKey }) {
  return <span className={`category-swatch ${categoryColorClass(category)}`} aria-hidden="true" />;
}
