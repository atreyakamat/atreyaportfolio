import { clamp, lerp } from "../sim/math";
import type { Track } from "../sim/track";
import { Noise } from "../noise";

const step = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Ground height round a hill track. Near the road the ground follows the
 * road; between two legs it slopes from one to the other; far away it falls
 * to sea level. Flat tracks have flat ground.
 */
export class Terrain {
  static readonly CELL = 10;
  readonly cols: number;
  readonly rows: number;
  readonly height: Float32Array;
  readonly flat: boolean;

  constructor(
    track: Track,
    /** The hill stops here so the quay stays level. */
    private readonly quay: number,
    readonly x0 = -680,
    readonly z0 = quay,
    w = 1360,
    d = 960,
  ) {
    this.flat = !track.hill;
    this.cols = Math.round(w / Terrain.CELL) + 1;
    this.rows = Math.round(d / Terrain.CELL) + 1;
    this.height = new Float32Array(this.cols * this.rows);
    if (this.flat) return;
    const n = new Noise(404);
    const reach = track.halfWidth + 15;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = x0 + c * Terrain.CELL;
        const z = z0 + r * Terrain.CELL;
        let sum = 0;
        let weight = 0;
        let near = Infinity;
        let lowest = Infinity;
        for (let i = 0; i < track.count; i += 3) {
          const d2 = (track.x[i] - x) ** 2 + (track.z[i] - z) ** 2 + 1;
          const k = 1 / (d2 * d2);
          sum += track.y[i] * k;
          weight += k;
          if (d2 < near) near = d2;
          if (d2 < reach * reach) lowest = Math.min(lowest, track.y[i]);
        }
        near = Math.sqrt(near);
        let h = sum / weight;
        h *= 1 - step(110, 330, near);
        const rough = n.gradient(x / 46, z / 46) + 0.5 * n.gradient(x / 19 + 7, z / 19);
        h += rough * 7 * step(28, 95, near) * step(0, 14, h);
        h *= step(quay + 6, quay + 30, z);
        // Never let a slope poke through the road.
        if (lowest < Infinity) h = Math.min(h, lowest);
        this.height[r * this.cols + c] = Math.max(h - (lowest < Infinity ? 0.42 : 0), lowest < 0.5 ? -0.42 : -0.2);
      }
    }
  }

  at(x: number, z: number) {
    if (this.flat || z < this.quay) return 0;
    const u = clamp((x - this.x0) / Terrain.CELL, 0, this.cols - 1.001);
    const v = clamp((z - this.z0) / Terrain.CELL, 0, this.rows - 1.001);
    const c = Math.floor(u);
    const r = Math.floor(v);
    const g = (a: number, b: number) => this.height[b * this.cols + a];
    return lerp(lerp(g(c, r), g(c + 1, r), u - c), lerp(g(c, r + 1), g(c + 1, r + 1), u - c), v - r);
  }
}
