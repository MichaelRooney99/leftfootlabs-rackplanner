// Writes the leftfootLabs tray STL into public/downloads, where Vite
// serves it as a static file and copies it into the production build.
// Run after changing scripts/trayGeometry.ts or src/lib/trayFit.ts:
//
//   npm run generate:tray
//
// The output is committed: it never changes per layout, so there's no
// reason to make every visitor's browser build it.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateTray, toBinarySTL } from "./trayGeometry";
import { TRAY_DOWNLOAD_PATH } from "../src/lib/trayFit";

const here = dirname(fileURLToPath(import.meta.url));
// Same path the page links to, so the two can't disagree.
const out = resolve(here, `../public${TRAY_DOWNLOAD_PATH}`);

const started = Date.now();
const tray = await generateTray();
const box = tray.boundingBox();
const stl = toBinarySTL(tray);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, stl);

const size = box.max.map((v, i) => (v - box.min[i]).toFixed(3)).join(" × ");
console.log(`Wrote ${out}`);
// Volume → filament: PETG is ~1.27 g/cm³. A solid-model estimate — the
// slicer's figure depends on walls and infill, but it tracks design changes.
const grams = (tray.volume() / 1000) * 1.27;
console.log(
  `  ${size} mm, ${tray.numTri()} triangles, genus ${tray.genus()}, ${(stl.byteLength / 1024).toFixed(0)} KB, ${((Date.now() - started) / 1000).toFixed(1)}s`
);
console.log(`  solid volume ${(tray.volume() / 1000).toFixed(1)} cm³ ≈ ${grams.toFixed(0)} g PETG at 100% infill`);
