// Writes the STLs of the parts that snap into a keystone opening, the cable
// clip and the blank, into public/downloads. Run after changing
// scripts/keystoneClip.ts or the clip's numbers in src/lib/cableClip.ts:
//
//   npm run generate:clip
//
// The output is committed, like the trays': one of each fits every opening.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CABLE_CLIP_DOWNLOAD_PATH } from "../src/lib/cableClip";
import { KEYSTONE_BLANK_DOWNLOAD_PATH } from "../src/lib/keystoneBlank";
import { generateCableClip, generateKeystoneBlank } from "./keystoneClip";
import { toBinarySTL } from "./trayGeometry";

for (const [name, path, part] of [
  ["leftfootLabs keystone cable clip", CABLE_CLIP_DOWNLOAD_PATH, await generateCableClip()],
  ["leftfootLabs keystone blank", KEYSTONE_BLANK_DOWNLOAD_PATH, await generateKeystoneBlank()],
] as const) {
  const out = resolve(dirname(fileURLToPath(import.meta.url)), `../public${path}`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, toBinarySTL(part, undefined, name));
  const box = part.boundingBox();
  console.log(`Wrote ${out}\n  ${box.max.map((v, i) => (v - box.min[i]).toFixed(2)).join(" × ")} mm, ≈ ${((part.volume() / 1000) * 1.27).toFixed(1)} g PETG at 100% infill`);
}
