import { lerp, wrapAngle } from "./math";

export interface Waypoint {
  x: number;
  z: number;
  /** Corner radius. 0 marks a height key on a straight. */
  r: number;
  y: number;
}

/** Straights joined by arcs. Throws if two corners overlap. */
export function densePolyline(WAYPOINTS: Waypoint[]) {
  const n = WAYPOINTS.length;
  const pts: { x: number; z: number; y: number | null }[] = [];
  let used = 0;
  for (let i = 0; i < n; i++) {
    const a = WAYPOINTS[(i + n - 1) % n];
    const b = WAYPOINTS[i];
    const c = WAYPOINTS[(i + 1) % n];
    const inX = b.x - a.x;
    const inZ = b.z - a.z;
    const inL = Math.hypot(inX, inZ);
    const outX = c.x - b.x;
    const outZ = c.z - b.z;
    const outL = Math.hypot(outX, outZ);
    const h1 = Math.atan2(inX, inZ);
    const h2 = Math.atan2(outX, outZ);
    const turn = wrapAngle(h2 - h1);
    if (b.r === 0 || Math.abs(turn) < 1e-3) {
      used = 0;
      pts.push({ x: b.x, z: b.z, y: b.y });
      continue;
    }
    const t = b.r * Math.tan(Math.abs(turn) / 2);
    if (t + used > inL || t > outL) throw new Error(`Corner ${i} radius too large`);
    used = t;
    const sx = b.x - (inX / inL) * t;
    const sz = b.z - (inZ / inL) * t;
    const steps = Math.max(4, Math.ceil((Math.abs(turn) * b.r) / 1.5));
    const side = Math.sign(turn);
    // Arc centre sits on the inside of the turn (left for positive).
    const cx = sx + Math.cos(h1) * b.r * side;
    const cz = sz - Math.sin(h1) * b.r * side;
    for (let k = 0; k <= steps; k++) {
      const h = h1 + (turn * k) / steps;
      pts.push({
        x: cx - Math.cos(h) * b.r * side,
        z: cz + Math.sin(h) * b.r * side,
        y: k === Math.round(steps / 2) ? b.y : null,
      });
    }
  }
  return pts;
}

/** Blur round a loop, to ease in and out of corners. */
export function blurLoop(src: Float64Array, w: number) {
  const n = src.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -w; k <= w; k++) sum += src[(i + k + n) % n];
    out[i] = sum / (2 * w + 1);
  }
  return out;
}

/** Centre line of a closed road, sampled about every two metres. */
export function centreline(points: Waypoint[]) {
  const dense = densePolyline(points);
  const m = dense.length;
  const cum = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) {
    const a = dense[i];
    const b = dense[(i + 1) % m];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.z - a.z);
  }
  const total = cum[m];
  const n = Math.round(total / 2);
  let xs = new Float64Array(n);
  let zs = new Float64Array(n);
  for (let i = 0, k = 0; i < n; i++) {
    const s = (i / n) * total;
    while (cum[k + 1] < s) k++;
    const t = (s - cum[k]) / (cum[k + 1] - cum[k] || 1);
    const a = dense[k];
    const b = dense[(k + 1) % m];
    xs[i] = lerp(a.x, b.x, t);
    zs[i] = lerp(a.z, b.z, t);
  }
  for (let p = 0; p < 3; p++) {
    xs = blurLoop(xs, 4);
    zs = blurLoop(zs, 4);
  }
  return { dense, cum, total, xs, zs };
}
