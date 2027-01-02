import * as THREE from "three";
import type { V2, V3 } from "./geo";

const SQUARE: [V2, V2, V2, V2] = [[0, 0], [1, 0], [1, 1], [0, 1]];

/** Flat-shaded quads and triangles with a colour each, for whole blocks of houses. */
export class Mass {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly idx: number[] = [];

  get empty() {
    return this.idx.length === 0;
  }

  /** Counter-clockwise. */
  tri(a: V3, b: V3, c: V3, color: THREE.Color, uv: [V2, V2, V2] = [[0, 0], [1, 0], [0.5, 1]]) {
    const n = normal(a, b, c);
    if (!n) return;
    const i = this.pos.length / 3;
    this.put(a, uv[0], n, color);
    this.put(b, uv[1], n, color);
    this.put(c, uv[2], n, color);
    this.idx.push(i, i + 1, i + 2);
  }

  quad(a: V3, b: V3, c: V3, d: V3, color: THREE.Color, uv = SQUARE) {
    const n = normal(a, b, c) ?? normal(a, c, d);
    if (!n) return;
    const i = this.pos.length / 3;
    this.put(a, uv[0], n, color);
    this.put(b, uv[1], n, color);
    this.put(c, uv[2], n, color);
    this.put(d, uv[3], n, color);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** Four sides and a lid. `at` maps local points to the world. */
  block(at: (x: number, y: number, z: number) => V3, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: THREE.Color, scale = 0.25) {
    const [w, d, h] = [(x1 - x0) * scale, (z1 - z0) * scale, (y1 - y0) * scale];
    const side = (u: number): [V2, V2, V2, V2] => [[0, 0], [u, 0], [u, h], [0, h]];
    this.quad(at(x0, y0, z1), at(x1, y0, z1), at(x1, y1, z1), at(x0, y1, z1), color, side(w));
    this.quad(at(x1, y0, z1), at(x1, y0, z0), at(x1, y1, z0), at(x1, y1, z1), color, side(d));
    this.quad(at(x1, y0, z0), at(x0, y0, z0), at(x0, y1, z0), at(x1, y1, z0), color, side(w));
    this.quad(at(x0, y0, z0), at(x0, y0, z1), at(x0, y1, z1), at(x0, y1, z0), color, side(d));
    this.quad(at(x0, y1, z1), at(x1, y1, z1), at(x1, y1, z0), at(x0, y1, z0), color, [[0, 0], [w, 0], [w, d], [0, d]]);
  }

  private put(p: V3, uv: V2, n: V3, c: THREE.Color) {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push(uv[0], uv[1]);
    this.col.push(c.r, c.g, c.b);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

function normal(a: V3, b: V3, c: V3): V3 | null {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const x = uy * vz - uz * vy;
  const y = uz * vx - ux * vz;
  const z = ux * vy - uy * vx;
  const l = Math.hypot(x, y, z);
  return l < 1e-9 ? null : [x / l, y / l, z / l];
}
