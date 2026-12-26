// Writes the keystone cable clip's STL into public/downloads. Run after
// changing scripts/keystoneClip.ts or the clip's numbers in src/lib/cableClip.ts:
//
//   npm run generate:clip
//
// The output is committed, like the trays': one clip fits every opening.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CABLE_CLIP_DOWNLOAD_PATH } from "../src/lib/cableClip";
import { generateCableClip } from "./keystoneClip";
import { toBinarySTL } from "./trayGeometry";

const out = resolve(dirname(fileURLToPath(import.meta.url)), `../public${CABLE_CLIP_DOWNLOAD_PATH}`);
const clip = await generateCableClip();
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, toBinarySTL(clip, undefined, "leftfootLabs keystone cable clip"));
const box = clip.boundingBox();
console.log(`Wrote ${out}\n  ${box.max.map((v, i) => (v - box.min[i]).toFixed(2)).join(" × ")} mm, ≈ ${((clip.volume() / 1000) * 1.27).toFixed(1)} g PETG at 100% infill`);
