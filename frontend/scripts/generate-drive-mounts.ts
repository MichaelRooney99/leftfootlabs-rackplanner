// Writes the drive plates' STLs into public/downloads. Run after changing
// scripts/driveMounts.ts or the numbers in src/lib/drives.ts:
//
//   npm run generate:drives
//
// The output is committed, like the trays': one of each fits every drive.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { drivePlateDownloadPath } from "../src/lib/drives";
import { generateHddPlate, generateSsdPlate } from "./driveMounts";
import { toBinarySTL } from "./trayGeometry";

for (const [size, part] of [["2.5", await generateSsdPlate()], ["3.5", await generateHddPlate()]] as const) {
  const out = resolve(dirname(fileURLToPath(import.meta.url)), `../public${drivePlateDownloadPath(size)}`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, toBinarySTL(part, undefined, `leftfootLabs drive plate, ${size}-inch`));
  const box = part.boundingBox();
  console.log(`Wrote ${out}\n  ${box.max.map((v, i) => (v - box.min[i]).toFixed(2)).join(" × ")} mm, ${(part.volume() / 1000).toFixed(2)} cm³`);
}
