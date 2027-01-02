import { CITIES } from "../content/cities";
import { centreline } from "./line";
import { clamp, lerp, makeRng, type Rng } from "./math";
import { buildNetwork, type Chain, type Network, type Raw } from "./network";

/**
 * An open city: a street network, solid buildings, water and hills. Plain data
 * and arithmetic. The same `City` is driven on in the open world and raced
 * through on its circuit. On the map x runs right and z runs down.
 */
export type CityId = "london" | "singapore" | "tokyo" | "goa" | "bali" | "lisbon";
export type Pt = [x: number, z: number];

export interface Quarter {
  name: string;
  x: number;
  z: number;
  /** Heading of the side streets, degrees. */
  angle: number;
  /** Space between streets each way. */
  a: number;
  b: number;
  /** Half the width of a side street. */
  hw: number;
  /** Share of side streets left out. */
  skip?: number;
  /** Shrinks or grows the area it claims. */
  weight?: number;
  floors: [number, number];
  /** Facade recipes, 0 to 4. */
  kinds: number[];
  /** Wall colours. */
  tints: string[];
  roof: "flat" | "gable" | "hip" | "thatch";
  roofs?: string[];
  width: [number, number];
  depth: [number, number];
  /** Space between neighbours. 0 is a terrace. */
  gap: number;
  /** Metres from kerb to door. */
  setback?: number;
  shops: number;
  signs?: number;
  /** Chance of a tower, and its height in floors. */
  towers?: [number, number, number];
}

export interface Block {
  x: number;
  z: number;
  w: number;
  d: number;
  angle: number;
}

export interface Landmark {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Degrees. */
  turn: number;
  /** Clear ground around it. */
  r: number;
  /** Solid parts: x, z, width, depth, in its own space. */
  solid: [number, number, number, number][];
  /** How close counts as a visit. */
  near?: number;
}

export type Ride = "saloon" | "van" | "bus" | "cab" | "boxcab" | "rickshaw" | "scooter" | "tram";

export interface CityDef {
  id: CityId;
  name: string;
  country: string;
  blurb: string;
  /** Half the width of the map. */
  size: number;
  drive: "left" | "right";
  seed: number;
  /** Metres into the water, negative on land. */
  water: (x: number, z: number) => number;
  /** Slopes into the sea instead of ending at a quay. */
  beach: boolean;
  /** Height of dry land. Leave out for a flat city. */
  hills?: (x: number, z: number) => number;
  /** 0 paved, 1 grass. */
  green: (x: number, z: number) => number;
  circuit: { blurb: string; points: [x: number, z: number, r: number][]; start: Pt };
  roads: { pts: Pt[]; hw: number }[];
  quarters: Quarter[];
  parks: [x: number, z: number, r: number][];
  landmarks: Landmark[];
  /** Railway on a viaduct. */
  rail?: Pt[];
  trees: { street: "palm" | "tree" | "blossom" | null; gap: number; wild: "palm" | "tree" | "pine" | "blossom"; count: number };
  rides: [Ride, number][];
  signs: { text: string; sub?: string; color: string; tall?: boolean }[];
}

export interface House extends Block {
  y: number;
  /** Lowest ground under any corner. */
  foot: number;
  h: number;
  kind: number;
  tint: string;
  roof: Quarter["roof"];
  roofTint: string;
  shops: boolean;
  seed: number;
}
export interface Tree {
  x: number;
  y: number;
  z: number;
  h: number;
  turn: number;
  kind: "palm" | "tree" | "pine" | "blossom";
}
export interface Sign {
  x: number;
  y: number;
  z: number;
  angle: number;
  w: number;
  h: number;
  id: number;
}

/** Water level everywhere. */
export const SEA = -4.2;
const F = 2;
const CELL = 8;
const BUCKET = 32;
const REACH = 26;
export const VIADUCT = 9;

export interface Push {
  /** Metres overlapping, 0 or less when clear. */
  over: number;
  nx: number;
  nz: number;
}

const DEG = Math.PI / 180;

export class City {
  readonly net: Network;
  readonly houses: House[] = [];
  readonly trees: Tree[] = [];
  readonly signs: Sign[] = [];
  /** Landmark walls and viaduct legs, solid like buildings. */
  readonly solids: Block[] = [];
  readonly flat: boolean;
  /** Side of the square the fields cover, and their cells per side. */
  readonly reach: number;
  readonly cells: number;
  /** Metres outside the kerb, negative on the road. */
  readonly road: Float32Array;
  /** 1 where the nearest road is a main one. */
  readonly main: Uint8Array;
  /** Metres into somewhere cars cannot go: water or the edge of the map. */
  readonly shut: Float32Array;
  readonly heightCell = CELL;
  readonly heightSpan: number;
  readonly heightCells: number;
  private readonly heights: Float32Array;
  private readonly buckets = new Map<number, Block[]>();
  /** Centre line of the circuit. */
  readonly loop: { xs: Float64Array; zs: Float64Array };

  constructor(readonly def: CityDef) {
    const rng = makeRng(def.seed);
    this.loop = centreline(def.circuit.points.map(([x, z, r]) => ({ x, z, r, y: 0 })));
    this.net = buildNetwork(this.lines(rng), def.size);
    this.reach = def.size + 60;
    this.cells = Math.round((this.reach * 2) / F) + 1;
    this.road = new Float32Array(this.cells ** 2).fill(REACH);
    this.shut = new Float32Array(this.cells ** 2);
    this.main = new Uint8Array(this.cells ** 2);
    this.paint();
    this.flat = !def.hills && !def.beach;
    this.heightSpan = def.size + 560;
    this.heightCells = Math.round((this.heightSpan * 2) / CELL) + 1;
    this.heights = this.flat ? new Float32Array(0) : this.raise();
    for (const l of def.landmarks) {
      const t = l.turn * DEG;
      for (const [x, z, w, d] of l.solid) {
        this.solids.push({ x: l.x + Math.cos(t) * x + Math.sin(t) * z, z: l.z - Math.sin(t) * x + Math.cos(t) * z, w, d, angle: t });
      }
    }
    for (const p of this.viaduct()) this.solids.push({ x: p.x, z: p.z, w: 2, d: 2, angle: p.heading });
    for (const b of this.solids) this.file(b);
    this.build(rng);
  }

  /** Every street that was drawn by hand, then side streets to fill each quarter. */
  private lines(rng: Rng): Raw[] {
    const { def } = this;
    const out: Raw[] = [];
    const loop: Pt[] = [];
    for (let i = 0; i < this.loop.xs.length; i += 5) loop.push([this.loop.xs[i], this.loop.zs[i]]);
    loop.push(loop[0]);
    out.push({ pts: loop, hw: 10, rank: 0 });
    for (const r of def.roads) out.push({ pts: soften(r.pts), hw: r.hw, rank: 1 });

    // Where the main roads are and which way they run, to keep side streets off them.
    const main: { x: number; z: number; h: number; hw: number }[] = [];
    for (const l of out) {
      for (let i = 1; i < l.pts.length; i++) {
        const [ax, az] = l.pts[i - 1];
        const [bx, bz] = l.pts[i];
        const len = Math.hypot(bx - ax, bz - az);
        const h = Math.atan2(bx - ax, bz - az);
        for (let t = 0; t < len; t += 12) main.push({ x: ax + ((bx - ax) * t) / len, z: az + ((bz - az) * t) / len, h, hw: l.hw });
      }
    }
    const shore = def.beach ? -58 : -24;
    const free = (x: number, z: number, h: number, q: Quarter) => {
      if (Math.max(Math.abs(x), Math.abs(z)) > def.size - 28 || def.water(x, z) > shore) return false;
      if (this.quarterAt(x, z) !== q) return false;
      if (def.parks.some(([px, pz, r]) => Math.hypot(px - x, pz - z) < r)) return false;
      if (def.landmarks.some((l) => Math.hypot(l.x - x, l.z - z) < l.r + q.hw)) return false;
      return !main.some((m) => {
        const d = Math.hypot(m.x - x, m.z - z);
        return d < m.hw + q.hw + 26 && Math.abs(Math.sin(m.h - h)) < 0.62;
      });
    };
    for (const q of def.quarters) {
      for (const [turn, space, piece] of [[0, q.a, q.b], [90, q.b, q.a]] as const) {
        const h = (q.angle + turn) * DEG;
        const [ux, uz] = [Math.sin(h), Math.cos(h)];
        for (let k = -14; k <= 14; k++) {
          const off = (k + (rng() - 0.5) * 0.24) * space;
          let run: Pt[] = [];
          let gone = 0;
          let keep = true;
          const close = () => {
            if (run.length > 4) out.push({ pts: run, hw: q.hw, rank: 2 });
            run = [];
          };
          for (let t = -1100; t <= 1100; t += 11) {
            const x = q.x + ux * t + uz * off;
            const z = q.z + uz * t - ux * off;
            if ((gone += 11) > piece) {
              gone = 0;
              keep = rng() >= (q.skip ?? 0.12);
            }
            if (keep && free(x, z, h, q)) run.push([x, z]);
            else close();
          }
          close();
        }
      }
    }
    // Carry loose ends on to the nearest street.
    const spots = out.flatMap((l, i) => l.pts.map(([x, z]) => ({ x, z, i })));
    out.forEach((l, i) => {
      if (l.rank !== 2) return;
      for (const end of [0, 1]) {
        const [x, z] = end ? l.pts[l.pts.length - 1] : l.pts[0];
        let best = 82;
        let to: Pt | null = null;
        for (const p of spots) {
          if (p.i === i) continue;
          const d = Math.hypot(p.x - x, p.z - z);
          if (d < best && def.water((p.x + x) / 2, (p.z + z) / 2) < shore + 8) {
            best = d;
            to = [p.x, p.z];
          }
        }
        if (!to || best < 1) continue;
        // A touch past it, so the two lines really cross.
        const over: Pt = [to[0] + ((to[0] - x) / best) * 3, to[1] + ((to[1] - z) / best) * 3];
        if (end) l.pts.push(over);
        else l.pts.unshift(over);
      }
    });
    return out;
  }

  quarterAt(x: number, z: number): Quarter {
    let best = this.def.quarters[0];
    let bestD = Infinity;
    for (const q of this.def.quarters) {
      const d = Math.hypot(q.x - x, q.z - z) / (q.weight ?? 1);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
    return best;
  }

  /** Fill the distance fields that driving and drawing both read. */
  private paint() {
    const { cells, reach, road, main, shut, def } = this;
    const splat = (ax: number, az: number, bx: number, bz: number, hw: number) => {
      const pad = hw + REACH;
      const c0 = Math.max(0, Math.floor((Math.min(ax, bx) - pad + reach) / F));
      const c1 = Math.min(cells - 1, Math.ceil((Math.max(ax, bx) + pad + reach) / F));
      const r0 = Math.max(0, Math.floor((Math.min(az, bz) - pad + reach) / F));
      const r1 = Math.min(cells - 1, Math.ceil((Math.max(az, bz) + pad + reach) / F));
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const x = c * F - reach - ax;
          const z = r * F - reach - az;
          const t = clamp((x * dx + z * dz) / l2, 0, 1);
          const d = Math.sqrt((x - dx * t) ** 2 + (z - dz * t) ** 2) - hw;
          const i = r * cells + c;
          if (d < road[i]) {
            road[i] = d;
            main[i] = hw > 6 ? 1 : 0;
          }
        }
      }
    };
    for (const c of this.net.chains) for (let i = 1; i < c.x.length; i++) splat(c.x[i - 1], c.z[i - 1], c.x[i], c.z[i], c.hw);
    const { xs, zs } = this.loop;
    for (let i = 0; i < xs.length; i += 4) splat(xs[i], zs[i], xs[(i + 4) % xs.length], zs[(i + 4) % xs.length], 10);
    const wet = def.beach ? 5 : 0;
    // Water is smooth, so every other cell is enough and the rest are blended.
    const half = (cells + 1) >> 1;
    const w = new Float32Array(half * half);
    for (let r = 0; r < half; r++) for (let c = 0; c < half; c++) w[r * half + c] = def.water(c * F * 2 - reach, r * F * 2 - reach);
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        const [a, b] = [c >> 1, r >> 1];
        const [a1, b1] = [Math.min(half - 1, a + (c & 1)), Math.min(half - 1, b + (r & 1))];
        const water = (w[b * half + a] + w[b * half + a1] + w[b1 * half + a] + w[b1 * half + a1]) / 4;
        const i = r * cells + c;
        const edge = Math.max(Math.abs(c * F - reach), Math.abs(r * F - reach)) - def.size;
        // A road over water is a bridge.
        shut[i] = Math.max(Math.min(water - wet, road[i] - 1.4), edge);
      }
    }
  }

  private raise() {
    const { def, heightCells: n, heightSpan: span } = this;
    const out = new Float32Array(n * n);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const x = c * CELL - span;
        const z = r * CELL - span;
        const land = def.hills ? def.hills(x, z) : 0;
        let h = land;
        if (def.beach) {
          h = Math.min(land, SEA - def.water(x, z) * 0.13);
          // Roads cross water on a causeway.
          const near = this.sample(this.road, x, z);
          if (near < 22) h = Math.max(h, lerp(land, h, clamp((near - 6) / 14, 0, 1)));
          h = Math.max(h, SEA - 3);
        }
        out[r * n + c] = h;
      }
    }
    return out;
  }

  private sample(f: Float32Array, x: number, z: number) {
    const n = this.cells;
    const u = clamp((x + this.reach) / F, 0, n - 1.001);
    const v = clamp((z + this.reach) / F, 0, n - 1.001);
    const c = Math.floor(u);
    const r = Math.floor(v);
    const i = r * n + c;
    return lerp(lerp(f[i], f[i + 1], u - c), lerp(f[i + n], f[i + n + 1], u - c), v - r);
  }

  /** Metres outside the nearest kerb, negative on the road. */
  kerbAt(x: number, z: number) {
    return this.sample(this.road, x, z);
  }
  /** Metres into water or past the edge, negative where cars can go. */
  shutAt(x: number, z: number) {
    return this.sample(this.shut, x, z);
  }

  /** Ground height, on exactly the triangles that are drawn. */
  heightAt(x: number, z: number) {
    if (this.flat) return 0;
    const n = this.heightCells;
    const u = clamp((x + this.heightSpan) / CELL, 0, n - 1.001);
    const v = clamp((z + this.heightSpan) / CELL, 0, n - 1.001);
    const c = Math.floor(u);
    const r = Math.floor(v);
    const i = r * n + c;
    const h = this.heights;
    const fu = u - c;
    const fv = v - r;
    const [a, b, d, e] = [h[i], h[i + 1], h[i + n], h[i + n + 1]];
    return fu + fv < 1 ? a + (b - a) * fu + (d - a) * fv : e + (d - e) * (1 - fu) + (b - e) * (1 - fv);
  }
  /** Climb per metre along a heading. */
  slopeAt(x: number, z: number, heading: number) {
    if (this.flat) return 0;
    const sx = Math.sin(heading) * 2.5;
    const sz = Math.cos(heading) * 2.5;
    return (this.heightAt(x + sx, z + sz) - this.heightAt(x - sx, z - sz)) / 5;
  }
  /** Grass, sand and broken verges are looser than tarmac. */
  roughAt(x: number, z: number) {
    const k = this.kerbAt(x, z);
    return k < 0 ? 0 : k < 3.5 ? 0.12 : 0.2 + 0.5 * clamp(this.def.green(x, z), 0, 1);
  }

  private file(b: Block) {
    const r = Math.hypot(b.w, b.d) / 2 + 2;
    for (let i = Math.floor((b.x - r) / BUCKET); i <= Math.floor((b.x + r) / BUCKET); i++) {
      for (let k = Math.floor((b.z - r) / BUCKET); k <= Math.floor((b.z + r) / BUCKET); k++) {
        const key = (i + 200) * 400 + k + 200;
        const list = this.buckets.get(key);
        if (list) list.push(b);
        else this.buckets.set(key, [b]);
      }
    }
  }
  /** Solid things near a spot. */
  near(x: number, z: number): readonly Block[] {
    return this.buckets.get((Math.floor(x / BUCKET) + 200) * 400 + Math.floor(z / BUCKET) + 200) ?? NONE;
  }

  /** How far a circle is into something solid, and the way out of it. */
  push(x: number, z: number, radius: number, out: Push): Push {
    out.over = 0;
    const d = this.shutAt(x, z) + radius;
    if (d > 0) {
      const gx = this.shutAt(x + 1.5, z) - this.shutAt(x - 1.5, z);
      const gz = this.shutAt(x, z + 1.5) - this.shutAt(x, z - 1.5);
      const l = Math.hypot(gx, gz);
      if (l > 1e-4) {
        out.over = Math.min(d, 6);
        out.nx = gx / l;
        out.nz = gz / l;
      }
    }
    for (const b of this.near(x, z)) {
      const s = Math.sin(b.angle);
      const c = Math.cos(b.angle);
      const dx = x - b.x;
      const dz = z - b.z;
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const qx = Math.abs(lx) - b.w / 2;
      const qz = Math.abs(lz) - b.d / 2;
      if (qx >= radius || qz >= radius) continue;
      let ox: number;
      let oz: number;
      let over: number;
      if (qx > 0 && qz > 0) {
        const l = Math.hypot(qx, qz);
        if (l >= radius) continue;
        over = radius - l;
        ox = (qx / l) * Math.sign(lx);
        oz = (qz / l) * Math.sign(lz);
      } else if (qx > qz) {
        over = radius - qx;
        ox = Math.sign(lx) || 1;
        oz = 0;
      } else {
        over = radius - qz;
        ox = 0;
        oz = Math.sign(lz) || 1;
      }
      if (over <= out.over) continue;
      out.over = over;
      // The normal points into the wall.
      out.nx = -(ox * c + oz * s);
      out.nz = -(-ox * s + oz * c);
    }
    return out;
  }

  /** Is this spot inside a building, give or take `radius`? Water does not count. */
  walled(x: number, z: number, radius: number) {
    for (const b of this.near(x, z)) {
      const s = Math.sin(b.angle);
      const c = Math.cos(b.angle);
      const dx = x - b.x;
      const dz = z - b.z;
      if (Math.abs(dx * c - dz * s) < b.w / 2 + radius && Math.abs(dx * s + dz * c) < b.d / 2 + radius) return true;
    }
    return false;
  }

  /** True if nothing solid stands between two spots. */
  clear(ax: number, az: number, bx: number, bz: number) {
    const len = Math.hypot(bx - ax, bz - az);
    const p: Push = { over: 0, nx: 0, nz: 0 };
    for (let t = 6; t < len; t += 6) if (this.push(ax + ((bx - ax) * t) / len, az + ((bz - az) * t) / len, 1.2, p).over > 0) return false;
    return true;
  }

  /** Legs of the viaduct, set where they miss the road. */
  viaduct() {
    const out: { x: number; z: number; heading: number }[] = [];
    if (!this.def.rail) return out;
    for (const p of walk(soften(this.def.rail), 24)) if (this.kerbAt(p.x, p.z) > 1.8 && Math.max(Math.abs(p.x), Math.abs(p.z)) < this.def.size + 200) out.push(p);
    return out;
  }

  private build(rng: Rng) {
    const { def, houses } = this;
    const shore = def.beach ? -44 : -9;
    const rail = def.rail ? walk(soften(def.rail), 10) : [];
    const corner = (b: Block) => {
      const s = Math.sin(b.angle);
      const c = Math.cos(b.angle);
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => ({ x: b.x + (c * b.w * i + s * b.d * k) / 2, z: b.z + (-s * b.w * i + c * b.d * k) / 2 }));
    };
    const ring = (b: Block) => {
      const q = corner(b);
      return q.flatMap((p, i) => [0, 1 / 3, 2 / 3].map((t) => ({ x: lerp(p.x, q[(i + 1) % 4].x, t), z: lerp(p.z, q[(i + 1) % 4].z, t) })));
    };
    const fits = (b: Block, kerb: number) => {
      if (this.kerbAt(b.x, b.z) < kerb) return false;
      const span = Math.hypot(b.w, b.d) / 2;
      if (def.parks.some(([x, z, r]) => Math.hypot(x - b.x, z - b.z) < r + span * 0.6)) return false;
      if (def.landmarks.some((l) => Math.hypot(l.x - b.x, l.z - b.z) < l.r + span * 0.8)) return false;
      if (rail.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < span + 6)) return false;
      const pts = ring(b);
      for (const p of pts) if (this.kerbAt(p.x, p.z) < kerb || def.water(p.x, p.z) > shore) return false;
      for (const p of [{ x: b.x, z: b.z }, ...corner(b)]) for (const o of this.near(p.x, p.z)) if (touching(o, b)) return false;
      for (const o of this.near(b.x, b.z)) if (touching(o, b)) return false;
      return true;
    };
    const pick = <T,>(l: readonly T[]) => l[Math.floor(rng() * l.length)];
    const put = (b: Block, q: Quarter, front: { x: number; z: number }, shops: boolean, grow: number) => {
      const tower = q.towers && rng() < q.towers[0] * grow && b.w > 14;
      const floors = Math.round(tower ? lerp(q.towers![1], q.towers![2], rng()) : lerp(q.floors[0], q.floors[1], rng() ** 1.3));
      const hs = corner(b).map((p) => this.heightAt(p.x, p.z));
      const foot = Math.min(...hs);
      if (Math.max(...hs) - foot > 9) return null;
      const h: House = {
        ...b,
        y: this.heightAt(front.x, front.z),
        foot,
        h: (shops ? 4.4 : 0.8) + Math.max(1, floors) * 3.4,
        kind: tower ? 2 : pick(q.kinds),
        tint: tower ? pick(["#dfe8ee", "#c9d6de", "#e9e4d8"]) : pick(q.tints),
        roof: tower || floors > 7 ? "flat" : q.roof,
        roofTint: pick(q.roofs ?? ["#8a857d"]),
        shops,
        seed: Math.floor(rng() * 64),
      };
      h.y = Math.max(h.y, foot);
      houses.push(h);
      this.file(h);
      return h;
    };

    // --- Fronts along every street ---
    let next = 0;
    for (const c of this.net.chains) {
      for (const side of [1, -1]) {
        for (let s = c.hw + 3; s < c.length - 8; ) {
          const q = this.quarterAt(c.at(s).x, c.at(s).z);
          const w = lerp(q.width[0], q.width[1], rng());
          const d = lerp(q.depth[0], q.depth[1], rng());
          const p = c.at(s + w / 2);
          const back = c.hw + (q.setback ?? 3.6) + d / 2;
          const angle = p.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
          const b: Block = { x: p.x - Math.cos(p.heading) * side * back, z: p.z + Math.sin(p.heading) * side * back, w, d, angle };
          if (s + w > c.length || !fits(b, (q.setback ?? 3.6) - 0.8)) {
            s += 5;
            continue;
          }
          const door = { x: p.x - Math.cos(p.heading) * side * (back - d / 2 - 1), z: p.z + Math.sin(p.heading) * side * (back - d / 2 - 1) };
          const level = Math.abs(this.slopeAt(p.x, p.z, p.heading)) * w < 1.6;
          const shops = level && rng() < q.shops * (c.hw > 6 ? 1 : 0.7);
          const h = put(b, q, door, shops, 1);
          if (h && shops && rng() < (q.signs ?? 0.5)) {
            const id = (next = (next + 5) % def.signs.length);
            const tall = !!def.signs[id].tall;
            const [sw, sh] = tall ? [1.8, 6.8] : [4, 2.4];
            const out2 = back - d / 2 - 0.3 - sw / 2;
            const along = c.at(s + w / 2 + (rng() - 0.5) * (w - 3));
            this.signs.push({
              x: along.x - Math.cos(along.heading) * side * out2,
              y: h.y + 4.9 + sh / 2 + rng() * 1.6,
              z: along.z + Math.sin(along.heading) * side * out2,
              angle: along.heading, w: sw, h: sh, id,
            });
          }
          s += w + q.gap * (0.6 + rng() * 0.8) + 0.3;
        }
      }
    }
    // --- The middle of blocks, and a belt past the edge so the city never just stops ---
    const span = def.size + 190;
    for (let z = -span; z < span; z += 30) {
      for (let x = -span; x < span; x += 30) {
        const q = this.quarterAt(x, z);
        const inside = Math.max(Math.abs(x), Math.abs(z)) < def.size;
        if (rng() < (inside ? 0.3 : 0.15) + q.gap * 0.03) continue;
        const w = lerp(q.width[0], q.width[1], rng()) * 1.1;
        const d = lerp(q.depth[0], q.depth[1], rng());
        const b: Block = { x: x + (rng() - 0.5) * 10, z: z + (rng() - 0.5) * 10, w, d, angle: q.angle * DEG + (rng() < 0.5 ? 0 : Math.PI / 2) };
        if (fits(b, 6)) put(b, q, b, false, 1.5);
      }
    }
    this.plant(rng);
  }

  private plant(rng: Rng) {
    const { def, trees } = this;
    const { street, gap, wild, count } = def.trees;
    const add = (x: number, z: number, kind: Tree["kind"], h: number) => trees.push({ x, y: this.heightAt(x, z), z, h, turn: rng() * 6.28, kind });
    const size = (k: Tree["kind"]) => (k === "palm" ? 6.5 + rng() * 4 : k === "pine" ? 7 + rng() * 6 : 6 + rng() * 4);
    const p: Push = { over: 0, nx: 0, nz: 0 };
    if (street) {
      for (const c of this.net.chains) {
        if (c.hw < 5.5) continue;
        for (const side of [1, -1]) {
          for (let s = c.hw + 9; s < c.length - 12; s += gap) {
            if (rng() < 0.25) continue;
            const q = c.at(s);
            const x = q.x - Math.cos(q.heading) * side * (c.hw + 1.7);
            const z = q.z + Math.sin(q.heading) * side * (c.hw + 1.7);
            if (this.kerbAt(x, z) > 1 && this.push(x, z, 0.6, p).over <= 0) add(x, z, street, size(street));
          }
        }
      }
    }
    for (let k = 0, made = 0; k < count * 6 && made < count; k++) {
      const x = (rng() * 2 - 1) * (def.size + 170);
      const z = (rng() * 2 - 1) * (def.size + 170);
      if (rng() > def.green(x, z) || def.water(x, z) > (def.beach ? -34 : -4) || this.kerbAt(x, z) < 3.5 || this.push(x, z, 1.5, p).over > (Math.max(Math.abs(x), Math.abs(z)) > def.size - 4 ? 999 : 0)) continue;
      if (def.landmarks.some((l) => Math.hypot(l.x - x, l.z - z) < l.r * 0.75)) continue;
      add(x, z, wild, size(wild));
      made++;
    }
  }

  /** Nearest street, and how far along it. */
  locate(x: number, z: number): Spot {
    return this.net.locate(x, z);
  }
}
export interface Spot {
  chain: Chain;
  s: number;
  dist: number;
}
const NONE: readonly Block[] = [];

function touching(a: Block, b: Block) {
  const r = (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2;
  if (Math.hypot(a.x - b.x, a.z - b.z) > r) return false;
  for (const ang of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    const ax = Math.sin(ang);
    const az = Math.cos(ang);
    const half = (o: Block) => (Math.abs(ax * Math.cos(o.angle) - az * Math.sin(o.angle)) * o.w + Math.abs(ax * Math.sin(o.angle) + az * Math.cos(o.angle)) * o.d) / 2;
    if (Math.abs((a.x - b.x) * ax + (a.z - b.z) * az) > half(a) + half(b) + 0.15) return false;
  }
  return true;
}

/** Round off a hand-drawn road with a spline. */
export function soften(pts: Pt[]): Pt[] {
  if (pts.length < 3) return pts;
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    const n = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 14));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const f = (a: number, b: number, c: number, d: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Even steps along a line, with the heading at each. */
export function walk(pts: Pt[], step: number) {
  const out: { x: number; z: number; heading: number }[] = [];
  let left = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az);
    const heading = Math.atan2(bx - ax, bz - az);
    for (; left < len; left += step) out.push({ x: ax + ((bx - ax) * left) / len, z: az + ((bz - az) * left) / len, heading });
    left -= len;
  }
  return out;
}

const shared = new Map<CityId, City>();
/** Cities never change, so one copy of each is shared by everything. */
export function getCity(id: CityId): City {
  let c = shared.get(id);
  if (!c) {
    c = new City(CITIES.find((d) => d.id === id) ?? CITIES[0]);
    shared.set(id, c);
  }
  return c;
}
