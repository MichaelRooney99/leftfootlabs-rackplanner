// Writes a carrier plate STL for every board in scripts/carrierPlate.ts,
// and a stand-in board to test-fit it with, into public/downloads. Run
// after changing carrierPlate.ts or src/lib/trayFit.ts:
//
//   npm run generate:plates
//
// The output is committed, like the trays': a board model's plate is the
// same wherever the board sits, so there's nothing to build per layout.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { toBinarySTL } from "./trayGeometry";
import { BOARDS, carrierPlateDownloadPath, generateCarrierPlate, generateStandInBoard, standInDownloadPath } from "./carrierPlate";

const here = dirname(fileURLToPath(import.meta.url));

for (const board of BOARDS) {
  const parts: [Awaited<ReturnType<typeof generateCarrierPlate>>, string, string][] = [
    [await generateCarrierPlate(board), carrierPlateDownloadPath(board), `leftfootLabs carrier plate, ${board.name}`],
  ];
  // No stand-in for a board on its own heatsink.
  if (board.standInPorts) parts.push([await generateStandInBoard(board), standInDownloadPath(board), `leftfootLabs stand-in, ${board.name}`]);
  for (const [part, path, title] of parts) {
    const out = resolve(here, `../public${path}`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, toBinarySTL(part, undefined, title.slice(0, 80)));
    const box = part.boundingBox();
    const size = box.max.map((v, i) => (v - box.min[i]).toFixed(2)).join(" × ");
    console.log(`Wrote ${out}\n  ${size} mm, genus ${part.genus()}, ≈ ${((part.volume() / 1000) * 1.27).toFixed(1)} g PETG at 100% infill`);
  }
}
