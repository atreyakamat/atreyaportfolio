import * as THREE from "three";
import type { SpoilerId, StripeId, WheelId } from "../content/cars";
import { Tris, box, curve, merge, pair, type V2, type V3 } from "./geo";
import { axles, SHAPES, type Shape, type ShapeId } from "./shapes";

export { shapeOf, axles, track, type ShapeId } from "./shapes";

export interface CarParts {
  paint: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  trim: THREE.BufferGeometry;
  metal: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
  stripe: THREE.BufferGeometry | null;
  /** Second stripe colour, used by the kerb pattern. */
  stripeB: THREE.BufferGeometry | null;
  exhausts: V3[];
  /** Rear wing that moves, built around its hinge. */
  wing: Hinged | null;
  /** Lamps that rise out of the nose. */
  popup: { paint: THREE.BufferGeometry; head: THREE.BufferGeometry; drop: number } | null;
  /** Doors that swing up, both sides in one piece. */
  doors: (Hinged & { glass: THREE.BufferGeometry }) | null;
}

interface Hinged {
  paint: THREE.BufferGeometry;
  at: V3;
}

/** Functions that describe the painted surface, so trim can sit on it. */
function surface(sh: Shape) {
  const deck = curve(sh.deck);
  const plan = curve(sh.plan);
  const half = sh.L / 2;
  const blur = (f: (z: number) => number) => (z: number) =>
    (f(z - 0.16) + 2 * f(z - 0.08) + 3 * f(z) + 2 * f(z + 0.08) + f(z + 0.16)) / 9;
  const top = blur(deck);
  const wide = (z: number) => {
    const edge = Math.min(1, (half - Math.abs(z)) / 0.2);
    const round = 1 - 0.09 * (1 - edge) ** 2;
    return blur(plan)(z) * round;
  };
  const flareAt = (z: number) =>
    sh.flare *
    (Math.exp(-(((z - sh.front) / 0.42) ** 2)) + 1.25 * Math.exp(-(((z - sh.rear) / 0.46) ** 2)));
  const all = axles(sh);
  const archR = sh.wheelR + 0.065;
  const lower = (z: number) => {
    const end = Math.max(0, Math.abs(z) - (half - 0.55)) / 0.55;
    let y = sh.sill + end * end * (z < 0 ? 0.17 : 0.06);
    for (const w of all) {
      const d = Math.abs(z - w);
      if (d < archR) y = Math.max(y, sh.wheelR + Math.sqrt(archR * archR - d * d));
    }
    return y;
  };
  return { top, wide, flareAt, lower, archR, half };
}

type Surface = ReturnType<typeof surface>;

/** One half cross-section, centre top round to the underside. */
function section(sh: Shape, sf: Surface, z: number): V3[] {
  const y = sf.top(z);
  const w = sf.wide(z);
  const f = sf.flareAt(z);
  const lo = sf.lower(z);
  const mid = sh.sill + (y - sh.sill) * 0.62;
  const waist = sh.sill + (y - sh.sill) * 0.36;
  const crown = 0.035;
  const at = (v: number) => Math.max(v, lo);
  return [
    [0, y + crown, z],
    [w * 0.45, y + crown * 0.8, z],
    [w * 0.8, y + 0.005, z],
    [w * 0.94, y - 0.045, z],
    [w + f * 0.55, at(mid), z],
    [w * 0.985 + f, at(waist), z],
    [w * 0.97 + f * 0.9, lo + 0.0, z],
    [w * 0.86, lo, z],
  ];
}

/** Door edges, front and back. */
function doorway(sh: Shape, sf: Surface): V2 {
  return [
    Math.min(sh.cabin[0] - 0.1, sh.front - sf.archR - 0.06),
    Math.max(sh.fourDoor ? sh.cabin[2] + 0.1 : (sh.cabin[1] + sh.cabin[2]) / 2 - 0.2, sh.rear + sf.archR + 0.06),
  ];
}
/** Part of the deck that is open to the sky: a cockpit or a load bed. */
const hole = (sh: Shape): V2 | null => (sh.open ? [sh.cabin[1] + 0.16, sh.cabin[2]] : (sh.bed ?? null));

function bodyShell(sh: Shape, sf: Surface) {
  const t = new Tris();
  const door = new Tris();
  const [doorF, doorR] = doorway(sh, sf);
  const open = hole(sh);
  const zs = new Set<number>();
  const n = 34;
  for (let i = 0; i <= n; i++) zs.add(+(-sf.half + (i / n) * sh.L).toFixed(3));
  for (const e of [0.03, 0.08]) {
    zs.add(+(sf.half - e).toFixed(3));
    zs.add(+(-sf.half + e).toFixed(3));
  }
  if (sh.doors) for (const z of [doorF, doorR]) zs.add(+z.toFixed(3));
  if (open) for (const z of open) zs.add(+z.toFixed(3));
  for (const w of axles(sh)) {
    for (let k = 0; k <= 12; k++) zs.add(+(w + Math.cos((k / 12) * Math.PI) * sf.archR).toFixed(3));
    zs.add(+(w - sf.archR - 0.004).toFixed(3));
    zs.add(+(w + sf.archR + 0.004).toFixed(3));
  }
  const stations = [...zs].sort((a, b) => a - b).map((z) => section(sh, sf, z));
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    const z = (a[0][2] + b[0][2]) / 2;
    for (let k = 0; k < a.length - 1; k++) {
      if (open && k < 2 && z < open[0] && z > open[1]) continue;
      // Left side (+x): outward faces.
      const to = sh.doors && k > 2 && z < doorF && z > doorR ? door : t;
      to.quadMirror(a[k], b[k], b[k + 1], a[k + 1]);
    }
  }
  // Nose and tail caps.
  for (const [st, dir] of [
    [stations[stations.length - 1], 1],
    [stations[0], -1],
  ] as const) {
    for (let k = 0; k < st.length - 1; k++) {
      const p = st[k];
      const q = st[k + 1];
      const pm: V3 = [-p[0], p[1], p[2]];
      const qm: V3 = [-q[0], q[1], q[2]];
      if (dir > 0) t.quad(pm, qm, q, p);
      else t.quad(p, q, qm, pm);
    }
  }
  return { shell: t.build(0.55), door: door.empty ? null : door.build(0.55) };
}

interface CabinOut {
  glass: THREE.BufferGeometry;
  roof: THREE.BufferGeometry;
  door: THREE.BufferGeometry | null;
  topAt: (z: number) => number | null;
}

function cabin(sh: Shape, sf: Surface): CabinOut {
  const [zA, zB, zC, zD] = sh.cabin;
  const base = (z: number) => sf.top(z) - 0.03;
  const roofY = (z: number) => {
    const t = (z - zC) / (zB - zC);
    return sh.roof - sh.roofDrop * (1 - t) ** 2 + 0.02 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  };
  const topAt = (z: number): number | null => {
    if (z > zA || z < (sh.open ? zB : zD)) return null;
    if (z > zB) {
      const t = (zA - z) / (zA - zB);
      return base(zA) + (roofY(zB) - base(zA)) * Math.pow(t, 0.92);
    }
    if (z < zC) {
      const t = (z - zD) / (zC - zD);
      return base(zD) + (roofY(zC) - base(zD)) * Math.pow(t, 0.85);
    }
    return roofY(z);
  };
  const zs: number[] = [];
  const span = (a: number, b: number, n: number) => {
    for (let i = 0; i < n; i++) zs.push(a + ((b - a) * i) / n);
  };
  span(zA, zB, 6);
  if (sh.open) zs.push(zB);
  else {
    span(zB, zC, 6);
    span(zC, zD, 6);
    zs.push(zD);
  }
  const [doorF, doorR] = doorway(sh, sf);
  if (sh.doors) {
    zs.push(doorF, doorR);
    zs.sort((a, b) => b - a);
  }
  const door = new Tris();
  const glass = new Tris();
  const roof = new Tris();
  const sec = (z: number): V3[] => {
    const y = topAt(z) ?? base(z);
    const b = Math.min(base(z), y);
    const k = Math.min(1, Math.max(0, (y - b) / (sh.roof - b)));
    const wr = sh.cabinW + (sh.roofW - sh.cabinW) * k;
    return [
      [0, y + 0.015 * k, z],
      [wr * 0.62, y + 0.008 * k, z],
      [wr * 0.94, y - 0.022 * k, z],
      [wr, y - 0.055 * k, z],
      [sh.cabinW, b, z],
    ];
  };
  const out = (p: V3, d: number): V3 => [p[0] + (p[0] > 0.02 ? d : 0), p[1] + d, p[2]];
  for (let i = 0; i < zs.length - 1; i++) {
    const a = sec(zs[i + 1]);
    const b = sec(zs[i]);
    const roofPart = zs[i] <= zB + 1e-6 && zs[i + 1] >= zC - 1e-6;
    const mid = (zs[i] + zs[i + 1]) / 2;
    for (let k = 0; k < 4; k++) {
      if (sh.open && k === 3) continue;
      if (k === 3 && sh.doors && mid < doorF && mid > doorR) {
        door.quadMirror(a[k], b[k], b[k + 1], a[k + 1]);
        continue;
      }
      const isTop = k < 3;
      if (isTop && roofPart) roof.quadMirror(a[k], b[k], b[k + 1], a[k + 1]);
      else glass.quadMirror(a[k], b[k], b[k + 1], a[k + 1]);
      // Painted screen pillars run along the outer edge of the glass.
      if (!roofPart && k === 2) {
        roof.quadMirror(out(a[2], 0.006), out(b[2], 0.006), out(b[3], 0.006), out(a[3], 0.006));
      }
    }
  }
  if (sh.open) {
    const e = sec(zB);
    for (let k = 0; k < 3; k++) roof.quadMirror([e[k][0], e[k][1], zB - 0.03], [e[k][0], e[k][1] + 0.02, zB + 0.01], [e[k + 1][0], e[k + 1][1] + 0.02, zB + 0.01], [e[k + 1][0], e[k + 1][1], zB - 0.03]);
    return { glass: glass.build(0.5), roof: roof.build(0.5), door: null, topAt };
  }
  // Door pillar.
  const zP = (zB + zC) / 2 - 0.12;
  const pa = sec(zP - 0.045);
  const pb = sec(zP + 0.045);
  roof.quadMirror(out(pa[3], 0.005), out(pb[3], 0.005), out(pb[4], 0.005), out(pa[4], 0.005));
  return { glass: glass.build(0.5), roof: roof.build(0.5), door: door.empty ? null : door.build(0.5), topAt };
}

function lamp(w: number, h: number, d: number, x: number, y: number, z: number, ry: number, rx = 0) {
  return pair(box(w, h, d, x, y, z, { ry, rx }));
}

function disc(r: number, x: number, y: number, z: number, depth = 0.08) {
  const g = new THREE.CylinderGeometry(r, r, depth, 18);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}

function spoilerParts(id: SpoilerId, sh: Shape, sf: Surface, roofY: number | null) {
  const paint: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const z = -sf.half + 0.2;
  const y = roofY ?? sf.top(z) + 0.03;
  const w = sf.wide(z);
  if (id === "lip") {
    paint.push(box(w * 1.7, 0.035, 0.2, 0, y + 0.03, z - 0.02, { rx: 0.32 }));
  } else if (id === "deck") {
    paint.push(box(w * 1.72, 0.04, 0.27, 0, y + 0.19, z - 0.02, { rx: 0.1 }));
    paint.push(...pair(box(0.05, 0.19, 0.17, w * 0.68, y + 0.09, z, { rx: 0.1 })));
  } else if (id === "swan" || id === "twin") {
    const h = id === "swan" ? 0.4 : 0.34;
    trim.push(box(w * 1.95, 0.03, 0.34, 0, y + h, z - 0.1, { rx: 0.14 }));
    trim.push(...pair(box(0.025, 0.2, 0.42, w * 0.98, y + h - 0.02, z - 0.1)));
    trim.push(...pair(box(0.03, h, 0.1, w * 0.46, y + h / 2, z - 0.02, { rx: -0.14 })));
    if (id === "twin") trim.push(box(w * 1.9, 0.025, 0.24, 0, y + h * 0.55, z - 0.16, { rx: 0.16 }));
  }
  return { paint, trim };
}

function stripeGeometry(id: StripeId, sh: Shape, sf: Surface, topAt: CabinOut["topAt"]) {
  if (id === "none") return { a: null, b: null };
  const a = new Tris();
  const b = new Tris();
  const [zA, zB, zC, zD] = sh.cabin;
  const lift = 0.012;
  const band = (x0: number, x1: number) => {
    const run = (from: number, to: number, y: (z: number) => number) => {
      const n = Math.max(2, Math.ceil(Math.abs(from - to) / 0.09));
      for (let i = 0; i < n; i++) {
        const z1 = from + ((to - from) * i) / n;
        const z0 = from + ((to - from) * (i + 1)) / n;
        a.quad([x0, y(z0), z0], [x0, y(z1), z1], [x1, y(z1), z1], [x1, y(z0), z0]);
      }
    };
    const deckY = (z: number) => sf.top(z) + 0.035 + lift;
    run(sf.half - 0.03, zA + 0.02, deckY);
    if (!sh.open) run(zB - 0.03, zC + 0.03, (z) => (topAt(z) ?? 0) + 0.015 + lift);
    const back = sh.bed ? sh.bed[1] - 0.04 : Math.min(zD, -sf.half + 0.5) - 0.04;
    if (back > -sf.half + 0.1) run(back, -sf.half + 0.03, deckY);
  };
  const sideX = (z: number, y: number) => {
    const s = section(sh, sf, z);
    for (let k = 3; k < 6; k++) {
      if (y <= s[k][1] && y >= s[k + 1][1]) {
        const t = (s[k][1] - y) / (s[k][1] - s[k + 1][1] || 1);
        return s[k][0] + (s[k + 1][0] - s[k][0]) * t + 0.008;
      }
    }
    return s[5][0] + 0.008;
  };
  if (id === "twin") {
    band(0.07, 0.25);
    band(-0.25, -0.07);
  } else if (id === "offset") {
    band(0.2, 0.48);
    band(0.12, 0.16);
  } else {
    const kerb = id === "kerb";
    const yLo = sh.sill + (kerb ? 0.05 : 0.27);
    const yHi = sh.sill + (kerb ? 0.21 : 0.36);
    const from = sh.front - sf.archR - 0.03;
    const to = sh.rear + sf.archR + 0.03; // up to the second axle
    const n = kerb ? 14 : 20;
    const lean = kerb ? 0.09 : 0;
    for (let i = 0; i < n; i++) {
      const z1 = from + ((to - from) * i) / n;
      const z0 = from + ((to - from) * (i + 1)) / n;
      const target = kerb && i % 2 ? b : a;
      const p = (z: number, y: number, dz: number): V3 => [sideX(z, y), y, Math.min(from, z + dz)];
      target.quadMirror(p(z0, yLo, 0), p(z0, yHi, lean), p(z1, yHi, lean), p(z1, yLo, 0));
    }
  }
  return { a: a.empty ? null : a.build(), b: b.empty ? null : b.build() };
}

/** A bar between two points. */
function beam(a: V3, b: V3, w: number, h: number) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = new THREE.BoxGeometry(w, h, d.length());
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  g.applyQuaternion(q);
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

function tube(a: V3, b: V3, r: number) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

type Bin = THREE.BufferGeometry[];
interface Bins {
  paint: Bin;
  trim: Bin;
  metal: Bin;
  head: Bin;
  tail: Bin;
}

function headlights(sh: Shape, sf: Surface, { trim, head, metal }: Bins) {
  const noseW = sf.wide(sf.half - 0.1);
  const lz = sf.half - 0.07;
  const ly = sf.top(sf.half) - 0.05;
  const round = (x: number, y: number, r: number, z = lz) => {
    for (const s of [1, -1]) {
      trim.push(disc(r + 0.03, s * x, y, z + 0.03, 0.12));
      head.push(disc(r, s * x, y, z + 0.045, 0.12));
    }
  };
  switch (sh.lights) {
    case "round":
      round(noseW * 0.83, ly, 0.105);
      break;
    case "monocle":
      // One deep-set eye in a square dark socket.
      trim.push(...lamp(0.36, 0.26, 0.14, noseW * 0.8, ly - 0.06, lz + 0.05, 0.1));
      for (const s of [1, -1]) {
        metal.push(disc(0.112, s * noseW * 0.8, ly - 0.06, lz + 0.08, 0.1));
        head.push(disc(0.09, s * noseW * 0.8, ly - 0.06, lz + 0.09, 0.1));
      }
      break;
    case "quad":
      for (const x of [0.92, 0.66]) round(noseW * x, ly - (x > 0.8 ? 0 : 0.015), 0.058, lz - (x > 0.8 ? 0.06 : 0));
      break;
    case "slit":
      trim.push(...lamp(0.36, 0.11, 0.2, noseW * 0.82, ly - 0.005, lz - 0.1, 0.62, 0.3));
      head.push(...lamp(0.31, 0.04, 0.2, noseW * 0.82, ly + 0.012, lz - 0.09, 0.62, 0.3));
      head.push(...lamp(0.08, 0.05, 0.2, noseW * 0.7, ly - 0.03, lz - 0.05, 0.55, 0.25));
      break;
    case "split":
      // A thin eyebrow above, a small lamp low in the bumper.
      trim.push(...lamp(0.4, 0.07, 0.14, noseW * 0.82, ly + 0.0, lz + 0.01, 0.3));
      head.push(...lamp(0.36, 0.028, 0.14, noseW * 0.82, ly + 0.005, lz + 0.02, 0.3));
      round(noseW * 0.84, sh.sill + 0.2, 0.05, lz - 0.02);
      break;
    case "block":
      trim.push(...lamp(0.4, 0.17, 0.12, noseW * 0.77, ly - 0.05, lz + 0.06, 0.12));
      head.push(...lamp(0.15, 0.12, 0.12, noseW * 0.88, ly - 0.05, lz + 0.065, 0.12));
      head.push(...lamp(0.15, 0.12, 0.12, noseW * 0.66, ly - 0.05, lz + 0.09, 0.12));
      break;
    case "bar":
      trim.push(box(noseW * 1.8, 0.09, 0.14, 0, ly - 0.02, lz + 0.03));
      head.push(box(noseW * 1.7, 0.022, 0.14, 0, ly - 0.005, lz + 0.04));
      break;
    case "blade":
      for (const [x, z] of [[0.95, -0.2], [0.78, -0.08]]) {
        trim.push(...lamp(0.07, 0.24, 0.16, noseW * x, ly - 0.05, lz + z, 0.4));
        head.push(...lamp(0.03, 0.2, 0.16, noseW * x, ly - 0.05, lz + z + 0.012, 0.4));
      }
      break;
    case "pods": {
      // Lamps on stalks, outside the narrow nose.
      const z = sh.front + 0.3;
      const x = sf.wide(z) * 0.86;
      const y = sf.top(z) + 0.1;
      for (const s of [1, -1]) {
        trim.push(new THREE.SphereGeometry(0.11, 14, 10).scale(1, 1, 1.25).translate(s * x, y, z));
        head.push(disc(0.085, s * x, y, z + 0.11, 0.05));
        trim.push(tube([s * x, y - 0.18, z - 0.04], [s * x, y, z], 0.02));
      }
      break;
    }
    case "tusk":
      trim.push(...lamp(0.2, 0.34, 0.12, noseW * 0.84, ly - 0.1, lz + 0.05, 0.15));
      head.push(...lamp(0.09, 0.3, 0.12, noseW * 0.84, ly - 0.1, lz + 0.065, 0.15));
      break;
    case "wedge":
      trim.push(...lamp(0.34, 0.05, 0.3, noseW * 0.94, ly + 0.075, lz - 0.2, 0.55, 0.42));
      head.push(...lamp(0.27, 0.035, 0.25, noseW * 0.94, ly + 0.09, lz - 0.18, 0.55, 0.42));
      break;
  }
  if (sh.noseLamps) {
    const n = sh.noseLamps;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * Math.min(0.27, (noseW * 1.2) / n);
      trim.push(disc(0.1, x, ly + 0.11, lz + 0.03, 0.12));
      head.push(disc(0.08, x, ly + 0.11, lz + 0.045, 0.12));
    }
  }
  if (sh.roofLamps) {
    const n = sh.roofLamps;
    const w = (sh.roofW * 2 - 0.16) / n;
    const y = sh.roof + 0.11;
    const z = sh.cabin[1] - 0.12;
    trim.push(box(sh.roofW * 1.9, 0.04, 0.1, 0, sh.roof + 0.02, z));
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * w;
      trim.push(disc(w * 0.44, x, y, z, 0.12));
      head.push(disc(w * 0.36, x, y, z + 0.02, 0.12));
    }
  }
}

function taillights(sh: Shape, sf: Surface, { trim, tail, metal }: Bins) {
  const w = sf.wide(-sf.half + 0.1);
  const tz = -sf.half - 0.005;
  const ty = sf.top(-sf.half) - 0.13;
  switch (sh.tails) {
    case "bar":
      trim.push(box(w * 1.86, 0.13, 0.1, 0, ty, tz + 0.02));
      tail.push(box(w * 1.78, 0.03, 0.1, 0, ty + 0.03, tz + 0.01));
      tail.push(...pair(box(w * 0.42, 0.07, 0.1, w * 0.68, ty - 0.005, tz + 0.01)));
      break;
    case "round":
      trim.push(box(w * 1.8, 0.2, 0.08, 0, ty - 0.01, tz + 0.02));
      for (const s of [1, -1]) for (const x of [0.78, 0.5]) tail.push(disc(0.075, s * w * x, ty, tz + 0.01, 0.1));
      break;
    case "block":
      trim.push(box(w * 1.84, 0.19, 0.08, 0, ty - 0.02, tz + 0.02));
      for (const x of [0.8, 0.6, 0.4]) tail.push(...pair(box(w * 0.16, 0.13, 0.1, w * x, ty - 0.02, tz + 0.01)));
      break;
    case "stack":
      tail.push(...pair(box(0.13, 0.3, 0.14, w * 0.9, ty - 0.01, tz + 0.05)));
      trim.push(box(w * 1.2, 0.06, 0.08, 0, ty - 0.08, tz + 0.02));
      break;
    case "ring":
      // A single large lamp each side with a dark eye.
      for (const s of [1, -1]) {
        trim.push(disc(0.13, s * w * 0.76, ty - 0.02, tz + 0.03, 0.1));
        tail.push(disc(0.112, s * w * 0.76, ty - 0.02, tz + 0.02, 0.1));
        trim.push(disc(0.062, s * w * 0.76, ty - 0.02, tz + 0.01, 0.1));
      }
      break;
    case "wide":
      trim.push(box(w * 1.8, 0.09, 0.1, 0, ty, tz + 0.02));
      tail.push(box(w * 1.7, 0.024, 0.1, 0, ty, tz + 0.01));
      break;
    case "fins":
      tail.push(...pair(box(0.035, 0.42, 0.12, w * 0.94, ty - 0.08, tz + 0.05, { rx: 0.12 })));
      tail.push(box(0.035, 0.16, 0.1, 0, ty - 0.02, tz + 0.03));
      trim.push(box(w * 1.7, 0.16, 0.08, 0, ty - 0.04, tz + 0.03));
      break;
    case "dots":
      trim.push(box(w * 1.7, 0.12, 0.08, 0, ty, tz + 0.02));
      for (const s of [1, -1]) for (const x of [0.76, 0.6, 0.44]) tail.push(disc(0.045, s * w * x, ty, tz + 0.01, 0.1));
      break;
    case "chevron":
      trim.push(box(w * 1.84, 0.22, 0.07, 0, ty - 0.03, tz + 0.03));
      for (const x of [0.86, 0.68]) {
        tail.push(...pair(box(0.15, 0.03, 0.1, w * x, ty + 0.02, tz + 0.02, { rz: 0.7 })));
        tail.push(...pair(box(0.15, 0.03, 0.1, w * x, ty - 0.075, tz + 0.02, { rz: -0.7 })));
      }
      break;
  }
  // Blank number plate.
  metal.push(box(0.46, 0.1, 0.03, 0, ty - 0.22, -sf.half - 0.005));
}

function grille(sh: Shape, sf: Surface, { trim, metal }: Bins) {
  const w = sf.wide(sf.half - 0.1);
  const z = sf.half;
  const top = sf.top(z);
  const low = sh.sill + 0.07;
  const h = Math.max(0.1, (top - low) * 0.42);
  const y = low + h / 2 + 0.03;
  if (sh.grille === "mouth") {
    trim.push(box(w * 1.15, h, 0.12, 0, y, z - 0.045));
    trim.push(...pair(box(w * 0.26, h * 0.8, 0.12, w * 0.8, y, z - 0.075, { ry: 0.35 })));
    trim.push(box(w * 0.95, Math.max(0.05, (top - low) * 0.17), 0.08, 0, top - 0.085, z - 0.03));
    metal.push(box(w * 1.08, 0.012, 0.13, 0, y, z - 0.04));
  } else if (sh.grille === "slot") {
    trim.push(box(w * 1.4, h * 0.6, 0.12, 0, y - 0.02, z - 0.05));
    metal.push(box(w * 1.3, 0.012, 0.13, 0, y - 0.02, z - 0.045));
  } else if (sh.grille === "twin") {
    trim.push(...pair(box(w * 0.62, h, 0.14, w * 0.62, y, z - 0.07, { ry: 0.22, topW: 0.7 })));
    metal.push(...pair(box(w * 0.5, 0.012, 0.14, w * 0.62, y, z - 0.06, { ry: 0.22 })));
  } else if (sh.grille === "box") {
    const g = Math.max(0.16, (top - low) * 0.5);
    const gy = top - 0.08 - g / 2;
    trim.push(box(w * 1.86, g, 0.1, 0, gy, z - 0.035));
    for (let i = -4; i <= 4; i++) metal.push(box(0.018, g * 0.8, 0.1, i * w * 0.115, gy, z - 0.025));
    trim.push(box(w * 1.2, 0.08, 0.1, 0, low + 0.06, z - 0.04));
  }
}

function factoryWing(sh: Shape, sf: Surface, { paint, trim }: Bins): Hinged | null {
  const z = -sf.half + 0.2;
  const y = sf.top(z) + 0.03;
  const w = sf.wide(z);
  switch (sh.wing) {
    case "tall":
      paint.push(box(w * 1.86, 0.035, 0.3, 0, y + 0.36, z - 0.06, { rx: 0.12 }));
      trim.push(...pair(box(0.025, 0.2, 0.36, w * 0.94, y + 0.33, z - 0.06)));
      trim.push(...pair(box(0.03, 0.36, 0.14, w * 0.6, y + 0.17, z)));
      return null;
    case "duck":
      paint.push(box(w * 1.8, 0.05, 0.36, 0, y + 0.05, z - 0.02, { rx: 0.42, topW: 0.96 }));
      return null;
    case "end":
      trim.push(box(sh.W * 2.16, 0.035, 0.44, 0, y + 0.5, z - 0.2, { rx: 0.12 }));
      trim.push(box(sh.W * 2.1, 0.025, 0.16, 0, y + 0.57, z - 0.42, { rx: 0.5 }));
      paint.push(...pair(box(0.03, 0.34, 0.6, sh.W * 1.08, y + 0.46, z - 0.22)));
      trim.push(...pair(beam([w * 0.42, y - 0.02, z + 0.25], [w * 0.42, y + 0.52, z - 0.12], 0.03, 0.12)));
      return null;
    case "hoop": {
      // One loop from shoulder to shoulder.
      const n = 14;
      for (let i = 0; i < n; i++) {
        const at = (k: number): V3 => {
          const a = Math.PI * (k / n);
          const c = Math.cos(a);
          const s = Math.sin(a);
          return [Math.sign(c) * Math.abs(c) ** 0.45 * w * 0.97, y - 0.06 + Math.abs(s) ** 0.45 * 0.42, z - 0.06 - 0.06 * s];
        };
        const [a, b] = [at(i), at(i + 1)];
        const flat = Math.abs(a[1] - b[1]) < Math.abs(a[0] - b[0]);
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.02;
        paint.push(box(len, 0.035, flat ? 0.3 : 0.24, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2], { rz: Math.atan2(b[1] - a[1], b[0] - a[0]) }));
      }
      return null;
    }
    case "spines":
      for (const [x, h] of [[0, 0.34], [w * 0.82, 0.24], [-w * 0.82, 0.24]]) {
        paint.push(box(0.035, h, 0.62, x, y + h / 2 - 0.02, z + 0.1, { topD: 0.45, rx: -0.12 }));
      }
      paint.push(box(w * 1.62, 0.03, 0.2, 0, y + 0.2, z - 0.06, { rx: 0.1 }));
      return null;
    case "active":
      trim.push(...pair(box(0.03, 0.1, 0.1, w * 0.4, y + 0.02, z + 0.06)));
      return {
        at: [0, y + 0.05, z + 0.12],
        paint: merge([box(w * 1.86, 0.03, 0.36, 0, 0.02, -0.18), ...pair(box(0.022, 0.12, 0.36, w * 0.93, 0.03, -0.18))]),
      };
    default:
      return null;
  }
}

/** Bolt-on arches: a rounded lip that stands out from the side. */
function wheelArches(sh: Shape, sf: Surface) {
  const t = new Tris();
  const out = sh.arches ?? 0;
  const n = 14;
  for (const zc of axles(sh)) {
    const rows = [
      [sf.archR + 0.13, -0.02],
      [sf.archR + 0.075, out * 0.8],
      [sf.archR + 0.02, out],
      [sf.archR - 0.005, out],
      [sf.archR - 0.005, -0.04],
    ];
    const at = (k: number, [r, d]: number[]): V3 => {
      const a = -0.12 + (Math.PI + 0.24) * (k / n);
      const z = zc + Math.cos(a) * r;
      return [sf.wide(Math.max(-sf.half + 0.02, Math.min(sf.half - 0.02, z))) * 0.99 + d, sh.wheelR + Math.sin(a) * r, z];
    };
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < rows.length - 1; j++) t.quadMirror(at(k, rows[j]), at(k, rows[j + 1]), at(k + 1, rows[j + 1]), at(k + 1, rows[j]));
    }
  }
  return t.build(0.7);
}

export function buildCarParts(id: ShapeId, spoiler: SpoilerId, stripe: StripeId): CarParts {
  const sh = SHAPES[id];
  const sf = surface(sh);
  const cab = cabin(sh, sf);
  const { half } = sf;
  const shell = bodyShell(sh, sf);
  const bins: Bins = { paint: [shell.shell, cab.roof], trim: [], metal: [], head: [], tail: [] };
  const { paint, trim, metal, head, tail } = bins;
  const [zA, zB, zC, zD] = sh.cabin;
  const last = sh.axle3 ?? sh.rear;

  // Dark insides behind the wheel arches and under the floor.
  const wellF = sh.front + 0.42;
  const wellR = Math.max(last - 0.42, -half + 0.05);
  const pit = hole(sh);
  const wellTop = Math.min(sf.top(wellF), sf.top(wellR), sf.top(0)) - (pit ? 0.3 : 0.05);
  trim.push(box(sh.W * 1.5, wellTop - sh.sill - 0.02, wellF - wellR, 0, (wellTop + sh.sill + 0.02) / 2, (wellF + wellR) / 2));
  if ((sh.ride ?? 0) > 0.1) for (const z of axles(sh)) trim.push(tube([-sh.W, sh.wheelR, z], [sh.W, sh.wheelR, z], 0.07));
  // Splitter, skirts, diffuser.
  const noseW = sf.wide(half - 0.1);
  const split = sh.splitter ?? 0;
  trim.push(box(noseW * (2.02 + split), 0.03, 0.34 + split, 0, sh.sill + 0.035, half - 0.12 + split / 2));
  const skirtFrom = sh.front - sf.archR - 0.05;
  const skirtTo = sh.rear + sf.archR + 0.05;
  trim.push(
    ...pair(box(0.09, 0.06, skirtFrom - skirtTo, sf.wide(0) * 0.97, sh.sill + 0.02, (skirtFrom + skirtTo) / 2)),
  );
  const tailW = sf.wide(-half + 0.1);
  trim.push(box(tailW * 1.4, 0.14, 0.24, 0, sh.sill + 0.17, -half + 0.1, { rx: 0.35 }));
  for (let i = -2; i <= 2; i++) trim.push(box(0.018, 0.1, 0.24, i * tailW * 0.22, sh.sill + 0.12, -half + 0.12));
  if (sh.canards) for (const y of [0.16, 0.27]) trim.push(...pair(box(0.16, 0.014, 0.2, sf.wide(half - 0.3) + 0.02, sh.sill + y, half - 0.32, { rx: -0.3, ry: 0.2 })));

  grille(sh, sf, bins);
  headlights(sh, sf, bins);
  taillights(sh, sf, bins);
  if (sh.arches) ((sh.ride ?? 0) > 0 ? trim : paint).push(wheelArches(sh, sf));

  // --- Exhausts ---
  const exhausts: V3[] = [];
  const pipe = (x: number, y: number, r = 0.048) => {
    const g = new THREE.CylinderGeometry(r, r, 0.16, 12, 1, true);
    g.rotateX(Math.PI / 2);
    g.translate(x, y, -half - 0.01);
    metal.push(g);
    const end = new THREE.CircleGeometry(r * 0.96, 12);
    end.rotateY(Math.PI);
    end.translate(x, y, -half - 0.04);
    trim.push(end);
    exhausts.push([x, y, -half - 0.08]);
  };
  if (sh.exhaust === "side") {
    // Twin pipes along the sill, ending just ahead of the rear wheel.
    const z = sh.rear + sf.archR + 0.12;
    const x = sf.wide(z + 0.3) + 0.03;
    for (const s of [1, -1]) {
      for (const [dy, r] of [[0.1, 0.045], [0.02, 0.04]]) metal.push(tube([s * x, sh.sill + dy, z + 1.0], [s * (x + 0.02), sh.sill + dy, z], r));
      trim.push(box(0.03, 0.1, 0.5, s * (x + 0.045), sh.sill + 0.08, z + 0.55));
      exhausts.push([s * (x + 0.05), sh.sill + 0.07, z - 0.05]);
    }
  } else if (sh.exhaust === "centre") for (const s of [1, -1]) pipe(s * 0.12, sh.sill + 0.2, 0.055);
  else if (sh.exhaust === "high") for (const s of [1, -1]) pipe(s * tailW * 0.7, sh.sill + 0.08, 0.05);
  else for (const x of sh.exhaust) for (const s of [1, -1]) pipe(s * x * tailW, sh.sill + 0.2);

  // --- Mirrors ---
  const mz = zA - 0.28;
  const my = sf.top(mz) + 0.1;
  const big = (sh.ride ?? 0) > 0.1 ? 1.5 : 1;
  paint.push(...pair(box(0.17, 0.1 * big, 0.1, sf.wide(mz) + 0.06, my, mz, { topW: 0.85, topD: 0.7 })));
  trim.push(...pair(box(0.14, 0.03, 0.05, sf.wide(mz) - 0.05, my - 0.05, mz)));

  // --- Panel gaps and handles sit just off the painted side ---
  const [doorF, doorR] = doorway(sh, sf);
  const gap = new Tris();
  const shut = (z: number) => {
    const a = section(sh, sf, z - 0.006).slice(3, 7);
    const b = section(sh, sf, z + 0.006).slice(3, 7);
    for (let k = 0; k < 3; k++) {
      const o = (p: V3): V3 => [p[0] + 0.004, p[1], p[2]];
      gap.quadMirror(o(a[k]), o(b[k]), o(b[k + 1]), o(a[k + 1]));
    }
  };
  if (!sh.open && !sh.doors) {
    shut(doorF);
    shut(doorR);
    if (sh.fourDoor) {
      const mid = (doorF + doorR) / 2;
      shut(mid);
      trim.push(...pair(box(0.02, 0.025, 0.14, sf.wide(mid + 0.16) + 0.008, sf.top(mid + 0.16) - 0.14, mid + 0.16)));
    }
    trim.push(...pair(box(0.02, 0.025, 0.14, sf.wide(doorR + 0.2) + 0.008, sf.top(doorR + 0.2) - 0.14, doorR + 0.2)));
  }
  // Bonnet line.
  const by = (z: number) => sf.top(z) + 0.02;
  const bz = Math.min(half - 0.34, sh.front + 0.55);
  gap.quad(
    [-noseW * 0.8, by(bz) + 0.002, bz - 0.007],
    [-noseW * 0.8, by(bz) + 0.002, bz + 0.007],
    [noseW * 0.8, by(bz) + 0.002, bz + 0.007],
    [noseW * 0.8, by(bz) + 0.002, bz - 0.007],
  );
  trim.push(gap.build());

  // --- Character pieces ---
  const slope = (f: (z: number) => number, z: number) => -Math.atan2(f(z + 0.05) - f(z - 0.05), 0.1);
  if (sh.scoop === "bonnet") {
    const z = Math.min(sh.front - 0.3, zA + 0.75);
    paint.push(box(0.5, 0.1, 0.72, 0, sf.top(z) + 0.07, z, { topW: 0.86, topD: 0.8 }));
    trim.push(box(0.42, 0.055, 0.05, 0, sf.top(z + 0.33) + 0.075, z + 0.34));
  } else if (sh.scoop === "shaker") {
    const z = zA + 0.7;
    trim.push(box(0.46, 0.19, 0.5, 0, sf.top(z) + 0.09, z, { topW: 0.9, topD: 0.9 }));
    metal.push(...pair(box(0.17, 0.07, 0.04, 0.11, sf.top(z) + 0.13, z + 0.245)));
  } else if (sh.scoop === "roof") {
    const z = (zB + zC) / 2 + 0.05;
    paint.push(box(0.34, 0.1, 0.5, 0, sh.roof + 0.05, z, { topW: 0.8, topD: 0.75 }));
    trim.push(box(0.27, 0.055, 0.05, 0, sh.roof + 0.055, z + 0.23));
  } else if (sh.scoop === "snorkel") {
    const x = sh.cabinW + 0.05;
    trim.push(tube([x, sf.top(zA), zA + 0.1], [sh.roofW + 0.12, sh.roof + 0.02, zB + 0.02], 0.045));
    trim.push(box(0.12, 0.16, 0.12, sh.roofW + 0.12, sh.roof + 0.08, zB + 0.04));
  }
  if (sh.vents === "nostril") trim.push(...pair(box(0.16, 0.012, 0.26, 0.3, sf.top(sh.front - 0.05) + 0.036, sh.front - 0.09, { rx: 0.07 })));
  if (sh.vents === "slash") trim.push(...pair(box(0.1, 0.012, 0.34, 0.36, sf.top(sh.front - 0.04) + 0.034, sh.front - 0.09, { rx: 0.1, ry: 0.15 })));
  if (sh.louvres === "bonnet") {
    for (let i = 0; i < 6; i++) {
      const z = sh.front + 0.12 - i * 0.12;
      if (z < zA + 0.1) break;
      trim.push(...pair(box(0.34, 0.02, 0.06, 0.32, sf.top(z) + 0.042, z, { rx: slope(sf.top, z) - 0.3 })));
    }
  } else if (sh.louvres === "deck") {
    const from = Math.min(zC, zD + 0.1) - 0.1;
    const to = -half + 0.42;
    const n = Math.max(3, Math.min(6, Math.round((from - to) / 0.13)));
    for (let i = 0; i < n; i++) {
      const z = from + ((to - from) * i) / Math.max(1, n - 1);
      const y = Math.max(sf.top(z) + 0.05, (cab.topAt(z) ?? 0) + 0.03);
      trim.push(box(Math.min(0.84, sf.wide(z) * 1.1), 0.02, 0.1, 0, y, z, { rx: -0.3 }));
    }
  } else if (sh.louvres === "glass") {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const z = zC - 0.08 + ((zD + 0.12 - zC + 0.08) * i) / (n - 1);
      const y = (cab.topAt(z) ?? sf.top(z)) + 0.025;
      const k = i / (n - 1);
      paint.push(box((sh.roofW + (sh.cabinW - sh.roofW) * k) * 1.8, 0.02, 0.13, 0, y, z, { rx: 0.05 }));
    }
  }
  if (sh.intakes) {
    const z = sh.rear + sf.archR + 0.26;
    const y = sh.sill + (sf.top(z) - sh.sill) * 0.6;
    trim.push(...pair(box(0.06, 0.24, 0.34, sf.wide(z) + sf.flareAt(z) * 0.5 - 0.008, y, z, { ry: -0.12, topD: 0.7 })));
  }
  if (sh.fin) {
    const t = new Tris();
    const from = zC + 0.1;
    const to = -half + 0.12;
    const n = 12;
    const foot = (z: number) => Math.max(sf.top(z) + 0.03, cab.topAt(z) ?? 0) - 0.01;
    const crest = (z: number) => foot(z) + sh.fin! * Math.sin(((from - z) / (from - to)) * Math.PI * 0.5) ** 0.8;
    for (let i = 0; i < n; i++) {
      const z1 = from + ((to - from) * i) / n;
      const z0 = from + ((to - from) * (i + 1)) / n;
      t.quadMirror([0.018, foot(z0), z0], [0.018, foot(z1), z1], [0.006, crest(z1), z1], [0.006, crest(z0), z0]);
    }
    t.quad([-0.018, foot(to), to], [0.018, foot(to), to], [0.006, crest(to), to], [-0.006, crest(to), to]);
    paint.push(t.build(0.4));
  }
  if (sh.buttress) {
    const end = -half + 0.4;
    paint.push(...pair(beam([sh.roofW * 0.92, sh.roof - 0.06, zC + 0.05], [sf.wide(end) * 0.86, sf.top(end) + 0.03, end], 0.11, 0.045)));
  }
  if (sh.spats) {
    const t = new Tris();
    const r = sf.archR + 0.015;
    const x = sh.W + sh.flare * 1.25 + 0.03;
    const cut = sh.wheelR * 0.62;
    const n = 20;
    const at = (k: number): V3 => {
      const a = (k / n) * Math.PI;
      return [x - 0.035 * Math.abs(Math.cos(a)) ** 3, sh.wheelR + Math.sin(a) * r, sh.rear + Math.cos(a) * r];
    };
    for (let k = 0; k < n; k++) {
      const [a, b] = [at(k), at(k + 1)];
      t.quadMirror([a[0], cut, a[2]], [b[0], cut, b[2]], b, a);
      const back = (p: V3): V3 => [p[0] - 0.12, p[1], p[2]];
      t.quadMirror(a, b, back(b), back(a));
    }
    paint.push(t.build(0.4));
  }
  if (sh.bullbar) {
    const y0 = sh.sill + 0.08;
    const y1 = sf.top(half) + ((sh.ride ?? 0) > 0.1 ? 0.02 : -0.22);
    const z = half + 0.1;
    trim.push(tube([-noseW * 0.92, y0, z], [noseW * 0.92, y0, z], 0.045));
    if ((sh.ride ?? 0) > 0.1) {
      trim.push(tube([-noseW * 0.5, y1, z], [noseW * 0.5, y1, z], 0.035));
      for (const s of [1, -1]) trim.push(tube([s * noseW * 0.5, y0, z], [s * noseW * 0.5, y1, z], 0.035));
    } else trim.push(box(noseW * 1.8, 0.1, 0.12, 0, y0 + 0.06, half + 0.03));
  }
  if (sh.rack) {
    const y = sh.roof + 0.07;
    const rear = zC + 0.1;
    for (const s of [1, -1]) trim.push(tube([s * sh.roofW * 0.9, y, zB - 0.28], [s * sh.roofW * 0.9, y, rear], 0.022));
    for (let z = zB - 0.35; z > rear; z -= 0.32) trim.push(tube([-sh.roofW * 0.9, y, z], [sh.roofW * 0.9, y, z], 0.018));
  }
  const spare = (x: number, y: number, z: number, flat: boolean) => {
    const g = new THREE.TorusGeometry(sh.wheelR * 0.72, sh.wheelR * 0.27, 10, 24);
    const c = new THREE.CylinderGeometry(sh.wheelR * 0.5, sh.wheelR * 0.5, 0.1, 16).rotateX(Math.PI / 2);
    for (const q of [g, c]) {
      if (flat) q.rotateX(Math.PI / 2);
      q.translate(x, y, z);
    }
    trim.push(g);
    metal.push(c);
  };
  if (sh.spare) spare(0.12, sf.top(-half) + 0.02, -half - 0.12, false);

  // --- Open cockpit or load bed ---
  if (pit) {
    const t = new Tris();
    const n = 8;
    const deep = 0.36;
    const rimX = (z: number) => sf.wide(z) * 0.8;
    const rimY = (z: number) => sf.top(z) + 0.012;
    for (let i = 0; i < n; i++) {
      const z1 = pit[0] + ((pit[1] - pit[0]) * i) / n;
      const z0 = pit[0] + ((pit[1] - pit[0]) * (i + 1)) / n;
      // Walls face inward.
      t.quadMirror([rimX(z1), rimY(z1) - deep, z1], [rimX(z0), rimY(z0) - deep, z0], [rimX(z0), rimY(z0), z0], [rimX(z1), rimY(z1), z1]);
    }
    const end = (z: number, dir: number) => {
      const [x, y] = [rimX(z), rimY(z)];
      const q: [V3, V3, V3, V3] = [[-x * dir, y - deep, z], [x * dir, y - deep, z], [x * dir, y, z], [-x * dir, y, z]];
      t.quad(...q);
    };
    end(pit[0], -1);
    end(pit[1], 1);
    trim.push(t.build(0.3));
    if (sh.open) {
      const y = sf.top(zC);
      for (const s of [1, -1]) {
        trim.push(box(0.36, 0.5, 0.12, s * 0.27, y - 0.02, zC + 0.24, { rx: -0.22, topW: 0.75 }));
        const loop = new THREE.TorusGeometry(0.15, 0.022, 8, 18, Math.PI).translate(s * 0.27, y + 0.16, zC + 0.02);
        metal.push(loop, ...[0.15, -0.15].map((o) => tube([s * 0.27 + o, y, zC + 0.02], [s * 0.27 + o, y + 0.16, zC + 0.02], 0.022)));
        paint.push(box(0.34, 0.16, 0.6, s * 0.27, y + 0.06, zC - 0.3, { topW: 0.6, topD: 0.55 }));
      }
      trim.push(new THREE.TorusGeometry(0.13, 0.018, 8, 20).rotateX(-0.35).translate(0.27, sf.top(zB) + 0.03, zB - 0.12));
    } else spare(0, sf.top((pit[0] + pit[1]) / 2) - 0.16, (pit[0] + pit[1]) / 2, true);
  }

  // --- Wings ---
  let wing: Hinged | null = null;
  if (spoiler === "none") wing = factoryWing(sh, sf, bins);
  else {
    // A hatch carries its wing at roof height.
    const sp = spoilerParts(spoiler, sh, sf, sh.hatch ? (cab.topAt(zC - 0.05) ?? null) : null);
    paint.push(...sp.paint);
    trim.push(...sp.trim);
  }

  // --- Moving lamps ---
  let popup: CarParts["popup"] = null;
  if (sh.popup) {
    const z = half - 0.52;
    const y = sf.top(z) + 0.09;
    const single = sh.popup === "single";
    const w = single ? 0.62 : 0.26;
    const x = single ? 0 : noseW * 0.56;
    const lid = box(w, 0.15, 0.24, x, y, z, { topD: 0.7 });
    const lens = box(w * 0.88, single ? 0.045 : 0.085, 0.03, x, y + 0.015, z + 0.115);
    popup = { paint: merge(single ? [lid] : pair(lid)), head: merge(single ? [lens] : pair(lens)), drop: 0.15 };
    // The mark it leaves when shut.
    trim.push(...(single ? [box(w + 0.03, 0.01, 0.27, 0, sf.top(z) + 0.038, z, { rx: slope(sf.top, z) })] : pair(box(w + 0.03, 0.01, 0.27, x, sf.top(z) + 0.036, z, { rx: slope(sf.top, z) }))));
  }

  // --- Doors ---
  let doors: CarParts["doors"] = null;
  if (shell.door && cab.door) {
    const at: V3 = [0, sf.top(doorF) - 0.12, doorF];
    const move = (g: THREE.BufferGeometry) => g.translate(-at[0], -at[1], -at[2]);
    doors = { at, paint: move(shell.door), glass: move(cab.door) };
    // Something to see inside.
    for (const s of [1, -1]) {
      metal.push(box(0.4, 0.14, 0.5, s * 0.34, sh.sill + 0.24, doorR + 0.35));
      metal.push(box(0.4, 0.55, 0.13, s * 0.34, sh.sill + 0.52, doorR + 0.1, { rx: -0.25, topW: 0.7 }));
    }
  }

  const st = stripeGeometry(stripe, sh, sf, cab.topAt);
  return {
    paint: merge(paint),
    glass: cab.glass,
    trim: merge(trim),
    metal: merge(metal),
    head: head.length ? merge(head) : new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([], 3)),
    tail: merge(tail),
    stripe: st.a,
    stripeB: st.b,
    exhausts,
    wing,
    popup,
    doors,
  };
}

// --- Wheels -----------------------------------------------------------------

/** Tyre and rim around the x axis, unit radius 1, face toward +x. */
export function buildWheel(id: WheelId, radius: number, width: number) {
  const lathe = (pts: V2[], seg = 28) => {
    const g = new THREE.LatheGeometry(
      pts.map(([r, x]) => new THREE.Vector2(r, x)),
      seg,
    );
    g.rotateZ(-Math.PI / 2);
    return g;
  };
  const r = radius;
  const h = width / 2;
  const rim = r * 0.71;
  const tyre = lathe([
    [rim * 0.98, -h * 0.9],
    [r * 0.93, -h],
    [r, -h * 0.72],
    [r, h * 0.72],
    [r * 0.93, h],
    [rim * 0.98, h * 0.9],
  ]);
  const metal: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  const lip = id === "dish" ? h * 0.05 : h * 0.55;
  metal.push(
    lathe([
      [rim * 0.99, h * 0.93],
      [rim * 0.93, h * 0.93],
      [rim * 0.89, lip],
    ]),
  );
  dark.push(lathe([[rim * 0.89, lip], [rim * 0.88, -h * 0.8], [0.001, -h * 0.8]]));
  const face = lip + h * 0.1;
  const spoke = (angle: number, w0: number, w1: number, twist = 0, from = 0.1, depth = 0.03) => {
    const len = rim * 0.92 - rim * from;
    const g = new THREE.BoxGeometry(depth, len, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const outer = p.getY(i) > 0;
      p.setZ(i, p.getZ(i) * (outer ? w1 : w0));
      if (!outer) p.setX(i, p.getX(i) - (id === "dish" ? 0 : h * 0.12));
    }
    g.rotateY(twist);
    g.translate(face, rim * from + len / 2, 0);
    g.computeVertexNormals();
    g.rotateX(angle);
    return g;
  };
  const T = Math.PI * 2;
  if (id === "five") for (let i = 0; i < 5; i++) metal.push(spoke((i / 5) * T, 0.085, 0.06));
  if (id === "mesh")
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * T;
      metal.push(spoke(a + 0.13, 0.022, 0.018), spoke(a - 0.13, 0.022, 0.018));
    }
  if (id === "dish") for (let i = 0; i < 6; i++) metal.push(spoke((i / 6) * T, 0.07, 0.05));
  if (id === "turbine") for (let i = 0; i < 12; i++) metal.push(spoke((i / 12) * T, 0.03, 0.07, 0.6, 0.2));
  if (id === "steel") {
    metal.push(lathe([[rim * 0.9, lip], [rim * 0.62, face + h * 0.12], [rim * 0.3, face - h * 0.1], [0.001, face]]));
    for (let i = 0; i < 8; i++) {
      const g = new THREE.CircleGeometry(rim * 0.09, 10);
      g.rotateY(Math.PI / 2);
      g.translate(face + h * 0.12, rim * 0.66, 0);
      g.rotateX((i / 8) * T);
      dark.push(g);
    }
  }
  const hub = new THREE.CylinderGeometry(rim * 0.17, rim * 0.2, 0.05, 12);
  hub.rotateZ(-Math.PI / 2);
  hub.translate(face + 0.005, 0, 0);
  metal.push(hub);
  return { tyre, rim: merge(metal), dark: merge(dark) };
}
