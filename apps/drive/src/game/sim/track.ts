import { CITIES } from "../content/cities";
import { getCity, type City, type CityId } from "./city";
import { blurLoop, centreline, type Waypoint } from "./line";
import { clamp, lerp, wrapAngle } from "./math";

/**
 * The roads of Port Sarelle. Each road is a closed centre line sampled about every
 * two metres. Cars are kept between two walls, `halfWidth` either side of it.
 *
 * Conventions: y is up, heading 0 faces +z, positive heading turns left.
 * `lateral` is metres right of the centre line, `s` is metres from the start.
 */
export const HALF_WIDTH = 10;

export type TrackId = "harbour" | "lantern" | CityId;
type Spot = [x: number, z: number];

export interface TrackDef {
  id: TrackId;
  name: string;
  blurb: string;
  points: Waypoint[];
  start: Spot;
  /** Points on the road at each mouth. */
  tunnel: [Spot, Spot] | null;
  /** The road follows the ground. Otherwise high parts stand on pillars. */
  hill: boolean;
  /** Stretches of worn cobbles. */
  cobbles: [Spot, Spot][];
  /** The open city this circuit runs through. */
  city?: CityId;
}

const HARBOUR: Waypoint[] = [
  { x: -330, z: 250, r: 52, y: 0 },
  { x: 40, z: 250, r: 110, y: 0 },
  { x: 140, z: 212, r: 110, y: 0 },
  { x: 365, z: 212, r: 58, y: 0 },
  { x: 365, z: 25, r: 46, y: 0 },
  { x: 130, z: 0, r: 240, y: 0 },
  { x: -140, z: 22, r: 240, y: 0 },
  { x: -365, z: 0, r: 62, y: 0 },
  { x: -365, z: -170, r: 150, y: 0 },
  { x: -300, z: -335, r: 95, y: 7 },
  { x: 60, z: -350, r: 400, y: 9 },
  { x: 335, z: -315, r: 85, y: 6 },
  { x: 335, z: -205, r: 0, y: 0 },
  { x: 335, z: -125, r: 50, y: 0 },
  { x: 230, z: -125, r: 0, y: 0 },
  { x: 100, z: -125, r: 48, y: 2.5 },
  { x: 100, z: -38, r: 0, y: 8.6 },
  { x: 100, z: 38, r: 0, y: 8.6 },
  { x: 100, z: 122, r: 50, y: 2.5 },
  { x: -20, z: 122, r: 0, y: 0 },
  { x: -120, z: 122, r: 160, y: 0 },
  { x: -230, z: 98, r: 160, y: 0 },
  { x: -345, z: 118, r: 50, y: 0 },
];

/** Up through three hairpins, along the ridge, then a fast run down to the quay. */
const LANTERN: Waypoint[] = [
  { x: 330, z: -235, r: 60, y: 0 },
  { x: 330, z: -64, r: 60, y: 7 },
  { x: 76, z: -64, r: 27, y: 17 },
  { x: 76, z: -6, r: 27, y: 20 },
  { x: 292, z: -6, r: 28, y: 31 },
  { x: 292, z: 54, r: 28, y: 34 },
  { x: 84, z: 54, r: 28, y: 44 },
  { x: 84, z: 114, r: 28, y: 47 },
  { x: 260, z: 114, r: 60, y: 55 },
  { x: 348, z: 226, r: 80, y: 63 },
  { x: 262, z: 338, r: 80, y: 71 },
  { x: 60, z: 352, r: 220, y: 74 },
  { x: -96, z: 296, r: 150, y: 70 },
  { x: -240, z: 330, r: 90, y: 60 },
  { x: -304, z: 176, r: 95, y: 43 },
  { x: -226, z: 56, r: 90, y: 29 },
  { x: -338, z: -72, r: 120, y: 13 },
  { x: -338, z: -235, r: 62, y: 0 },
  { x: -200, z: -235, r: 0, y: 0 },
];

export const TRACKS: TrackDef[] = [
  {
    id: "harbour", name: "Quay Loop", blurb: "Flat out past the harbour. Flyover, causeway, tunnel.",
    points: HARBOUR, start: [-150, 250], tunnel: [[-365, -62], [-338, -232]], hill: false, cobbles: [],
  },
  {
    id: "lantern", name: "Lantern Hill", blurb: "Three hairpins up, a cobbled bend, then a long fast drop to the sea.",
    points: LANTERN, start: [-60, -235], tunnel: [[40, 350], [-62, 310]], hill: true, cobbles: [[[250, -6], [240, 54]]],
  },
  ...CITIES.map((c): TrackDef => ({
    id: c.id, name: c.name, blurb: c.circuit.blurb, points: c.circuit.points.map(([x, z, r]) => ({ x, z, r, y: 0 })), start: c.circuit.start, tunnel: null, hill: true, cobbles: [], city: c.id,
  })),
];
/** The two tracks of Port Sarelle, which cars are balanced on. */
export const HOME: TrackId[] = ["harbour", "lantern"];

export interface TrackPoint {
  s: number;
  lateral: number;
  /** Heading of the road here. */
  heading: number;
  index: number;
}

export interface Region {
  from: number;
  to: number;
}

export class Track {
  /** Names this track and direction in saved records. */
  readonly key: string;
  readonly id: TrackId;
  readonly name: string;
  readonly hill: boolean;
  /** The city around it, whose ground and buildings are real. */
  readonly land: City | null;
  /** Cobbled stretches, by distance along the road. */
  readonly cobbles: Region[];
  /** The same road the usual way round. The city is planned from this one. */
  readonly forward: Track;
  readonly count: number;
  readonly length: number;
  readonly step: number;
  readonly halfWidth = HALF_WIDTH;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly heading: Float32Array;
  /** Signed, positive bends left. */
  readonly curvature: Float32Array;
  /** Fast line, as lateral offset. */
  readonly line: Float32Array;
  readonly lineCurvature: Float32Array;
  readonly tunnel: Region;
  readonly startS: number;

  constructor(def: TrackDef, reverseOf?: Track) {
    this.id = def.id;
    this.name = def.name;
    this.hill = def.hill;
    this.key = reverseOf ? `${def.id}-r` : def.id;
    this.forward = reverseOf ?? this;
    this.land = def.city ? getCity(def.city) : null;
    const { dense, cum, total, xs, zs } = centreline(def.points);
    const n = xs.length;

    // Height keys, blended with a cosine between neighbours.
    const keys = dense
      .map((p, i) => ({ s: cum[i], y: p.y }))
      .filter((k): k is { s: number; y: number } => k.y !== null);
    let ys = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const s = (i / n) * total;
      let k = keys.findIndex((key) => key.s > s);
      if (k === -1) k = 0;
      const next = keys[k];
      const prev = keys[(k + keys.length - 1) % keys.length];
      const span = (next.s - prev.s + total) % total || total;
      const t = ((s - prev.s + total) % total) / span;
      ys[i] = lerp(prev.y, next.y, (1 - Math.cos(Math.PI * t)) / 2);
    }
    ys = blurLoop(blurLoop(ys, 5), 5);
    // City streets lie on the ground.
    if (this.land) for (let i = 0; i < n; i++) ys[i] = this.land.heightAt(xs[i], zs[i]);

    if (reverseOf) for (const a of [xs, ys, zs]) a.reverse();
    this.count = n;
    this.x = Float32Array.from(xs);
    this.y = Float32Array.from(ys);
    this.z = Float32Array.from(zs);
    this.heading = new Float32Array(n);
    this.curvature = new Float32Array(n);
    let len = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      len += Math.hypot(xs[j] - xs[i], zs[j] - zs[i]);
    }
    this.length = len;
    this.step = len / n;
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n;
      const b = (i + 1) % n;
      this.heading[i] = Math.atan2(xs[b] - xs[a], zs[b] - zs[a]);
    }
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n;
      const b = (i + 1) % n;
      this.curvature[i] = wrapAngle(this.heading[b] - this.heading[a]) / (2 * this.step);
    }
    const line = this.solveLine();
    this.line = line.offset;
    this.lineCurvature = line.curvature;

    this.startS = this.project(...def.start).s;
    const region = ([a, b]: [Spot, Spot]): Region => {
      const [from, to] = [this.project(...a).s, this.project(...b).s];
      return reverseOf ? { from: to, to: from } : { from, to };
    };
    // No tunnel: a stretch that nothing is ever inside.
    this.tunnel = def.tunnel ? region(def.tunnel) : { from: -1e6, to: -1e6 };
    this.cobbles = def.cobbles.map(region);
  }

  /** Fast line through the loop, found by relaxation inside the road edges. */
  private solveLine() {
    const n = this.count;
    const limit = this.halfWidth - 3.1;
    const off = new Float64Array(n);
    const rx = new Float64Array(n);
    const rz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      rx[i] = -Math.cos(this.heading[i]);
      rz[i] = Math.sin(this.heading[i]);
    }
    // Minimise bending (not length), coarse to fine, so the line runs wide,
    // clips the inside, then runs wide again.
    for (const [gap, iters] of [
      [24, 250],
      [12, 250],
      [6, 200],
      [3, 100],
    ]) {
      const target = (i: number) => {
        let mx = 0;
        let mz = 0;
        for (const [k, w] of [
          [-2 * gap, -1],
          [-gap, 4],
          [gap, 4],
          [2 * gap, -1],
        ]) {
          const j = (i + k + n) % n;
          mx += (w / 6) * (this.x[j] + rx[j] * off[j]);
          mz += (w / 6) * (this.z[j] + rz[j] * off[j]);
        }
        return (mx - this.x[i]) * rx[i] + (mz - this.z[i]) * rz[i];
      };
      for (let iter = 0; iter < iters; iter++) {
        for (let i = 0; i < n; i++) {
          off[i] = clamp(off[i] + (target(i) - off[i]) * 0.5, -limit, limit);
        }
      }
    }
    const curvature = new Float32Array(n);
    const g = 5;
    for (let i = 0; i < n; i++) {
      const at = (k: number) => {
        const j = (k + n) % n;
        return [this.x[j] + rx[j] * off[j], this.z[j] + rz[j] * off[j]];
      };
      const [ax, az] = at(i - g);
      const [bx, bz] = at(i);
      const [cx, cz] = at(i + g);
      const h1 = Math.atan2(bx - ax, bz - az);
      const h2 = Math.atan2(cx - bx, cz - bz);
      const d = (Math.hypot(bx - ax, bz - az) + Math.hypot(cx - bx, cz - bz)) / 2;
      curvature[i] = wrapAngle(h2 - h1) / d;
    }
    return { offset: Float32Array.from(off), curvature };
  }

  wrapS(s: number) {
    const r = s % this.length;
    return r < 0 ? r + this.length : r;
  }

  /** Shortest signed distance along the road from a to b. */
  deltaS(a: number, b: number) {
    let d = (b - a) % this.length;
    if (d > this.length / 2) d -= this.length;
    if (d < -this.length / 2) d += this.length;
    return d;
  }

  private sampleAt(arr: Float32Array, s: number) {
    const f = this.wrapS(s) / this.step;
    const i = Math.floor(f) % this.count;
    return lerp(arr[i], arr[(i + 1) % this.count], f - Math.floor(f));
  }

  heightAt(s: number) {
    return this.sampleAt(this.y, s);
  }
  curvatureAt(s: number) {
    return this.sampleAt(this.curvature, s);
  }
  lineAt(s: number) {
    return this.sampleAt(this.line, s);
  }
  lineCurvatureAt(s: number) {
    return this.sampleAt(this.lineCurvature, s);
  }
  headingAt(s: number) {
    const f = this.wrapS(s) / this.step;
    const i = Math.floor(f) % this.count;
    const a = this.heading[i];
    return a + wrapAngle(this.heading[(i + 1) % this.count] - a) * (f - Math.floor(f));
  }
  slopeAt(s: number) {
    return (this.heightAt(s + 3) - this.heightAt(s - 3)) / 6;
  }

  onCobbles(s: number) {
    const w = this.wrapS(s);
    return this.cobbles.some((c) => w > c.from && w < c.to);
  }

  /** True where the road stands on pillars instead of the ground. */
  raised(i: number, over = 0.5) {
    return !this.hill && this.y[i] > over;
  }

  /** How rough the ground is, 0 to 1. The gutters are broken up. */
  roughAt(s: number, lateral: number) {
    const gutter = clamp((Math.abs(lateral) - (this.halfWidth - 1.7)) / 0.5, 0, 1) * 0.5;
    return Math.max(gutter, this.onCobbles(s) ? 0.35 : 0);
  }

  /** World position of a point on the road. */
  pointAt(s: number, lateral = 0) {
    const h = this.headingAt(s);
    return {
      x: this.sampleAt(this.x, s) - Math.cos(h) * lateral,
      y: this.heightAt(s),
      z: this.sampleAt(this.z, s) + Math.sin(h) * lateral,
      heading: h,
    };
  }

  inTunnel(s: number, margin = 0) {
    const w = this.wrapS(s);
    return w > this.tunnel.from - margin && w < this.tunnel.to + margin;
  }

  /**
   * Nearest road position. Pass the previous index as `hint` so a car on the
   * flyover is never matched to the street below it.
   */
  project(x: number, z: number, hint = -1, out?: TrackPoint): TrackPoint {
    const n = this.count;
    let best = 0;
    let bestD = Infinity;
    if (hint < 0) {
      for (let i = 0; i < n; i++) {
        const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    } else {
      const reach = 14;
      for (let k = -reach; k <= reach; k++) {
        const i = (hint + k + n) % n;
        const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    const h = this.heading[best];
    const dx = x - this.x[best];
    const dz = z - this.z[best];
    const along = clamp(dx * Math.sin(h) + dz * Math.cos(h), -this.step, this.step);
    const s = this.wrapS(best * this.step + along);
    const res = out ?? { s: 0, lateral: 0, heading: 0, index: 0 };
    res.s = s;
    res.heading = this.headingAt(s);
    // Measure sideways from the interpolated centre for a smooth wall.
    const px = this.sampleAt(this.x, s);
    const pz = this.sampleAt(this.z, s);
    res.lateral = -(x - px) * Math.cos(res.heading) + (z - pz) * Math.sin(res.heading);
    res.index = best;
    return res;
  }
}

const shared = new Map<string, Track>();
/** Tracks never change, so one copy of each is shared by everything. */
export function getTrack(id: TrackId = "harbour", reverse = false): Track {
  const key = reverse ? `${id}-r` : id;
  let t = shared.get(key);
  if (!t) {
    const def = TRACKS.find((d) => d.id === id) ?? TRACKS[0];
    t = new Track(def, reverse ? getTrack(id) : undefined);
    shared.set(key, t);
  }
  return t;
}
/** Every track, both ways round. */
/** The two closed roads that cars and careers are balanced on. */
export const homeTracks = () => HOME.flatMap((id) => [getTrack(id), getTrack(id, true)]);
export const allTracks = () => TRACKS.flatMap((d) => [getTrack(d.id), getTrack(d.id, true)]);
export const trackKey = (id: TrackId, reverse: boolean) => (reverse ? `${id}-r` : id);
/** Name to show, from a saved key. */
export function trackLabel(id: TrackId, reverse: boolean) {
  const d = TRACKS.find((t) => t.id === id) ?? TRACKS[0];
  return reverse ? `${d.name}, reversed` : d.name;
}
