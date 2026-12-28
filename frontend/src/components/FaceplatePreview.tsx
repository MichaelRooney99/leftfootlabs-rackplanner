import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import { geom3ToThreeGeometry } from "../lib/geom3ToThree";
import { CABLE_CLIP_DOWNLOAD_PATH, clipPose, type KeystoneOpening } from "../lib/cableClip";
import { KEYSTONE_BLANK_DOWNLOAD_PATH } from "../lib/keystoneBlank";
import { carrierPlateDownloadPath } from "../lib/boardLayouts";
import { BOARD_FRONT_Y, type PlacedCarrierPlate } from "../lib/carrierPlateFit";
import { PLATE_THICKNESS } from "../lib/boardFootprint";
import { drivePlateDownloadPath, STACK_PITCH, type PlacedDrivePlates } from "../lib/drives";
import { FACE_WIDTH, GRID_TOP_Z, TRAY_HEIGHT, TRAY_WIDTH, trayDownloadPath, type TrayDepth } from "../lib/trayFit";
import { CategorySwatch } from "./CategorySwatch";
import { fitDistance, type Vec3 } from "../lib/cameraFit";

// A fairly narrow field of view: with a wide one the camera has to sit
// very close to a 214mm plate, and the near end balloons (fisheye). 30°
// keeps the plate's proportions honest.
const FOV_DEG = 30;
// Mostly face-on, tipped slightly up and to the side so the plate's
// thickness and the cutouts' depth still read as 3D.
const VIEW_DIRECTIONS: Record<View, Vec3> = {
  front: [0.2, 0.3, 1],
  back: [-0.35, 0.45, -1],
};
// With carrier plates on a tray, the back view looks down over the tray's
// walls, so the plates aren't hidden behind them.
const BACK_OVER_TRAY: Vec3 = [-0.4, 1.1, -1];
type View = "front" | "back";
const CLIP_DEPTH = 36.4; // how far a clip reaches behind the plate's front face
const PLATE_COLOR = 0x7597ac;
const CLIP_COLOR = 0xe8a33d; // --accent-amber, the color of everything that goes in a keystone opening
const CARRIER_COLOR = 0xea84bf; // the boards' category color
const DRIVE_PLATE_COLOR = 0xa9ea47; // the components' category color
const FASTENER_COLOR = 0xe9e6df;
const TRAY_COLOR = 0x7597ac;
// An M3 button head, and the insert in the foothold below it.
const SCREW_HEAD = { radius: 2.85, height: 1.65 };
const INSERT = { radius: 2.5, height: 4 };
// The hex standoff between two stacked drive plates, 4.6mm across its flats.
const STANDOFF = { radius: 4.6 / Math.sqrt(3), height: 5.9 };

// A real three.js scene, not a static image — the whole point of a
// preview is confirming the actual generated geometry looks right
// before committing to a download, rather than a blind download with
// no way to check it first.
//
// Whatever else the shelf needs is drawn where it'll sit, each in its own
// color: cable clips and blanks in their openings, and carrier and drive plates
// bolted to a see-through tray. They're separate prints, so they're never part of the
// plate's STL.
interface FaceplatePreviewProps {
  geometry: Geom3;
  clips?: KeystoneOpening[];
  blanks?: KeystoneOpening[];
  carrierPlates?: PlacedCarrierPlate[];
  drivePlates?: PlacedDrivePlates[];
  trayDepth?: TrayDepth | null; // the tray those plates bolt to
  part?: string; // what the plate is called: "faceplate" or "panel"
}

const NO_OPENINGS: KeystoneOpening[] = [];
const NO_PLATES: PlacedCarrierPlate[] = [];
const NO_DRIVES: PlacedDrivePlates[] = [];

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function FaceplatePreview({ geometry, clips = NO_OPENINGS, blanks = NO_OPENINGS, carrierPlates = NO_PLATES, drivePlates = NO_DRIVES, trayDepth = null, part = "faceplate" }: FaceplatePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const turnTo = useRef<(view: View) => void>(() => {});
  const backButton = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<View>("front");
  const [partsFailed, setPartsFailed] = useState(false);

  function show(next: View) {
    setView(next);
    turnTo.current(next);
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = 320;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1d1f); // matches --bg, not three.js's default

    // Near/far planes in real millimetres — the plate is ~200mm+ wide and
    // a couple of mm thick, nothing like three.js's unit-cube defaults.
    const camera = new THREE.PerspectiveCamera(FOV_DEG, width / height, 0.1, 5000);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const threeGeometry = geom3ToThreeGeometry(geometry);
    // The geometry comes in print orientation — front face down, plate
    // upside down. Turn it 180° about X so the preview shows the front, the
    // right way up, the way it'll look in the rack.
    threeGeometry.rotateX(Math.PI);
    // Real generated coordinates start at the origin corner; center them for
    // a sane default view, and keep the move so the clips can follow it.
    threeGeometry.computeBoundingBox();
    const centre = threeGeometry.boundingBox!.getCenter(new THREE.Vector3());
    threeGeometry.translate(-centre.x, -centre.y, -centre.z);
    threeGeometry.computeBoundingBox();
    const size = new THREE.Vector3();
    threeGeometry.boundingBox!.getSize(size);

    // Places the camera so the whole plate fills the view (see
    // lib/cameraFit.ts). Re-run on resize: a narrower preview needs the
    // camera further back.
    let currentView: View = "front";
    const showTray = carrierPlates.length + drivePlates.length > 0 && trayDepth !== null;
    const target = new THREE.Vector3();
    function fitCamera(aspect: number) {
      const back = currentView === "back";
      const viewDirection = back && showTray ? BACK_OVER_TRAY : VIEW_DIRECTIONS[currentView];
      const direction = new THREE.Vector3(...viewDirection).normalize();
      // From behind, parts reach toward the camera, so the box it has to fit
      // is deeper than the plate; with a tray, it's the tray's own box.
      let box: Vec3 = [size.x, size.y, back && clips.length > 0 ? 2 * CLIP_DEPTH : size.z];
      target.set(0, 0, 0);
      if (showTray) {
        box = [TRAY_WIDTH, TRAY_HEIGHT, back ? trayDepth : size.z];
        if (back) target.set(0, 0, size.z / 2 - trayDepth / 2);
      }
      const distance = fitDistance(box, viewDirection, FOV_DEG, aspect);
      camera.aspect = aspect;
      camera.position.copy(direction).multiplyScalar(distance).add(target);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
    }
    fitCamera(width / height);
    const material = new THREE.MeshStandardMaterial({ color: PLATE_COLOR, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(threeGeometry, material);
    scene.add(mesh);

    // Everything below goes in the plate's print coordinates, then gets the
    // same turn and move the plate got above.
    const plateToScene = new THREE.Matrix4()
      .makeTranslation(-centre.x, -centre.y, -centre.z)
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI));
    // Tray coordinates (x from the middle, y back from the front, z up from
    // its underside) to the scene: the tray's top is level with the plate's.
    const trayToScene = new THREE.Matrix4()
      .makeTranslation(-centre.x, -centre.y, -centre.z)
      .multiply(new THREE.Matrix4().set(1, 0, 0, FACE_WIDTH / 2, 0, 0, 1, -TRAY_HEIGHT, 0, -1, 0, 0, 0, 0, 0, 1));

    const garbage: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(thing: T): T => (garbage.push(thing), thing);
    const solidMaterial = (color: number) => keep(new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }));
    function place(shape: THREE.BufferGeometry, shapeMaterial: THREE.Material, matrix: THREE.Matrix4) {
      const part = new THREE.Mesh(shape, shapeMaterial);
      part.matrixAutoUpdate = false;
      part.matrix.copy(matrix);
      scene.add(part);
      return part;
    }

    // Each file is loaded once and drawn wherever it's needed. If one can't
    // be loaded, the rest still shows and a line above says so.
    let disposed = false;
    setPartsFailed(false);
    function load(href: string, draw: (shape: THREE.BufferGeometry) => void) {
      new STLLoader().load(
        href,
        (shape) => {
          if (disposed) shape.dispose();
          else draw(keep(shape));
        },
        undefined,
        () => {
          if (!disposed) setPartsFailed(true);
        }
      );
    }

    // A blank is a clip without its ring, so both sit in an opening the same way.
    for (const [openings, href] of [[clips, CABLE_CLIP_DOWNLOAD_PATH], [blanks, KEYSTONE_BLANK_DOWNLOAD_PATH]] as const) {
      if (openings.length === 0) continue;
      const clipMaterial = solidMaterial(CLIP_COLOR);
      load(href, (shape) => {
        for (const opening of openings) {
          place(shape, clipMaterial, plateToScene.clone().multiply(new THREE.Matrix4().fromArray(clipPose(opening)).transpose()));
        }
      });
    }

    if (showTray) {
      const at = (x: number, y: number, z: number) => trayToScene.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
      const carrierMaterial = solidMaterial(CARRIER_COLOR);
      for (const layout of new Set(carrierPlates.map((p) => p.layout))) {
        load(carrierPlateDownloadPath(layout), (shape) => {
          for (const p of carrierPlates.filter((other) => other.layout === layout)) place(shape, carrierMaterial, at(p.trayX, BOARD_FRONT_Y, GRID_TOP_Z));
        });
      }

      // Where each plate bolts down: a screw head on top of the plate, and
      // the insert it goes into, in the foothold underneath.
      const fastenerMaterial = solidMaterial(FASTENER_COLOR);
      const upright = new THREE.Matrix4().makeRotationX(Math.PI / 2); // three's cylinders stand along y; the tray's up is z
      const head = keep(new THREE.CylinderGeometry(SCREW_HEAD.radius, SCREW_HEAD.radius, SCREW_HEAD.height, 24).applyMatrix4(upright));
      const insert = keep(new THREE.CylinderGeometry(INSERT.radius, INSERT.radius, INSERT.height, 24).applyMatrix4(upright));
      for (const [x, y] of carrierPlates.flatMap((p) => p.footholds)) {
        place(head, fastenerMaterial, at(x, y, GRID_TOP_Z + PLATE_THICKNESS + SCREW_HEAD.height / 2));
        place(insert, fastenerMaterial, at(x, y, GRID_TOP_Z - INSERT.height / 2));
      }

      // Drive plates: one for each drive in a stack, their screws, and the
      // standoffs between them. Their files are in the tray's coordinates.
      const driveMaterial = solidMaterial(DRIVE_PLATE_COLOR);
      for (const size of new Set(drivePlates.map((p) => p.size))) {
        load(drivePlateDownloadPath(size), (shape) => {
          for (const p of drivePlates.filter((other) => other.size === size)) {
            for (let n = 0; n < p.count; n++) place(shape, driveMaterial, at(p.trayX, 0, GRID_TOP_Z + n * STACK_PITCH));
          }
        });
      }
      const standoff = keep(new THREE.CylinderGeometry(STANDOFF.radius, STANDOFF.radius, STANDOFF.height, 6).applyMatrix4(upright));
      for (const p of drivePlates) {
        for (const [x, y] of p.footholds) {
          place(insert, fastenerMaterial, at(x, y, GRID_TOP_Z - INSERT.height / 2));
          for (let n = 0; n < p.count; n++) {
            const top = GRID_TOP_Z + n * STACK_PITCH + PLATE_THICKNESS;
            const last = n === p.count - 1;
            place(last ? head : standoff, fastenerMaterial, at(x, y, top + (last ? SCREW_HEAD : STANDOFF).height / 2));
          }
        }
      }

      // See-through, and drawn last without hiding anything behind it.
      const trayMaterial = keep(
        new THREE.MeshStandardMaterial({ color: TRAY_COLOR, transparent: true, opacity: 0.22, depthWrite: false })
      );
      load(trayDownloadPath(trayDepth), (shape) => {
        place(shape, trayMaterial, trayToScene).renderOrder = 1;
      });
    }

    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    const directional = new THREE.DirectionalLight(0xffffff, 0.8);
    directional.position.set(1, 1, 1);
    // A second, softer light from behind, so the back view isn't in shadow.
    const behind = new THREE.DirectionalLight(0xffffff, 0.6);
    behind.position.set(-1, 1, -1);
    scene.add(ambient, directional, behind);

    const controls = new OrbitControls(camera, renderer.domElement);
    // Keep zoom within a sensible range of the fitted view, so scrolling
    // can't lose the plate entirely or fly inside it.
    function aimControls() {
      controls.target.copy(target);
      const fitted = camera.position.distanceTo(target);
      controls.minDistance = fitted * 0.3;
      controls.maxDistance = fitted * 3;
      controls.update();
    }
    aimControls();

    turnTo.current = (next) => {
      currentView = next;
      controls.maxDistance = Infinity; // the last view's limits would hold this one back
      controls.minDistance = 0;
      fitCamera(camera.aspect);
      aimControls();
    };
    setView("front");

    let frameId: number;
    function animate() {
      frameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    }
    animate();

    // Watches the container itself, not the window — inside the Build
    // page's grid column the preview's width can change (layout
    // reflowing, the stacked mobile breakpoint) without any window
    // resize event firing at all.
    const resizeObserver = new ResizeObserver(() => {
      const newWidth = container.clientWidth;
      if (newWidth === 0) return;
      fitCamera(newWidth / height);
      aimControls();
      renderer.setSize(newWidth, height);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      turnTo.current = () => {};
      for (const thing of garbage) thing.dispose();
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      threeGeometry.dispose();
      material.dispose();
      container.removeChild(renderer.domElement);
    };
  }, [geometry, clips, blanks, carrierPlates, drivePlates, trayDepth]);

  const plates = trayDepth === null ? 0 : carrierPlates.length;
  const drives = trayDepth === null ? 0 : drivePlates.reduce((n, p) => n + p.count, 0);
  const behind = [plates > 0 && counted(plates, "carrier plate"), drives > 0 && counted(drives, "drive plate"), clips.length > 0 && counted(clips.length, "cable clip")].filter((part) => part !== false).join(", ").replace(/, ([^,]*)$/, " and $1");
  const separate = plates + drives + clips.length + blanks.length;
  return (
    <>
      <div className="preview-views" role="group" aria-label="Preview side">
        {(["front", "back"] as const).map((side) => (
          <button key={side} ref={side === "back" ? backButton : undefined} type="button" className="preview-view-button" aria-pressed={view === side} onClick={() => show(side)}>
            {side === "front" ? "Front" : "Back"}
          </button>
        ))}
        {separate > 0 && (
          <span className="preview-parts-note">
            {!behind ? (
              `${counted(blanks.length, "keystone blank")}, printed separately.`
            ) : view === "front" ? (
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  // The link goes away once it's used, so focus moves to the button that does the same.
                  backButton.current?.focus();
                  show("back");
                }}
              >
                {behind} behind — view from the back
              </button>
            ) : (
              `${behind}, printed separately.`
            )}{" "}
            The {part} STL doesn't include {separate === 1 ? "it" : "them"}.
            {partsFailed && " Some parts couldn't be drawn here."}
          </span>
        )}
      </div>
      {separate > 0 && (
        <ul className="preview-key" aria-label="Colors in the preview">
          {plates > 0 && (
            <li>
              <CategorySwatch category="sbc" />
              Carrier {plates === 1 ? "plate" : "plates"}
            </li>
          )}
          {drives > 0 && (
            <li>
              <CategorySwatch category="component" />
              Drive {drives === 1 ? "plate" : "plates"}
            </li>
          )}
          {plates + drives > 0 && (
            <>
              <li>
                <CategorySwatch category="fastener" />
                {drivePlates.some((p) => p.count > 1) ? "M3 screws and standoffs, and the inserts under them" : "M3 screws, each into an insert in the foothold under it"}
              </li>
              <li>See-through: the {trayDepth}mm tray</li>
            </>
          )}
          {clips.length > 0 && (
            <li>
              <CategorySwatch category="keystone" />
              Cable {clips.length === 1 ? "clip" : "clips"}
            </li>
          )}
          {blanks.length > 0 && (
            <li>
              <CategorySwatch category="keystone" />
              Keystone {blanks.length === 1 ? "blank" : "blanks"}
            </li>
          )}
        </ul>
      )}
      <div ref={containerRef} className="faceplate-preview" />
    </>
  );
}
