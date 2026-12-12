// How far back a perspective camera has to sit, looking at the centre of
// a box from a given direction, for the whole box to be in view. Pure
// vector math, kept out of the three.js component so it's tested
// directly.
//
// Why this replaced a fixed camera position: the faceplate is ~214mm
// wide but only ~44mm tall, and the preview is a wide, short box whose
// proportions change with the column it sits in. A position tuned once
// by eye was right for neither.
//
// Why corners rather than a simple "width / tan(fov)" formula: that
// formula assumes you're looking straight at the face. The preview looks
// from slightly above and to one side (so the plate reads as 3D), and at
// that angle the near end of the plate is closer to the camera and
// appears larger — the simple formula let it run off the edge of the
// frame. Checking each of the box's 8 corners against the camera's
// horizontal and vertical field of view is exact for any view angle.

export type Vec3 = [number, number, number];

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normalize = (a: Vec3): Vec3 => {
  const len = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / len, a[1] / len, a[2] / len];
};

/**
 * @param size      the box's full width/height/depth, centred on the origin
 * @param direction from the box's centre toward the camera (needn't be unit length)
 * @param verticalFovDeg the camera's vertical field of view
 * @param aspect    viewport width / height
 * @param margin    1 = touching the frame edge; 1.1 = 10% breathing room
 * @returns distance from the box's centre to place the camera along `direction`
 */
export function fitDistance(
  size: Vec3,
  direction: Vec3,
  verticalFovDeg: number,
  aspect: number,
  margin = 1.1
): number {
  const toCamera = normalize(direction);
  const forward: Vec3 = [-toCamera[0], -toCamera[1], -toCamera[2]];
  const right = normalize(cross(forward, [0, 1, 0])); // world Y is up, as in three.js
  const up = cross(right, forward);

  const tanV = Math.tan((verticalFovDeg * Math.PI) / 360);
  const tanH = tanV * aspect;

  // For a corner c and camera at toCamera·d, the corner's depth in front
  // of the camera is d − c·toCamera. It's in view when its sideways and
  // vertical offsets fit within that depth × tan(half-FOV). Solve each
  // for d, and the camera must be at least as far as the worst corner.
  let distance = 0;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        const c: Vec3 = [(sx * size[0]) / 2, (sy * size[1]) / 2, (sz * size[2]) / 2];
        const base = dot(c, toCamera);
        distance = Math.max(
          distance,
          base + Math.abs(dot(c, right)) / tanH,
          base + Math.abs(dot(c, up)) / tanV
        );
      }
  return distance * margin;
}
