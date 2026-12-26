import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import { geom3ToThreeGeometry } from "../lib/geom3ToThree";
import { CABLE_CLIP_DOWNLOAD_PATH, clipPose, type KeystoneOpening } from "../lib/cableClip";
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
type View = "front" | "back";
const CLIP_DEPTH = 36.4; // how far a clip reaches behind the plate's front face
const PLATE_COLOR = 0x7597ac;
const CLIP_COLOR = 0xe8a33d; // --accent-amber, the color of everything that goes in a keystone opening

// A real three.js scene, not a static image — the whole point of a
// preview is confirming the actual generated geometry looks right
// before committing to a download, rather than a blind download with
// no way to check it first.
//
// Cable clips are drawn where they'll sit, in their own color. They're
// separate prints, so they're never part of the plate's STL.
interface FaceplatePreviewProps {
  geometry: Geom3;
  clips?: KeystoneOpening[];
  part?: string; // what the plate is called: "faceplate" or "panel"
}

const NO_CLIPS: KeystoneOpening[] = [];

export function FaceplatePreview({ geometry, clips = NO_CLIPS, part = "faceplate" }: FaceplatePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const turnTo = useRef<(view: View) => void>(() => {});
  const backButton = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<View>("front");
  const [clipsFailed, setClipsFailed] = useState(false);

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
    function fitCamera(aspect: number) {
      const direction = new THREE.Vector3(...VIEW_DIRECTIONS[currentView]).normalize();
      // From behind, the clips reach toward the camera, so the box it has
      // to fit is deeper than the plate.
      const depth = currentView === "back" && clips.length > 0 ? 2 * CLIP_DEPTH : size.z;
      const distance = fitDistance([size.x, size.y, depth], VIEW_DIRECTIONS[currentView], FOV_DEG, aspect);
      camera.aspect = aspect;
      camera.position.copy(direction).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    }
    fitCamera(width / height);
    const material = new THREE.MeshStandardMaterial({ color: PLATE_COLOR, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(threeGeometry, material);
    scene.add(mesh);

    // One clip file, drawn once per opening. If it can't be loaded, the
    // plate still shows and a line below says what's missing.
    const clipMaterial = new THREE.MeshStandardMaterial({ color: CLIP_COLOR, side: THREE.DoubleSide });
    let clipGeometry: THREE.BufferGeometry | null = null;
    let disposed = false;
    setClipsFailed(false);
    if (clips.length > 0) {
      new STLLoader().load(
        CABLE_CLIP_DOWNLOAD_PATH,
        (loaded) => {
          if (disposed) {
            loaded.dispose();
            return;
          }
          clipGeometry = loaded;
          // The same turn and move the plate got above.
          const plate = new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z).multiply(new THREE.Matrix4().makeRotationX(Math.PI));
          for (const opening of clips) {
            const clip = new THREE.Mesh(loaded, clipMaterial);
            clip.matrixAutoUpdate = false;
            clip.matrix.copy(plate).multiply(new THREE.Matrix4().fromArray(clipPose(opening)).transpose());
            scene.add(clip);
          }
        },
        undefined,
        () => {
          if (!disposed) setClipsFailed(true);
        }
      );
    }

    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    const directional = new THREE.DirectionalLight(0xffffff, 0.8);
    directional.position.set(1, 1, 1);
    // A second, softer light from behind, so the back view isn't in shadow.
    const behind = new THREE.DirectionalLight(0xffffff, 0.6);
    behind.position.set(-1, 1, -1);
    scene.add(ambient, directional, behind);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    // Keep zoom within a sensible range of the fitted view, so scrolling
    // can't lose the plate entirely or fly inside it.
    const fitted = camera.position.length();
    controls.minDistance = fitted * 0.3;
    controls.maxDistance = fitted * 3;
    controls.update();

    turnTo.current = (next) => {
      currentView = next;
      controls.target.set(0, 0, 0);
      fitCamera(camera.aspect);
      controls.update();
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
      renderer.setSize(newWidth, height);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      turnTo.current = () => {};
      clipGeometry?.dispose();
      clipMaterial.dispose();
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      threeGeometry.dispose();
      material.dispose();
      container.removeChild(renderer.domElement);
    };
  }, [geometry, clips]);

  const count = clips.length;
  const clipWord = count === 1 ? "clip" : "clips";
  return (
    <>
      <div className="preview-views" role="group" aria-label="Preview side">
        {(["front", "back"] as const).map((side) => (
          <button key={side} ref={side === "back" ? backButton : undefined} type="button" className="preview-view-button" aria-pressed={view === side} onClick={() => show(side)}>
            {side === "front" ? "Front" : "Back"}
          </button>
        ))}
        {count > 0 && (
          <span className="preview-clips-note">
            <CategorySwatch category="keystone" />
            {clipsFailed ? (
              `${count} cable ${clipWord} go behind it, but couldn't be drawn here.`
            ) : view === "front" ? (
              <button type="button" className="link-button" onClick={() => {
                  // The link goes away once it's used, so focus moves to the button that does the same.
                  backButton.current?.focus();
                  show("back");
                }}>
                {count} cable {clipWord} behind — view from the back
              </button>
            ) : (
              `${count} cable ${clipWord}, printed separately.`
            )}{" "}
            The {part} STL doesn't include {count === 1 ? "it" : "them"}.
          </span>
        )}
      </div>
      <div ref={containerRef} className="faceplate-preview" />
    </>
  );
}
