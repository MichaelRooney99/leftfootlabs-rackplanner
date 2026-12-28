import { driveMountOf } from "./drives";
import { isFan } from "./fan";

// Components: drives and fans. A drive goes on a tray like a device, and a
// fan in a panel like a cable pass-through, so each lives with the parts
// it's placed like. The Catalog and the Build page list them together.
export const isComponent = (id: string) => driveMountOf(id) !== null || isFan(id);

// What each one is for, shown under its name.
export function componentDescription(id: string): string | undefined {
  if (isFan(id)) return "An opening with a guard, for a fan screwed to the back of a panel.";
  const mount = driveMountOf(id);
  if (!mount) return undefined;
  if (mount.size === "3.5") return "On its own plate, front to back. Fits beside a stack of 2.5-inch drives.";
  if (mount.count === 1) return "An SSD, or a laptop hard drive up to 7mm thick, on its own plate.";
  return `${mount.count} drives up to 7mm thick, one above the other in the space of one.`;
}

// Where a drive can go, in place of a device's bare measurements.
export function driveSpec(id: string): string | undefined {
  const mount = driveMountOf(id);
  if (!mount) return undefined;
  return mount.size === "3.5" ? "200mm tray" : "175 or 200mm tray";
}
