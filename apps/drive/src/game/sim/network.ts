import { clamp, lerp, wrapAngle } from "./math";

type Pt = [x: number, z: number];

/** A road as drawn, before junctions are worked out. Lower rank wins. */
export interface Raw {
  pts: Pt[];
  hw: number;
  rank: number;
}

/** A street between two junctions. */
export class Chain {
  readonly x: Float64Array;
  readonly z: Float64Array;
  readonly length: number;
  private readonly step: number;
  constructor(
    readonly id: number,
    readonly a: number,
    readonly b: number,
    readonly hw: number,
    readonly rank: number,
    pts: Pt[],
  ) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    this.length = cum[cum.length - 1];
    const n = Math.max(2, Math.round(this.length / 5) + 1);
    this.step = this.length / (n - 1);
    let x = new Float64Array(n);
    let z = new Float64Array(n);
    for (let i = 0, k = 0; i < n; i++) {
      const s = Math.min(this.length, i * this.step);
      while (k < pts.length - 2 && cum[k + 1] < s) k++;
      const t = (s - cum[k]) / (cum[k + 1] - cum[k] || 1);
      x[i] = lerp(pts[k][0], pts[k + 1][0], t);
      z[i] = lerp(pts[k][1], pts[k + 1][1], t);
    }
    // Take the corners off, but leave both ends where they are.
    for (let p = 0; p < 2; p++) {
      const f = (v: Float64Array) => v.map((_, i) => (i === 0 || i === n - 1 ? v[i] : (v[i - 1] + 2 * v[i] + v[i + 1]) / 4));
      x = f(x);
      z = f(z);
    }
    this.x = x;
    this.z = z;
  }
  at(s: number) {
    const n = this.x.length;
    const f = clamp(s / this.step, 0, n - 1);
    const i = Math.min(n - 2, Math.floor(f));
    const t = f - i;
    return {
      x: lerp(this.x[i], this.x[i + 1], t),
      z: lerp(this.z[i], this.z[i + 1], t),
      heading: Math.atan2(this.x[i + 1] - this.x[i], this.z[i + 1] - this.z[i]),
    };
  }
  /** Distance along that is closest to a spot. */
  project(x: number, z: number) {
    let best = Infinity;
    let s = 0;
    for (let i = 0; i < this.x.length - 1; i++) {
      const dx = this.x[i + 1] - this.x[i];
      const dz = this.z[i + 1] - this.z[i];
      const t = clamp(((x - this.x[i]) * dx + (z - this.z[i]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const d = Math.hypot(this.x[i] + dx * t - x, this.z[i] + dz * t - z);
      if (d < best) {
        best = d;
        s = (i + t) * this.step;
      }
    }
    return { s, dist: best };
  }
}

export interface Junction {
  x: number;
  z: number;
  chains: number[];
}

/** Streets and the junctions that join them. */
export class Network {
  private readonly grid = new Map<number, number[]>();
  constructor(
    readonly nodes: Junction[],
    readonly chains: Chain[],
  ) {
    for (const c of chains) {
      for (let i = 0; i < c.x.length; i++) {
        const k = cell(c.x[i], c.z[i]);
        const l = this.grid.get(k);
        if (!l) this.grid.set(k, [c.id]);
        else if (!l.includes(c.id)) l.push(c.id);
      }
    }
  }

  locate(x: number, z: number) {
    let best = { chain: this.chains[0], s: 0, dist: Infinity };
    for (let ring = 0; ring < 14; ring++) {
      for (let i = -ring; i <= ring; i++) {
        for (let k = -ring; k <= ring; k++) {
          if (Math.max(Math.abs(i), Math.abs(k)) !== ring) continue;
          for (const id of this.grid.get(cell(x + i * GRID, z + k * GRID)) ?? []) {
            const p = this.chains[id].project(x, z);
            if (p.dist < best.dist) best = { chain: this.chains[id], ...p };
          }
        }
      }
      if (best.dist < ring * GRID) break;
    }
    return best;
  }

  /** Shortest way between two spots, as points along the streets. */
  route(ax: number, az: number, bx: number, bz: number): Pt[] {
    const from = this.locate(ax, az);
    const to = this.locate(bx, bz);
    const end = to.chain.at(to.s);
    if (from.chain === to.chain) return [...slice(from.chain, from.s, to.s), [end.x, end.z]];
    const n = this.nodes.length;
    const cost = new Float64Array(n).fill(Infinity);
    const via = new Int32Array(n).fill(-1);
    const done = new Uint8Array(n);
    cost[from.chain.a] = from.s;
    cost[from.chain.b] = Math.min(cost[from.chain.b], from.chain.length - from.s);
    let goal = Infinity;
    let last = -1;
    for (;;) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done[i] && cost[i] < (u < 0 ? Infinity : cost[u])) u = i;
      if (u < 0 || cost[u] >= goal) break;
      done[u] = 1;
      if (u === to.chain.a && cost[u] + to.s < goal) {
        goal = cost[u] + to.s;
        last = u;
      }
      if (u === to.chain.b && cost[u] + to.chain.length - to.s < goal) {
        goal = cost[u] + to.chain.length - to.s;
        last = u;
      }
      for (const id of this.nodes[u].chains) {
        const c = this.chains[id];
        const v = c.a === u ? c.b : c.a;
        // Main roads are worth a small detour.
        const w = cost[u] + c.length * (c.rank < 2 ? 0.9 : 1);
        if (w < cost[v]) {
          cost[v] = w;
          via[v] = id;
        }
      }
    }
    if (last < 0) return [[end.x, end.z]];
    const path: [Chain, boolean][] = [];
    let u = last;
    while (via[u] >= 0) {
      const c = this.chains[via[u]];
      const forward = c.b === u;
      path.unshift([c, forward]);
      u = forward ? c.a : c.b;
    }
    const out = slice(from.chain, from.s, u === from.chain.a && (from.chain.a !== from.chain.b || from.s < from.chain.length / 2) ? 0 : from.chain.length);
    for (const [c, f] of path) out.push(...slice(c, f ? 0 : c.length, f ? c.length : 0));
    out.push(...slice(to.chain, last === to.chain.a ? 0 : to.chain.length, to.s), [end.x, end.z]);
    return out;
  }
}

const GRID = 48;
const cell = (x: number, z: number) => (Math.floor(x / GRID) + 200) * 400 + Math.floor(z / GRID) + 200;

/** Points along a chain, either way. */
export function slice(c: Chain, from: number, to: number): Pt[] {
  const out: Pt[] = [];
  const n = Math.max(1, Math.round(Math.abs(to - from) / 6));
  for (let i = 0; i < n; i++) {
    const p = c.at(lerp(from, to, i / n));
    out.push([p.x, p.z]);
  }
  return out;
}

interface Draft {
  a: number;
  b: number;
  pts: Pt[];
  hw: number;
  rank: number;
}

const SNAP = 13;

/** Cut roads where they cross, join what is close, and drop dead ends. */
export function buildNetwork(raw: Raw[], size: number): Network {
  const nodes: { x: number; z: number; rank: number }[] = [];
  const nodeAt = (x: number, z: number, rank: number) => {
    const near = nodes.findIndex((n) => Math.hypot(n.x - x, n.z - z) < SNAP);
    if (near >= 0) return near;
    nodes.push({ x, z, rank });
    return nodes.length - 1;
  };

  // --- Crossings, main roads first so that they keep their line ---
  const grid = new Map<number, [line: number, i: number][]>();
  raw.forEach((l, li) => {
    for (let i = 0; i < l.pts.length - 1; i++) {
      const [a, b] = [l.pts[i], l.pts[i + 1]];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 20) + 1;
      const seen = new Set<number>();
      for (let k = 0; k <= n; k++) {
        const [x, z] = [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)];
        for (const [ox, oz] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]]) seen.add(cell(x + ox, z + oz));
      }
      for (const key of seen) {
        const list = grid.get(key);
        if (list) list.push([li, i]);
        else grid.set(key, [[li, i]]);
      }
    }
  });
  const hits: { x: number; z: number; rank: number; at: [line: number, t: number][] }[] = [];
  const tried = new Set<string>();
  for (const list of grid.values()) {
    for (let p = 0; p < list.length; p++) {
      for (let q = p + 1; q < list.length; q++) {
        const [l1, i1] = list[p];
        const [l2, i2] = list[q];
        if (l1 === l2 && Math.abs(i1 - i2) < 3) continue;
        const key = `${l1}/${i1}/${l2}/${i2}`;
        if (tried.has(key)) continue;
        tried.add(key);
        const [a, b, c, d] = [raw[l1].pts[i1], raw[l1].pts[i1 + 1], raw[l2].pts[i2], raw[l2].pts[i2 + 1]];
        const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
        if (Math.abs(den) < 1e-6) continue;
        const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den;
        const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        hits.push({ x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), rank: Math.min(raw[l1].rank, raw[l2].rank) * 3 + Math.max(raw[l1].rank, raw[l2].rank), at: [[l1, i1 + t], [l2, i2 + u]] });
      }
    }
  }
  hits.sort((a, b) => a.rank - b.rank);
  const cuts: { t: number; node: number }[][] = raw.map(() => []);
  for (const h of hits) {
    const node = nodeAt(h.x, h.z, h.rank);
    for (const [l, t] of h.at) cuts[l].push({ t, node });
  }
  raw.forEach((l, i) => {
    const end = l.pts.length - 1;
    cuts[i].push({ t: 0, node: nodeAt(...l.pts[0], 9) }, { t: end, node: nodeAt(...l.pts[end], 9) });
    cuts[i].sort((a, b) => a.t - b.t);
  });

  let chains: Draft[] = [];
  raw.forEach((l, i) => {
    for (let k = 1; k < cuts[i].length; k++) {
      const [p, q] = [cuts[i][k - 1], cuts[i][k]];
      const pts: Pt[] = [[nodes[p.node].x, nodes[p.node].z]];
      for (let v = Math.floor(p.t) + 1; v < q.t; v++) pts.push(l.pts[v]);
      pts.push([nodes[q.node].x, nodes[q.node].z]);
      if (p.node === q.node && len(pts) < 60) continue;
      chains.push({ a: p.node, b: q.node, pts, hw: l.hw, rank: l.rank });
    }
  });

  chains = chains.filter((c) => c.pts.every(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < size - 8));
  // --- Tidy up until nothing changes ---
  for (let pass = 0; pass < 40; pass++) {
    const before = chains.length;
    // Two junctions a few metres apart are one junction.
    for (const c of [...chains]) {
      if (c.a === c.b || len(c.pts) > 24 || !chains.includes(c)) continue;
      const [keep, drop] = nodes[c.a].rank <= nodes[c.b].rank ? [c.a, c.b] : [c.b, c.a];
      chains = chains.filter((o) => o !== c);
      const at: Pt = [nodes[keep].x, nodes[keep].z];
      for (const o of chains) {
        if (o.a === drop) [o.a, o.pts[0]] = [keep, at];
        if (o.b === drop) [o.b, o.pts[o.pts.length - 1]] = [keep, at];
      }
    }
    chains = chains.filter((c) => c.a !== c.b || len(c.pts) > 60);
    // Streets that run side by side between the same two junctions.
    chains = chains.filter((c, i) => !chains.some((o, k) => {
      if (k === i || !((o.a === c.a && o.b === c.b) || (o.a === c.b && o.b === c.a))) return false;
      const [m, n] = [middle(c.pts), middle(o.pts)];
      return Math.hypot(m[0] - n[0], m[1] - n[1]) < 30 && (o.rank < c.rank || (o.rank === c.rank && k < i));
    }));
    // Dead ends.
    const degree = new Map<number, number>();
    for (const c of chains) for (const n of [c.a, c.b]) degree.set(n, (degree.get(n) ?? 0) + 1);
    chains = chains.filter((c) => c.rank === 0 || (degree.get(c.a)! > 1 && degree.get(c.b)! > 1));
    if (chains.length === before) break;
  }
  // --- Keep the largest piece ---
  const group = new Map<number, number>();
  const find = (n: number): number => {
    let r = n;
    while ((group.get(r) ?? r) !== r) r = group.get(r)!;
    group.set(n, r);
    return r;
  };
  for (const c of chains) group.set(find(c.a), find(c.b));
  const main = find(chains.find((c) => c.rank === 0)!.a);
  chains = chains.filter((c) => find(c.a) === main);
  // --- A junction of two is only a bend ---
  for (let again = true; again; ) {
    again = false;
    const at = new Map<number, Draft[]>();
    for (const c of chains) for (const n of [c.a, c.b]) at.set(n, [...(at.get(n) ?? []), c]);
    for (const [n, [p, q, more]] of at) {
      if (!q || more || p === q || p.hw !== q.hw || (p.a === q.a && p.b === q.b) || (p.a === q.b && p.b === q.a)) continue;
      const one = p.b === n ? p.pts : [...p.pts].reverse();
      const two = q.a === n ? q.pts : [...q.pts].reverse();
      const turn = Math.abs(wrapAngle(dir(two[0], two[1]) - dir(one[one.length - 2], one[one.length - 1])));
      if (turn > 1.1) continue;
      chains = chains.filter((c) => c !== p && c !== q);
      chains.push({ a: p.b === n ? p.a : p.b, b: q.a === n ? q.b : q.a, pts: [...one, ...two.slice(1)], hw: p.hw, rank: Math.min(p.rank, q.rank) });
      again = true;
      break;
    }
  }
  const index = new Map<number, number>();
  const kept: Junction[] = [];
  const id = (n: number) => {
    let i = index.get(n);
    if (i === undefined) {
      i = kept.length;
      index.set(n, i);
      kept.push({ x: nodes[n].x, z: nodes[n].z, chains: [] });
    }
    return i;
  };
  const out = chains.map((c, i) => new Chain(i, id(c.a), id(c.b), c.hw, c.rank, c.pts));
  for (const c of out) {
    kept[c.a].chains.push(c.id);
    if (c.b !== c.a) kept[c.b].chains.push(c.id);
  }
  return new Network(kept, out);
}

const dir = (a: Pt, b: Pt) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const len = (p: Pt[]) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
function middle(p: Pt[]): Pt {
  let left = len(p) / 2;
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (d >= left) return [lerp(p[i - 1][0], p[i][0], left / d), lerp(p[i - 1][1], p[i][1], left / d)];
    left -= d;
  }
  return p[p.length - 1];
}
