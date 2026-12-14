import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import { geom3ToThreeGeometry } from "../lib/geom3ToThree";
import { fitDistance, type Vec3 } from "../lib/cameraFit";

// A fairly narrow field of view: with a wide one the camera has to sit
// very close to a 214mm plate, and the near end balloons (fisheye). 30°
// keeps the plate's proportions honest.
const FOV_DEG = 30;
// Mostly face-on, tipped slightly up and to the side so the plate's
// thickness and the cutouts' depth still read as 3D.
const VIEW_DIRECTION: Vec3 = [0.2, 0.3, 1];

// A real three.js scene, not a static image — the whole point of a
// preview is confirming the actual generated geometry looks right
// before committing to a download, rather than a blind download with
// no way to check it first.
export function FaceplatePreview({ geometry }: { geometry: Geom3 }) {
  const containerRef = useRef<HTMLDivElement>(null);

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
    threeGeometry.center(); // real generated coordinates start at the origin corner, not centered — center for a sane default view
    threeGeometry.computeBoundingBox();
    const size = new THREE.Vector3();
    threeGeometry.boundingBox!.getSize(size);

    // Places the camera so the whole plate fills the view (see
    // lib/cameraFit.ts). Re-run on resize: a narrower preview needs the
    // camera further back.
    const direction = new THREE.Vector3(...VIEW_DIRECTION).normalize();
    function fitCamera(aspect: number) {
      const distance = fitDistance([size.x, size.y, size.z], VIEW_DIRECTION, FOV_DEG, aspect);
      camera.aspect = aspect;
      camera.position.copy(direction).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    }
    fitCamera(width / height);
    const material = new THREE.MeshStandardMaterial({ color: 0x7597ac, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(threeGeometry, material);
    scene.add(mesh);

    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    const directional = new THREE.DirectionalLight(0xffffff, 0.8);
    directional.position.set(1, 1, 1);
    scene.add(ambient, directional);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    // Keep zoom within a sensible range of the fitted view, so scrolling
    // can't lose the plate entirely or fly inside it.
    const fitted = camera.position.length();
    controls.minDistance = fitted * 0.3;
    controls.maxDistance = fitted * 3;
    controls.update();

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
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      threeGeometry.dispose();
      material.dispose();
      container.removeChild(renderer.domElement);
    };
  }, [geometry]);

  return <div ref={containerRef} className="faceplate-preview" />;
}
