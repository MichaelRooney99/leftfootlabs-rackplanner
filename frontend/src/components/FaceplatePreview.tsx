import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";
import { geom3ToThreeGeometry } from "../lib/geom3ToThree";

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

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 2000);
    // The generated faceplate is real-world-wide (~200mm+) and only a
    // couple mm thick — a camera distance and near/far plane tuned to
    // that real scale, not three.js's default unit-cube assumptions.
    camera.position.set(50, 150, 300);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const threeGeometry = geom3ToThreeGeometry(geometry);
    threeGeometry.center(); // real generated coordinates start at the origin corner, not centered — center for a sane default view
    const material = new THREE.MeshStandardMaterial({ color: 0x7597ac, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(threeGeometry, material);
    scene.add(mesh);

    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    const directional = new THREE.DirectionalLight(0xffffff, 0.8);
    directional.position.set(1, 1, 1);
    scene.add(ambient, directional);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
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
      camera.aspect = newWidth / height;
      camera.updateProjectionMatrix();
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
