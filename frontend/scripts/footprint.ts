// The leftfootLabs footprint mark, as polygons — for the tray floor.
//
// Source: the same mark as the portfolio site's img/leftFootPrint.svg
// (viewBox 0 0 512 512): one path for the sole and one per toe. The path
// data is copied here verbatim so the tray build doesn't depend on another
// repo, and flattened to polygons with the tiny parser below (the mark
// only uses M, c, C and z — absolute move, relative and absolute cubic
// Béziers, close).

const PATHS = [
  "M358.408,132.806c-17.392-41.261-80.604-54.014-141.185-28.48c-56.225,23.702-90.418,72.044-81.14,111.865c0.415,2.929,1.377,5.954,2.944,9.087c0.804,1.91,1.708,3.761,2.706,5.55c18.241,37.827,26.862,69.947,32.894,99.554c11.091,54.453,12.077,82.24,11.983,104.85c-0.002,0.693,0.018,1.338,0.051,1.952c1.037,41.49,34.976,74.816,76.717,74.816c42.404,0,76.771-34.374,76.771-76.768c0-22.996-10.826-41.587-26.136-57.683c-1.367-1.735-3.305-4.073-3.67-4.61c-6.611-9.774-10.118-14.601-14.568-29.136c-11.501-37.568,5.945-85.597,33.548-119.235c0.696-0.844,0.566-0.675,0.199-0.217C359.27,192.207,369.123,158.224,358.408,132.806z",
  "M368.14,1.151c-25.09,0-45.432,20.338-45.432,45.432c0,25.088,20.342,45.426,45.432,45.426c25.088,0,45.432-20.338,45.432-45.426C413.572,21.489,393.228,1.151,368.14,1.151z",
  "M268.367,68.434c18.892,0,34.214-15.318,34.214-34.217C302.581,15.325,287.259,0,268.367,0c-18.898,0-34.22,15.325-34.22,34.217C234.148,53.115,249.469,68.434,268.367,68.434z",
  "M189.291,85.687c17.786,0,32.204-14.421,32.204-32.204c0-17.789-14.418-32.204-32.204-32.204c-17.786,0-32.207,14.415-32.207,32.204C157.084,71.266,171.505,85.687,189.291,85.687z",
  "M155.936,102.362c0-15.88-12.875-28.751-28.754-28.751c-15.88,0-28.754,12.872-28.754,28.751c0,15.885,12.875,28.757,28.754,28.757C143.061,131.118,155.936,118.246,155.936,102.362z",
];

type Pt = [number, number];

// Flattens one path to a polygon, `steps` line segments per Bézier curve.
export function flattenPath(d: string, steps = 16): Pt[] {
  const tokens = d.match(/[MmCcZz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out: Pt[] = [];
  let i = 0;
  let cmd = "";
  let cur: Pt = [0, 0];
  const num = () => parseFloat(tokens[i++]);
  while (i < tokens.length) {
    if (/[MmCcZz]/.test(tokens[i])) cmd = tokens[i++];
    if (cmd === "M") {
      cur = [num(), num()];
      out.push(cur);
      cmd = "C"; // per the SVG spec, numbers after a moveto continue as the next command
    } else if (cmd === "c" || cmd === "C") {
      const rel = cmd === "c";
      const p = [0, 1, 2].map(() => {
        const x = num(), y = num();
        return (rel ? [cur[0] + x, cur[1] + y] : [x, y]) as Pt;
      });
      const p0 = cur;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, u = 1 - t;
        out.push([
          u * u * u * p0[0] + 3 * u * u * t * p[0][0] + 3 * u * t * t * p[1][0] + t * t * t * p[2][0],
          u * u * u * p0[1] + 3 * u * u * t * p[0][1] + 3 * u * t * t * p[1][1] + t * t * t * p[2][1],
        ]);
      }
      cur = p[2];
    } else if (cmd === "z" || cmd === "Z") {
      break;
    }
  }
  // The last point repeats the first after a close; drop it.
  const [a, b] = [out[0], out[out.length - 1]];
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) out.pop();
  return out;
}

const signedArea = (poly: Pt[]) =>
  poly.reduce((sum, [x, y], k) => {
    const [nx, ny] = poly[(k + 1) % poly.length];
    return sum + x * ny - nx * y;
  }, 0) / 2;

/**
 * The footprint as polygons in tray floor coordinates (mm), sized to
 * `length` heel to toe and centred on (cx, cy). Toes point toward +Y —
 * toward the back of the tray, as if stepping into the rack — and the
 * SVG's downward Y is flipped so the left foot still reads as a left
 * foot from above. Every polygon is wound counter-clockwise.
 */
export function footprintPolygons(length: number, cx: number, cy: number): Pt[][] {
  const raw = PATHS.map((d) => flattenPath(d));
  const all = raw.flat();
  const [minX, maxX] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  const [minY, maxY] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
  const scale = length / (maxY - minY);
  const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
  return raw.map((poly) => {
    const placed = poly.map(([x, y]) => [cx + (x - midX) * scale, cy - (y - midY) * scale] as Pt);
    return signedArea(placed) < 0 ? placed.reverse() : placed;
  });
}
