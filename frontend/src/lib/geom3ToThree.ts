import * as THREE from "three";
import type { Geom3 } from "@jscad/modeling/src/geometries/types";

// JSCAD's own CSG output is always convex n-gons (confirmed directly —
// a real boolean subtraction produces quads, not arbitrary concave
// shapes), so fan triangulation from each polygon's first vertex is a
// real, correct triangulation here, not an approximation that would
// only work for simple cases.
export function geom3ToThreeGeometry(geom: Geom3): THREE.BufferGeometry {
  const positions: number[] = [];

  for (const polygon of geom.polygons) {
    const vertices = polygon.vertices;
    for (let i = 1; i < vertices.length - 1; i++) {
      positions.push(...vertices[0], ...vertices[i], ...vertices[i + 1]);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
