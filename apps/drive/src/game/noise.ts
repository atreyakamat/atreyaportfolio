import { makeRng } from "./sim/math";

/**
 * One home for every kind of noise in the game. The TypeScript half paints
 * textures and lays out hills; the GLSL half below runs inside shaders. No
 * three.js here, so it can be tested and used by the simulation.
 *
 * Every function takes a `period`: with a whole number the pattern repeats
 * after that many cells, so a texture tiles without a seam. 0 never repeats.
 */
export interface Cell {
  /** Distance to the nearest and second nearest point. */
  f1: number;
  f2: number;
  /** Random 0 to 1 value that belongs to the nearest cell. */
  id: number;
}

const SIZE = 256;
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (i: number, period: number) => (period > 0 ? ((i % period) + period) % period : i);

export class Noise {
  private readonly perm = new Uint8Array(SIZE * 2);
  private readonly rand = new Float32Array(SIZE);

  constructor(readonly seed: number) {
    const rnd = makeRng(seed);
    const p = Array.from({ length: SIZE }, (_, i) => i);
    for (let i = SIZE - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < SIZE * 2; i++) this.perm[i] = p[i & 255];
    for (let i = 0; i < SIZE; i++) this.rand[i] = rnd();
  }

  private hash(x: number, y: number, period: number) {
    return this.perm[this.perm[wrap(x, period) & 255] + (wrap(y, period) & 255)];
  }

  /** Smooth random heights, 0 to 1. */
  value(x: number, y: number, period = 0) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const u = fade(x - ix);
    const v = fade(y - iy);
    const r = this.rand;
    const a = mix(r[this.hash(ix, iy, period)], r[this.hash(ix + 1, iy, period)], u);
    const b = mix(r[this.hash(ix, iy + 1, period)], r[this.hash(ix + 1, iy + 1, period)], u);
    return mix(a, b, v);
  }

  /** Random slopes instead of heights: rounder shapes. About -1 to 1. */
  gradient(x: number, y: number, period = 0) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const dot = (cx: number, cy: number) => {
      const a = (this.hash(ix + cx, iy + cy, period) / SIZE) * Math.PI * 2;
      return Math.cos(a) * (fx - cx) + Math.sin(a) * (fy - cy);
    };
    const u = fade(fx);
    const v = fade(fy);
    return mix(mix(dot(0, 0), dot(1, 0), u), mix(dot(0, 1), dot(1, 1), u), v) * 1.41;
  }

  /** Layers of noise, each finer and fainter. 0 to 1. */
  fractal(x: number, y: number, octaves = 4, period = 0, kind: "value" | "gradient" = "value") {
    let sum = 0;
    let amp = 0.5;
    let total = 0;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      const n = kind === "value" ? this.value(x * f, y * f, period * f) : this.gradient(x * f, y * f, period * f) * 0.5 + 0.5;
      sum += n * amp;
      total += amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum / total;
  }

  /** One random point per cell: pebbles, cracks, caustics. */
  cell(x: number, y: number, period = 0): Cell {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let f1 = 9;
    let f2 = 9;
    let id = 0;
    for (let cy = -1; cy <= 1; cy++) {
      for (let cx = -1; cx <= 1; cx++) {
        const h = this.hash(ix + cx, iy + cy, period);
        const dx = ix + cx + this.rand[h] - x;
        const dy = iy + cy + this.rand[(h * 7 + 31) & 255] - y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < f1) {
          f2 = f1;
          f1 = d;
          id = this.rand[(h * 13 + 101) & 255];
        } else if (d < f2) f2 = d;
      }
    }
    return { f1, f2, id };
  }
}

/** The same four kinds for shaders. Include once per shader. */
export const NOISE_GLSL = /* glsl */ `
#ifndef KB_NOISE
#define KB_NOISE
float kbHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 kbHash2(vec2 p){ float n = kbHash(p); return vec2(n, kbHash(p + n * 17.17 + 3.1)); }
float kbValue(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(kbHash(i), kbHash(i + vec2(1,0)), f.x), mix(kbHash(i + vec2(0,1)), kbHash(i + vec2(1,1)), f.x), f.y);
}
float kbSlope(vec2 i, vec2 f){ float a = kbHash(i) * 6.2831853; return dot(vec2(cos(a), sin(a)), f); }
float kbGradient(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return 1.41 * mix(mix(kbSlope(i, f), kbSlope(i + vec2(1,0), f - vec2(1,0)), u.x), mix(kbSlope(i + vec2(0,1), f - vec2(0,1)), kbSlope(i + vec2(1,1), f - vec2(1,1)), u.x), u.y);
}
float kbFractal(vec2 p){
  return (kbValue(p) * 0.5 + kbValue(p * 2.0 + 3.7) * 0.25 + kbValue(p * 4.0 + 9.2) * 0.125 + kbValue(p * 8.0 + 1.3) * 0.0625) / 0.9375;
}
// Nearest and second nearest distance. Points drift with t.
vec2 kbCell(vec2 p, float t){
  vec2 i = floor(p); vec2 f = fract(p); vec2 d = vec2(9.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(float(x), float(y));
    vec2 o = 0.5 + 0.42 * sin(t + 6.2831853 * kbHash2(i + c));
    float k = length(c + o - f);
    if (k < d.x) { d.y = d.x; d.x = k; } else if (k < d.y) d.y = k;
  }
  return d;
}
#endif`;
