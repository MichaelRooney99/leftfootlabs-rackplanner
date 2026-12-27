import { beforeAll, describe, expect, it } from "vitest";
import type { Manifold as ManifoldT, ManifoldToplevel } from "manifold-3d";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import type { Keystone, PlacedShelf, Shelf } from "./api";
import { CABLE_CLIP_ID, CABLE_CLIP_PAIR_ID, cableClipCount, clipPose, isCableClip, type KeystoneOpening } from "./cableClip";
import { openingsOf, exportFaceplateSTL, generateFaceplateGeometry } from "./faceplateGeneration";
import { isKeystoneBlank, KEYSTONE_BLANK_DOWNLOAD_PATH, KEYSTONE_BLANK_ID } from "./keystoneBlank";
import { generatePanelGeometry } from "./panelGeneration";
import { printListFor } from "./printList";
import { FACE_WIDTH, FACEPLATE_HEIGHT, TRAY_HEIGHT } from "./trayFit";
import { generateCableClip, generateKeystoneBlank } from "../../scripts/keystoneClip";
import { loadManifold } from "../../scripts/trayGeometry";

const make = (id: string, pair: boolean) =>
  ({ id, name: id, widthMm: pair ? 22.2 : 15, heightMm: pair ? 34.7 : 22.2, stackCount: pair ? 2 : 1 }) as Keystone;
const all = [make("jack", false), make("jacks", true), make(CABLE_CLIP_ID, false), make(CABLE_CLIP_PAIR_ID, true), make(KEYSTONE_BLANK_ID, false)];
const keystones = new Map(all.map((k) => [k.id, k]));
const row = (...items: [string, number][]): PlacedShelf => ({
  shelfId: "s",
  startU: 1,
  placedDevices: [],
  placedKeystones: items.map(([keystoneId, xPositionMm]) => ({ keystoneId, xPositionMm })),
});
const tray = { id: "t", name: "t", usableWidthMm: FACE_WIDTH } as Shelf;

let wasm: ManifoldToplevel;
let clip: ManifoldT;
let blank: ManifoldT;
beforeAll(async () => {
  wasm = await loadManifold();
  clip = await generateCableClip();
  blank = await generateKeystoneBlank();
});

function solid(geometry: Geom3): ManifoldT {
  const stl = new DataView(exportFaceplateSTL(geometry));
  const triangles = stl.getUint32(80, true);
  const corners = new Map<string, number>();
  const points: number[] = [];
  const triVerts: number[] = [];
  for (let t = 0; t < triangles; t++)
    for (let v = 0; v < 3; v++) {
      const p = [0, 4, 8].map((o) => stl.getFloat32(84 + t * 50 + 12 + v * 12 + o, true));
      const key = p.join();
      if (!corners.has(key)) corners.set(key, corners.size), points.push(...p);
      triVerts.push(corners.get(key)!);
    }
  return new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: new Float32Array(points), triVerts: new Uint32Array(triVerts) }));
}

// clipPose is written row by row; manifold wants columns.
const seat = (opening: KeystoneOpening, shift: [number, number, number] = [0, 0, 0], part = clip) => {
  const m = clipPose(opening);
  const columns = [0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3].map((r) => m[r * 4 + c]));
  return part.transform(columns as never).translate(shift);
};

describe("the cable clip", () => {
  it("is one closed piece", () => {
    expect(clip.status()).toBe("NoError");
    expect(clip.decompose()).toHaveLength(1);
  });

  const everyOpening = row([CABLE_CLIP_ID, 1.3], [CABLE_CLIP_ID, 18.3], [CABLE_CLIP_PAIR_ID, 60], [CABLE_CLIP_PAIR_ID, 84.2], [CABLE_CLIP_PAIR_ID, 108.4], [CABLE_CLIP_ID, 190]);
  it.each([
    ["panel", TRAY_HEIGHT, () => generatePanelGeometry(everyOpening, keystones)],
    ["faceplate", FACEPLATE_HEIGHT, () => generateFaceplateGeometry(tray, everyOpening, keystones)],
  ])("sits in every opening of a %s without touching the plate or another clip, and can't drop out", (_part, height, plateOf) => {
    const plate = solid(plateOf());
    const openings = openingsOf(isCableClip, everyOpening, keystones, height, FACE_WIDTH);
    expect(openings).toHaveLength(9);
    const seated = openings.map((o) => seat(o));
    for (const [i, one] of seated.entries()) {
      expect(one.intersect(plate).volume()).toBeLessThan(0.01);
      for (const other of seated.slice(i + 1)) expect(one.intersect(other).volume()).toBeLessThan(0.01);
      // Pulled 1mm back, or pushed 1mm forward, it meets the plate.
      expect(seat(openings[i], [0, 0, 1]).intersect(plate).volume()).toBeGreaterThan(1);
      expect(seat(openings[i], [0, 0, -1]).intersect(plate).volume()).toBeGreaterThan(1);
    }
  });

  it("rests on the plate at both ends, so its own weight can't tip it out", () => {
    const placement = row([CABLE_CLIP_ID, 100]);
    const plate = solid(generatePanelGeometry(placement, keystones));
    const [opening] = openingsOf(isCableClip, placement, keystones, TRAY_HEIGHT, FACE_WIDTH);
    const touching = seat(opening, [0, 0, -0.3]).intersect(plate);
    const behind = touching.trimByPlane([0, 0, 1], 9.6).boundingBox(); // where the base meets the back of the cage
    expect(behind.max[1] - behind.min[1]).toBeGreaterThan(20);
  });

  it("is cut for exactly like a jack, so either can go in later", () => {
    const stl = (a: string, b: string) => Buffer.from(exportFaceplateSTL(generatePanelGeometry(row([a, 20], [b, 60]), keystones))).toString("base64");
    expect(stl(CABLE_CLIP_ID, CABLE_CLIP_PAIR_ID)).toBe(stl("jack", "jacks"));
  });

  it("is on the print list once per opening, and only when there is one", () => {
    const placement = row([CABLE_CLIP_ID, 1.3], [CABLE_CLIP_PAIR_ID, 60], ["jack", 100]);
    expect(cableClipCount(placement, keystones)).toBe(3);
    expect(printListFor(placement, new Map(), null, keystones).print.map((l) => [l.label, l.count])).toEqual([["Keystone cable clip", 3]]);
    expect(printListFor(row(["jack", 20]), new Map(), null, keystones).print).toEqual([]);
  });
});

describe("the keystone blank", () => {
  const placement = row([KEYSTONE_BLANK_ID, 20], [CABLE_CLIP_ID, 37], [KEYSTONE_BLANK_ID, 190]);

  it("snaps into its opening without touching the plate, and can't drop out", () => {
    expect(blank.decompose()).toHaveLength(1);
    const plate = solid(generatePanelGeometry(placement, keystones));
    const openings = openingsOf(isKeystoneBlank, placement, keystones, TRAY_HEIGHT, FACE_WIDTH);
    expect(openings).toHaveLength(2);
    for (const opening of openings) {
      expect(seat(opening, [0, 0, 0], blank).intersect(plate).volume()).toBeLessThan(0.01);
      for (const shift of [1, -1]) expect(seat(opening, [0, 0, shift], blank).intersect(plate).volume()).toBeGreaterThan(1);
    }
  });

  it("reaches the heel end of its opening, so no gap shows there", () => {
    const plate = solid(generatePanelGeometry(row([KEYSTONE_BLANK_ID, 100]), keystones));
    const [opening] = openingsOf(isKeystoneBlank, row([KEYSTONE_BLANK_ID, 100]), keystones, TRAY_HEIGHT, FACE_WIDTH);
    // The heel's half of the opening, 1mm behind the front face.
    const heelHalf = wasm.CrossSection.square([15, 10]).translate([opening.cx - 7.5, opening.cy]);
    const widerThan = (mm: number, part: ManifoldT) => heelHalf.subtract(seat(opening, [0, 0, 0], part).add(plate).slice(1)).offset(-mm / 2).area();
    expect(widerThan(0.4, blank)).toBeLessThan(0.01);
    expect(widerThan(0.4, clip)).toBeGreaterThan(1); // the clip leaves one
  });

  it("is on the print list with a count, as its own part", () => {
    expect(printListFor(placement, new Map(), null, keystones).print.map((l) => [l.label, l.count, l.href])).toEqual([
      ["Keystone cable clip", 1, "/downloads/leftfootlabs-keystone-cable-clip.stl"],
      ["Keystone blank", 2, KEYSTONE_BLANK_DOWNLOAD_PATH],
    ]);
  });
});
