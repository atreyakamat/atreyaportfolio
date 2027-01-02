import { clamp, makeRng } from "../sim/math";
import type { Track } from "../sim/track";
import { SIGNS } from "./signs";
import { Terrain } from "./terrain";

/** Where everything in Port Sarelle stands. Pure data, so it can be tested. */
export interface Building {
  x: number;
  z: number;
  /** Street level at the door, and the lowest ground under any corner. */
  y: number;
  foot: number;
  /** Footprint along and away from the street, metres. */
  w: number;
  d: number;
  h: number;
  /** Heading of the street face. */
  angle: number;
  kind: number;
  shops: boolean;
  /** Texture offset so neighbours differ. */
  seed: number;
}

export interface SignSpot {
  x: number;
  y: number;
  z: number;
  /** Heading the sign faces. */
  angle: number;
  w: number;
  h: number;
  id: number;
}

export interface Plant {
  x: number;
  y: number;
  z: number;
  h: number;
  turn: number;
}

export interface Layout {
  buildings: Building[];
  signs: SignSpot[];
  palms: Plant[];
  /** Hillside pines. */
  pines: Plant[];
  terrain: Terrain;
}

/** The harbour begins north of this line. */
export const QUAY_Z = -284;
export const WATER_Y = -4.2;

class RoadField {
  private readonly cell = 6;
  private readonly cols: number;
  private readonly rows: number;
  private readonly dist: Float32Array;
  constructor(
    track: Track,
    private readonly x0: number,
    private readonly z0: number,
    w: number,
    d: number,
  ) {
    this.cols = Math.ceil(w / this.cell);
    this.rows = Math.ceil(d / this.cell);
    this.dist = new Float32Array(this.cols * this.rows).fill(999);
    const reach = 10;
    for (let i = 0; i < track.count; i += 2) {
      const cx = Math.floor((track.x[i] - x0) / this.cell);
      const cz = Math.floor((track.z[i] - z0) / this.cell);
      for (let r = Math.max(0, cz - reach); r <= Math.min(this.rows - 1, cz + reach); r++) {
        for (let c = Math.max(0, cx - reach); c <= Math.min(this.cols - 1, cx + reach); c++) {
          const px = x0 + (c + 0.5) * this.cell;
          const pz = z0 + (r + 0.5) * this.cell;
          const d2 = Math.hypot(px - track.x[i], pz - track.z[i]);
          const k = r * this.cols + c;
          if (d2 < this.dist[k]) this.dist[k] = d2;
        }
      }
    }
  }
  at(x: number, z: number) {
    const c = Math.floor((x - this.x0) / this.cell);
    const r = Math.floor((z - this.z0) / this.cell);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return 999;
    return this.dist[r * this.cols + c];
  }
}

const corners = (b: Pick<Building, "x" | "z" | "w" | "d" | "angle">) => {
  const s = Math.sin(b.angle);
  const c = Math.cos(b.angle);
  // Local x runs along the street, local z faces it.
  const pt = (lx: number, lz: number) => ({ x: b.x + c * lx + s * lz, z: b.z - s * lx + c * lz });
  return [pt(-b.w / 2, -b.d / 2), pt(b.w / 2, -b.d / 2), pt(b.w / 2, b.d / 2), pt(-b.w / 2, b.d / 2)];
};

export function footprintPoints(b: Pick<Building, "x" | "z" | "w" | "d" | "angle">) {
  const c = corners(b);
  const out = [{ x: b.x, z: b.z }];
  for (let i = 0; i < 4; i++) {
    const p = c[i];
    const q = c[(i + 1) % 4];
    for (const t of [0, 0.25, 0.5, 0.75]) out.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
  }
  return out;
}

function overlaps(a: Building, b: Building) {
  const r = (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2;
  if (Math.hypot(a.x - b.x, a.z - b.z) > r) return false;
  const ca = corners(a);
  const cb = corners(b);
  for (const ang of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    const ax = Math.sin(ang);
    const az = Math.cos(ang);
    const range = (c: typeof ca) => {
      const v = c.map((p) => p.x * ax + p.z * az);
      return [Math.min(...v), Math.max(...v)];
    };
    const [a0, a1] = range(ca);
    const [b0, b1] = range(cb);
    if (a1 < b0 + 0.4 || b1 < a0 + 0.4) return false;
  }
  return true;
}

export function planCity(road: Track, seed = 21): Layout {
  // The city is the same whichever way the race runs.
  const track = road.forward;
  const terrain = new Terrain(track, QUAY_Z);
  const rnd = makeRng(seed);
  const field = new RoadField(track, -720, -480, 1440, 1100);
  const hw = track.halfWidth;
  const buildings: Building[] = [];
  const signs: SignSpot[] = [];
  const palms: Plant[] = [];
  const pines: Plant[] = [];
  /** Highest and lowest ground under a building. */
  const ground = (b: Pick<Building, "x" | "z" | "w" | "d" | "angle">) => {
    const h = corners(b).map((p) => terrain.at(p.x, p.z));
    return [Math.min(...h), Math.max(...h)];
  };

  const tunnelGap = (x: number, z: number) => {
    for (let s = track.tunnel.from - 6; s <= track.tunnel.to + 6; s += 8) {
      const p = track.pointAt(s);
      if (Math.hypot(p.x - x, p.z - z) < 48) return true;
    }
    return false;
  };
  const fits = (b: Building, clear: number) => {
    if (track.hill && ground(b)[1] - b.foot > 9) return false;
    for (const p of footprintPoints(b)) {
      if (field.at(p.x, p.z) < hw + clear || p.z < QUAY_Z + 4) return false;
    }
    if (tunnelGap(b.x, b.z)) return false;
    return !buildings.some((o) => overlaps(o, b));
  };

  // --- Street fronts, both sides of the road ---
  for (const side of [1, -1]) {
    let nextSign = side > 0 ? 0 : 7;
    let s = 4;
    while (s < track.length - 10) {
      const w = 14 + Math.floor(rnd() * 3) * 5;
      const d = 14 + rnd() * 10;
      const mid = { ...track.pointAt(s + w / 2), i: Math.floor((s + w / 2) / track.step) % track.count };
      const climb = Math.abs(track.slopeAt(s + w / 2)) * w;
      if (track.raised(mid.i, 3)) {
        s += 12;
        continue;
      }
      if (rnd() < 0.09) {
        s += 9;
        continue; // side street
      }
      const at = track.pointAt(s + w / 2, side * (hw + 6 + d / 2));
      const angle = mid.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      // Taller toward the middle of town.
      const mid2 = Math.exp(-(((at.x - 90) / 260) ** 2) - ((at.z - 60) / 190) ** 2);
      // Up the hill the houses get smaller, so the view opens out.
      const high = track.hill ? clamp(mid.y / 22, 0, 1) : 0;
      const floors = Math.max(1, Math.round((3 + rnd() * 4 + mid2 * (4 + rnd() * 12)) * (1 - high * 0.72)));
      const b: Building = {
        x: at.x,
        z: at.z,
        y: mid.y,
        foot: 0,
        w,
        d,
        h: 4.4 + floors * 3.4,
        angle,
        // No glass office blocks among the hillside houses.
        kind: high > 0.25 ? [0, 1, 3, 4][Math.floor(rnd() * 4)] : Math.floor(rnd() * 5),
        shops: rnd() < 0.8 && climb < 1 && high < 0.6,
        seed: Math.floor(rnd() * 64),
      };
      b.foot = track.hill ? ground(b)[0] : 0;
      if (!fits(b, 4.6)) {
        s += 6;
        continue;
      }
      buildings.push(b);
      // Blade signs stick out over the pavement, so drivers read them early.
      if (b.shops && rnd() < 0.72) {
        const id = (nextSign += 3) % SIGNS.length;
        const tall = SIGNS[id].tall;
        const sw = tall ? 1.9 : 4.4;
        const sh = tall ? 7.2 : 2.6;
        const along = (rnd() - 0.5) * (w - 4);
        const p = track.pointAt(s + w / 2 + along, side * (hw + 5.6 - sw / 2));
        if (Math.abs(track.project(p.x, p.z, Math.round((s + w / 2) / track.step)).lateral) > hw + 0.6) {
          signs.push({ x: p.x, y: mid.y + 5.2 + sh / 2 + rnd() * 2, z: p.z, angle: p.heading + Math.PI, w: sw, h: sh, id });
        }
      }
      s += w + (rnd() < 0.3 ? 2.5 : 0.3);
    }
  }

  // --- Blocks behind, on a loose grid ---
  for (let gz = QUAY_Z + 26; gz < 520; gz += 33) {
    for (let gx = -640; gx < 660; gx += 35) {
      if (rnd() < 0.2) continue;
      const mid = Math.exp(-(((gx - 60) / 250) ** 2) - ((gz - 80) / 200) ** 2);
      const tower = rnd() < 0.1 + mid * 0.35;
      const w = 18 + rnd() * 9;
      const d = 18 + rnd() * 9;
      const floors = tower ? 14 + rnd() * 10 + mid * 18 : 4 + rnd() * 7;
      const b: Building = {
        x: gx + (rnd() - 0.5) * 6,
        z: gz + (rnd() - 0.5) * 6,
        y: 0,
        foot: 0,
        w,
        d,
        h: 4.4 + Math.round(floors) * 3.4,
        angle: Math.floor(rnd() * 4) * (Math.PI / 2),
        kind: tower ? [2, 1, 2, 4][Math.floor(rnd() * 4)] : Math.floor(rnd() * 5),
        shops: false,
        seed: Math.floor(rnd() * 64),
      };
      if (track.hill) {
        const [lo, hi] = ground(b);
        // The upper slopes belong to the trees.
        if (hi > 9) continue;
        b.y = hi;
        b.foot = lo;
      }
      if (fits(b, 6)) buildings.push(b);
    }
  }

  // --- Palms on the pavement ---
  for (const side of [1, -1]) {
    for (let s = 20 + (side > 0 ? 9 : 0); s < track.length; s += 23) {
      if (track.inTunnel(s, 10) || track.heightAt(s) > (track.hill ? 9 : 0.4)) continue;
      const p = track.pointAt(s, side * (hw + 3.4));
      if (field.at(p.x, p.z) < hw - 1) continue;
      if (rnd() < 0.3) continue;
      // Do not grow through the flyover.
      let under = false;
      for (let i = 0; i < track.count; i += 4) {
        if (track.raised(i, 3) && Math.hypot(track.x[i] - p.x, track.z[i] - p.z) < hw + 5) under = true;
      }
      if (!under) palms.push({ x: p.x, y: track.hill ? p.y : 0, z: p.z, h: 6.5 + rnd() * 3.2, turn: rnd() * 6.28 });
    }
  }
  // --- Pines on the open hillside ---
  if (track.hill) {
    const grove = makeRng(seed + 5);
    for (let k = 0; k < 5200 && pines.length < 1300; k++) {
      const x = -600 + grove() * 1200;
      const z = QUAY_Z + 40 + grove() * 840;
      const y = terrain.at(x, z);
      if (y < 5 || field.at(x, z) < hw + 9 || tunnelGap(x, z)) continue;
      if (buildings.some((b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(b.w, b.d) / 2 + 2)) continue;
      pines.push({ x, y, z, h: 6 + grove() * 6, turn: grove() * 6.28 });
    }
  }
  return { buildings, signs, palms, pines, terrain };
}

