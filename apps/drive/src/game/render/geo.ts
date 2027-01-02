import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type V3 = [number, number, number];
export type V2 = [number, number];

/** Collects loose triangles, then turns them into one geometry. */
export class Tris {
  private pos: number[] = [];
  private uv: number[] = [];

  get empty() {
    return this.pos.length === 0;
  }

  tri(a: V3, b: V3, c: V3, ua: V2 = [0, 0], ub: V2 = [0, 0], uc: V2 = [0, 0]) {
    // A triangle with no area has no normal, and one bad normal turns into a
    // black square once bloom has spread it.
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-9) return;
    this.pos.push(...a, ...b, ...c);
    this.uv.push(...ua, ...ub, ...uc);
  }

  /** Counter-clockwise quad a b c d. */
  quad(a: V3, b: V3, c: V3, d: V3, uvs?: [V2, V2, V2, V2]) {
    const u = uvs ?? [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    this.tri(a, b, c, u[0], u[1], u[2]);
    this.tri(a, c, d, u[0], u[2], u[3]);
  }

  /** Quad plus its mirror image across x = 0. */
  quadMirror(a: V3, b: V3, c: V3, d: V3) {
    this.quad(a, b, c, d);
    const m = (p: V3): V3 => [-p[0], p[1], p[2]];
    this.quad(m(d), m(c), m(b), m(a));
  }

  build(crease = 0.6): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    return toCreasedNormals(g, crease);
  }
}

/** Box with an optional taper: the +z or +y face can be scaled. */
export function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  opts: { rx?: number; ry?: number; rz?: number; topW?: number; topD?: number } = {},
) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (opts.topW !== undefined || opts.topD !== undefined) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) {
        p.setX(i, p.getX(i) * (opts.topW ?? 1));
        p.setZ(i, p.getZ(i) * (opts.topD ?? 1));
      }
    }
    g.computeVertexNormals();
  }
  const m = new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0))
    .setPosition(x, y, z);
  return g.applyMatrix4(m);
}

export function mirrored(g: THREE.BufferGeometry) {
  const m = g.clone().toNonIndexed();
  const p = m.attributes.position;
  const n = m.attributes.normal;
  const u = m.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, -p.getX(i));
    n.setX(i, -n.getX(i));
  }
  // Flip winding.
  for (let i = 0; i < p.count; i += 3) {
    for (const [attr, size] of [
      [p, 3],
      [n, 3],
      [u, 2],
    ] as const) {
      if (!attr) continue;
      const a = attr.array as Float32Array;
      for (let k = 0; k < size; k++) {
        const t = a[(i + 1) * size + k];
        a[(i + 1) * size + k] = a[(i + 2) * size + k];
        a[(i + 2) * size + k] = t;
      }
    }
  }
  return m;
}

export const pair = (g: THREE.BufferGeometry) => [g, mirrored(g)];

/** Merge parts that may differ in indexing or attributes. */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p.clone();
    for (const name of Object.keys(g.attributes)) {
      if (!["position", "normal", "uv", "color"].includes(name)) g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute("uv", new THREE.Float32BufferAttribute(g.attributes.position.count * 2, 2));
    }
    return g;
  });
  const anyColor = clean.some((g) => g.attributes.color);
  if (anyColor) clean.forEach((g) => g.attributes.color || paintGeometry(g, "#ffffff"));
  const out = mergeGeometries(clean, false);
  if (!out) throw new Error("Could not merge geometry");
  clean.forEach((g) => g.dispose());
  return out;
}

export function paintGeometry(g: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Straight-line lookup through sorted [position, value] keys, smoothed. */
export function curve(keys: V2[]) {
  return (p: number) => {
    if (p <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (p <= keys[i][0]) {
        const [a, va] = keys[i - 1];
        const [b, vb] = keys[i];
        const t = (p - a) / (b - a);
        return va + (vb - va) * t;
      }
    }
    return keys[keys.length - 1][1];
  };
}
