import * as THREE from "three";
import { SEA, type City, type Landmark } from "../sim/city";
import type { Details } from "./bake";
import { FACADE_BAYS, FACADE_FLOORS } from "./facade";
import { box, merge, paintGeometry, type V3 } from "./geo";
import { Mass } from "./mass";
import type { GlowLight } from "./road";
import { surface } from "./shaders";
import type { StyleDef } from "./styles";
import { concreteTexture } from "./textures";

/** Moves something, given the time in seconds. */
export type Mover = (time: number) => void;

type Opts = NonNullable<Parameters<typeof box>[6]>;

/** Collects the pieces of one landmark, in its own space with the ground at 0. */
class Kit {
  readonly solid: THREE.BufferGeometry[] = [];
  readonly glow: THREE.BufferGeometry[] = [];
  readonly glass: THREE.BufferGeometry[] = [];
  readonly towers: { x: number; z: number; w: number; d: number; y0: number; y1: number; kind: number; tint: string; topW: number; topD: number; lean: number }[] = [];
  readonly spin: { parts: Kit; at: V3; axis: "x" | "y" | "z"; speed: number }[] = [];
  readonly lamps: { at: V3; color: string }[] = [];

  /** Box standing on `y`. */
  b(c: string, w: number, h: number, d: number, x: number, y: number, z: number, o?: Opts, to = this.solid) {
    to.push(paintGeometry(box(w, h, d, x, y + h / 2, z, o), c));
  }
  cyl(c: string, top: number, foot: number, h: number, x: number, y: number, z: number, seg = 16, to = this.solid) {
    to.push(paintGeometry(new THREE.CylinderGeometry(top, foot, h, seg).translate(x, y + h / 2, z), c));
  }
  cone(c: string, r: number, h: number, x: number, y: number, z: number, seg = 4, turn = Math.PI / 4) {
    this.solid.push(paintGeometry(new THREE.ConeGeometry(r, h, seg).rotateY(turn).translate(x, y + h / 2, z), c));
  }
  /** Half a ball, squashed by `sy`. */
  dome(c: string, r: number, x: number, y: number, z: number, sy = 1, to = this.solid, seg = 24) {
    to.push(paintGeometry(new THREE.SphereGeometry(r, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, sy, 1).translate(x, y, z), c));
  }
  ball(c: string, r: number, x: number, y: number, z: number, to = this.solid, s: V3 = [1, 1, 1]) {
    to.push(paintGeometry(new THREE.SphereGeometry(r, 14, 10).scale(...s).translate(x, y, z), c));
  }
  ring(c: string, r: number, thick: number, x: number, y: number, z: number, flat: boolean, to = this.solid) {
    const g = new THREE.TorusGeometry(r, thick, 5, 48);
    if (flat) g.rotateX(Math.PI / 2);
    to.push(paintGeometry(g.translate(x, y, z), c));
  }
  /** Bar between two points. */
  bar(c: string, a: V3, b: V3, thick: number, to = this.solid) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    const g = new THREE.BoxGeometry(thick, thick, len);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, d.normalize()));
    to.push(paintGeometry(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), c));
  }
  /** A block with real windows. */
  tower(tint: string, w: number, h: number, d: number, x: number, y: number, z: number, kind = 2, topW = 1, topD = 1, lean = 0) {
    this.towers.push({ x, z, w, d, y0: y, y1: y + h, kind, tint, topW, topD, lean });
  }
  /** Spun shape from [radius, height] pairs. */
  lathe(c: string, pts: [number, number][], x: number, y: number, z: number, seg = 20, to = this.solid) {
    const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    to.push(paintGeometry(g.translate(x, y, z), c));
  }
}
const Z = new THREE.Vector3(0, 0, 1);

/** A great wheel: rim, spokes and glass pods, turning about its hub. */
function wheel(k: Kit, r: number, color: string, pods: number) {
  const hub = r + 6;
  const w = new Kit();
  for (const z of [-1.4, 1.4]) w.ring(color, r, 0.42, 0, 0, z, false);
  w.ring(color, r - 2.4, 0.26, 0, 0, 0, false);
  for (let i = 0; i < pods; i++) {
    const a = (i / pods) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    w.bar(color, [0, 0, 0], [c * r, s * r, 0], 0.16);
    w.bar(color, [c * r, s * r, -1.5], [c * r, s * r, 1.5], 0.3);
    w.ball("#cfe6ee", 1.7, c * (r + 2.3), s * (r + 2.3), 0, w.glass, [1, 1, 1.45]);
    if (i % 2 === 0) w.ball("#8fb8ff", 0.4, c * r, s * r, 1.8, w.glow);
  }
  w.cyl(color, 1.4, 1.4, 0.1, 0, 0, 0);
  k.spin.push({ parts: w, at: [0, hub, 0], axis: "z", speed: 0.05 });
  k.solid.push(paintGeometry(new THREE.CylinderGeometry(1.7, 1.7, 9, 14).rotateX(Math.PI / 2).translate(0, hub, 0), color));
  for (const side of [-1, 1]) for (const x of [-r * 0.36, r * 0.36]) k.bar(color, [x, 0, side * 9], [0, hub, side * 3.6], 1.5);
  k.b("#b9bdc0", 8, 4, 10, 0, 0, 0);
  k.lamps.push({ at: [0, 6, 0], color: "#8fb8ff" });
}

/** Tiers of thick black thatch, each smaller than the last. */
function meru(k: Kit, x: number, z: number, base: number, tiers: number, w: number) {
  k.b("#8d5a40", w * 0.9, 1.4, w * 0.9, x, base, z);
  k.b("#7a7468", w * 0.7, 2.6, w * 0.7, x, base + 1.4, z);
  let y = base + 4;
  for (let i = 0; i < tiers; i++) {
    const s = w * (1.02 - (i / tiers) * 0.66);
    k.b("#2b2722", s, s * 0.24, s, x, y, z, { topW: 0.42, topD: 0.42 });
    y += s * 0.24;
    k.b("#a8562e", s * 0.4, 0.95, s * 0.4, x, y - 0.1, z);
    y += 0.75;
  }
  k.cone("#d8b04a", 0.3, 1.6, x, y, z);
}

/** One half of a split gate: flat on the inside, stepped on the outside. */
function half(k: Kit, x: number, z: number, side: number, h: number, w: number, d: number) {
  const steps = 7;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const ww = w * (1 - t * 0.82);
    k.b(i % 2 ? "#8f8678" : "#a5563a", ww, h / steps + 0.05, d * (1 - t * 0.5), x + side * (ww - w) * 0.5, t * h, z);
    if (i < steps - 1) k.b("#6d675c", ww + 0.35, 0.35, d * (1 - t * 0.5) + 0.4, x + side * (ww - w) * 0.5, ((i + 1) * h) / steps - 0.3, z);
  }
}

const BUILD: Record<string, (k: Kit, l: Landmark, city: City) => void> = {
  // --- London ---
  clock(k) {
    const [stone, dark, gold] = ["#c4ae82", "#3f4a48", "#d8b25a"];
    const z = -42;
    k.b(stone, 13, 54, 13, 4, 0, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.b("#b39d72", 2, 74, 2, 4 + sx * 6.3, 0, z + sz * 6.3);
    for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) {
      k.b("#a8926a", 0.5, 52, 0.4, 4 + i * 2, 2, z + s * 6.6);
      k.b("#a8926a", 0.4, 52, 0.5, 4 + s * 6.6, 2, z + i * 2);
    }
    k.b(stone, 14.4, 13, 14.4, 4, 54, z);
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const face = new THREE.CylinderGeometry(5, 5, 0.3, 32);
      if (dz) face.rotateX(Math.PI / 2);
      else face.rotateZ(Math.PI / 2);
      const [cx, cz] = [4 + dx * 7.3, z + dz * 7.3];
      k.glow.push(paintGeometry(face.translate(cx, 60.5, cz), "#fff2cc"));
      const ring = new THREE.TorusGeometry(5.1, 0.35, 5, 32);
      if (dx) ring.rotateY(Math.PI / 2);
      k.solid.push(paintGeometry(ring.translate(cx, 60.5, cz), gold));
      k.bar("#15181a", [cx + dx * 0.25, 60.5, cz + dz * 0.25], [cx + dx * 0.25 + (dz ? 2.4 : 0), 63, cz + dz * 0.25 + (dx ? 2.4 : 0)], 0.42);
      k.bar("#15181a", [cx + dx * 0.25, 60.5, cz + dz * 0.25], [cx + dx * 0.25, 56.3, cz + dz * 0.25], 0.32);
    }
    k.b(stone, 12, 7, 12, 4, 67, z);
    k.b(dark, 14, 9, 14, 4, 74, z, { topW: 0.55, topD: 0.55 });
    k.b(gold, 7.6, 3, 7.6, 4, 83, z);
    k.cone(dark, 5.8, 17, 4, 86, z);
    k.ball(gold, 0.7, 4, 103, z);
    // The long palace behind it.
    k.tower("#d6c190", 26, 19, 92, 4, 0, 14, 3);
    k.b(dark, 24, 6, 90, 4, 19, 14, { topW: 0.1, topD: 0.94 });
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) {
      k.b(stone, 1.3, 25, 1.3, 4 + s * 13, 0, -30 + i * 8);
      k.cone(stone, 0.9, 3.4, 4 + s * 13, 25, -30 + i * 8);
    }
    k.b(stone, 15, 52, 15, 4, 0, 52);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.b("#b39d72", 2.4, 57, 2.4, 4 + sx * 7, 0, 52 + sz * 7);
      k.cone(dark, 1.8, 6, 4 + sx * 7, 57, 52 + sz * 7);
    }
    k.lamps.push({ at: [4, 58, z], color: "#ffe2a0" });
  },
  wheel: (k) => wheel(k, 50, "#e6eaec", 26),
  bridge(k) {
    const [stone, blue, roof] = ["#cbb894", "#4f86ad", "#4a5660"];
    for (const z of [-34, 34]) {
      for (const x of [-14.6, 14.6]) k.b(stone, 6.4, 12, 13, x, -5, z);
      k.b(stone, 35.6, 5, 13, 0, 9, z);
      k.tower("#d8c8a4", 33, 25, 12, 0, 14, z, 3);
      for (const x of [-16.4, 16.4]) for (const s of [-5.6, 5.6]) {
        k.cyl(stone, 1.9, 1.9, 47, x, -4, z + s, 8);
        k.cone(roof, 2.2, 9, x, 43, z + s, 8);
      }
      k.b(roof, 28, 13, 10, 0, 39, z, { topW: 0.5, topD: 0.12 });
      k.b(stone, 36, 1.2, 13.6, 0, 22, z);
      k.b(stone, 36, 1.2, 13.6, 0, 31, z);
      k.lamps.push({ at: [0, 8, z], color: "#ffd9a0" });
    }
    for (const x of [-9, 9]) {
      for (const y of [31, 35]) k.b(blue, 1.2, 0.9, 56, x, y, 0);
      for (let i = 0; i < 9; i++) k.bar(blue, [x, 31.4, -28 + i * 6.2], [x, 35.4, -28 + ((i + 1) % 2 ? i + 1 : i - 0) * 6.2], 0.5);
      k.b("#dfe6e8", 1, 3, 55, x, 32, 0);
    }
    for (const x of [-12.4, 12.4]) for (const s of [-1, 1]) {
      // Chains that hang from each tower to the bank.
      let last: V3 = [x, 30, s * 40];
      for (let i = 1; i <= 8; i++) {
        const t = i / 8;
        const p: V3 = [x, 30 - 27.5 * (1 - (1 - t) ** 2), s * (40 + 58 * t)];
        k.bar(blue, last, p, 0.8);
        k.b("#dfe6e8", 0.22, p[1] - 0.6, 0.22, p[0], 0.6, p[2]);
        last = p;
      }
    }
  },
  dome(k) {
    const [stone, lead] = ["#ddd6c6", "#8fa3a8"];
    k.tower(stone, 34, 22, 62, 0, 0, 0, 3);
    k.tower(stone, 56, 22, 20, 0, 0, 6, 3);
    k.b(lead, 30, 4, 58, 0, 22, 0, { topW: 0.1, topD: 0.95 });
    k.b(lead, 52, 4, 17, 0, 22, 6, { topW: 0.95, topD: 0.1 });
    k.cyl(stone, 14, 14.6, 10, 0, 22, 6, 32);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      k.cyl("#efe9dc", 0.6, 0.6, 9, Math.cos(a) * 15.4, 32, 6 + Math.sin(a) * 15.4, 6);
    }
    k.cyl(stone, 12.6, 12.6, 9, 0, 32, 6, 32);
    k.cyl("#efe9dc", 16.2, 16.2, 1.2, 0, 41, 6, 32);
    k.dome(lead, 13.4, 0, 42, 6, 1.18, k.solid, 32);
    k.cyl(stone, 2.2, 2.6, 6, 0, 57, 6, 10);
    k.dome("#d8b25a", 2, 0, 63, 6);
    k.b("#d8b25a", 0.35, 4, 0.35, 0, 65, 6);
    k.b("#d8b25a", 2, 0.35, 0.35, 0, 67, 6);
    for (const x of [-13, 13]) {
      k.b(stone, 8.6, 32, 8.6, x, 0, -30);
      k.cyl(stone, 3.2, 3.8, 6, x, 32, -30, 10);
      k.dome(lead, 3.6, x, 38, -30, 1.3);
    }
    for (let i = 0; i < 6; i++) k.cyl("#efe9dc", 0.8, 0.9, 13, -8 + i * 3.2, 1, -33, 8);
    k.b("#efe9dc", 19, 1.6, 4, 0, 14, -32.6);
  },
  spire(k) {
    // Four leaning sheets of glass that never quite meet.
    k.tower("#cfe0e8", 34, 196, 34, 0, 0, 0, 2, 0.07, 0.07);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.bar("#e6eef2", [x * 17.2, 0, z * 17.2], [x * 1.6, 214, z * 1.2], 0.8);
    k.b("#9fb4be", 40, 5, 40, 0, 0, 0);
    k.glow.push(paintGeometry(box(1, 8, 1, 0, 206, 0), "#ff5040"));
  },
  column(k) {
    k.b("#b9b2a2", 12, 1.6, 12, 0, 0, 0);
    k.b("#c4bdac", 7, 7, 7, 0, 1.6, 0);
    k.cyl("#cfc8b8", 1.7, 2.1, 34, 0, 8.6, 0, 16);
    k.b("#c4bdac", 4.6, 2, 4.6, 0, 42.6, 0);
    k.b("#7d776a", 1.5, 3.4, 1.2, 0, 44.6, 0);
    k.ball("#7d776a", 0.6, 0, 48.6, 0);
    k.b("#7d776a", 2.2, 0.6, 0.8, 0, 49, 0, { topW: 0.4 });
    for (const [x, z] of [[-7, -7], [7, -7], [7, 7], [-7, 7]]) {
      k.b("#c4bdac", 2.4, 2.2, 4, x, 0, z);
      k.b("#4a4640", 1.4, 1.1, 3.4, x, 2.2, z);
      k.ball("#4a4640", 0.85, x, 3.8, z + 1.5);
    }
  },
  // --- Singapore ---
  deck(k) {
    for (const z of [-48, 0, 48]) {
      // Two slabs that lean together.
      k.tower("#e6ecee", 11, 128, 25, -7, 0, z, 1, 1, 1, 6);
      k.tower("#cfdde2", 11, 128, 25, 7, 0, z, 2, 1, 1, -3);
      k.b("#c9cdd0", 30, 8, 28, 0, 0, z);
    }
    const shape = new THREE.Shape();
    shape.moveTo(-10, -78);
    shape.quadraticCurveTo(0, -112, 10, -78);
    shape.lineTo(13, 0);
    shape.lineTo(10, 74);
    shape.quadraticCurveTo(0, 86, -10, 74);
    shape.lineTo(-13, 0);
    k.solid.push(paintGeometry(new THREE.ExtrudeGeometry(shape, { depth: 5, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2).translate(0, 133, 0), "#e9e6dc"));
    k.b("#3fb8d0", 5, 0.3, 90, -7, 133, 6);
    for (let i = 0; i < 12; i++) k.ball("#4a8a3c", 2.4, 5, 135, -66 + i * 12);
    k.b("#ffffff", 26.4, 0.5, 150, 0, 127.4, -2, undefined, k.glow);
    k.b("#9fd8ff", 60, 0.6, 2, 0, 0.4, 0, undefined, k.glow);
  },
  giants(k, l) {
    for (const [i, [x, z]] of l.solid.entries()) {
      const h = [46, 34, 38, 30, 36, 28][i];
      const r = h * 0.38;
      k.lathe("#7a4a78", [[h * 0.075, 0], [h * 0.05, h * 0.3], [h * 0.05, h * 0.66], [h * 0.1, h * 0.84], [r, h]], x, 0, z, 18);
      k.lathe("#4f8a3e", [[h * 0.082, 0.5], [h * 0.056, h * 0.3], [h * 0.056, h * 0.62]], x, 0, z, 12);
      for (let a = 0; a < 18; a++) {
        const [c, s] = [Math.cos((a / 18) * Math.PI * 2), Math.sin((a / 18) * Math.PI * 2)];
        k.bar("#b06aa8", [x + c * h * 0.06, h * 0.7, z + s * h * 0.06], [x + c * r * 1.06, h + 0.6, z + s * r * 1.06], 0.3);
        k.bar("#b06aa8", [x + c * h * 0.06, h * 0.7, z + s * h * 0.06], [x + c * h * 0.085, 0, z + s * h * 0.085], 0.24);
      }
      k.ring("#ff8af0", r * 1.02, 0.28, x, h + 0.3, z, true, k.glow);
      k.ring("#8affd0", r * 0.55, 0.2, x, h * 0.9, z, true, k.glow);
      k.lamps.push({ at: [x, h * 0.7, z], color: "#d87aff" });
    }
    // A walkway in the air between two of them.
    k.ring("#d8c060", 24, 0.5, 0, 20, 2, true);
    k.ring("#ffe08a", 24, 0.2, 0, 21, 2, true, k.glow);
  },
  bigwheel: (k) => wheel(k, 60, "#dfe4ea", 28),
  shells(k) {
    for (const x of [-20, 20]) {
      k.dome("#a8a48e", 16, x, 1, 0, 0.92, k.solid, 28);
      k.b("#c9c5b8", 34, 1.4, 30, x, 0, 0);
      for (let r = 1; r < 8; r++) {
        const pitch = (r / 8) * (Math.PI / 2);
        const n = Math.round(24 * Math.cos(pitch)) + 4;
        for (let i = 0; i < n; i++) {
          const a = ((i + (r % 2) / 2) / n) * Math.PI * 2;
          const d = new THREE.Vector3(Math.cos(a) * Math.cos(pitch), Math.sin(pitch) * 0.92, Math.sin(a) * Math.cos(pitch));
          const g = new THREE.ConeGeometry(0.95, 1.9, 3).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
          k.solid.push(paintGeometry(g.translate(x + d.x * 16.4, 1 + d.y * 16.4, d.z * 16.4), r % 2 ? "#d8d2bc" : "#c2bca4"));
        }
      }
      k.ring("#ffd9a0", 16.3, 0.22, x, 1.8, 0, true, k.glow);
    }
  },
  lotus(k) {
    k.cyl("#cfd8da", 9, 6, 5, 0, 0, 0, 20);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const h = 13 + (i % 3) * 3.4;
      const g = new THREE.SphereGeometry(1, 10, 8).scale(3.4, h * 0.62, 1.3).rotateX(0.52).translate(0, h * 0.5 + 3, 8.4).rotateY(a);
      k.solid.push(paintGeometry(g, "#f0eeea"));
    }
    k.dome("#9fc8d8", 6, 0, 5, 0, 0.6, k.glass);
    k.ring("#a8e0ff", 10.5, 0.2, 0, 1, 0, true, k.glow);
  },
  // --- Tokyo ---
  redtower(k) {
    const [red, white] = ["#d8391f", "#eae6dd"];
    const H = 150;
    const at = (y: number) => 2 + 20 * (1 - y / H) ** 2.4;
    const levels = [0, 14, 28, 42, 56, 68, 80, 91, 101, 110, 118, 125, 131];
    for (let i = 1; i < levels.length; i++) {
      const [y0, y1] = [levels[i - 1], levels[i]];
      const [r0, r1] = [at(y0), at(y1)];
      const c = Math.floor(i / 2) % 2 ? white : red;
      const q = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      const thick = Math.max(0.5, 2.6 * (1 - y0 / H));
      q.forEach(([x, z], j) => {
        const [x2, z2] = q[(j + 1) % 4];
        k.bar(c, [x * r0, y0, z * r0], [x * r1, y1, z * r1], thick);
        k.bar(c, [x * r1, y1, z * r1], [x2 * r1, y1, z2 * r1], thick * 0.5);
        k.bar(c, [x * r0, y0, z * r0], [x2 * r1, y1, z2 * r1], thick * 0.36);
        k.bar(c, [x2 * r0, y0, z2 * r0], [x * r1, y1, z * r1], thick * 0.36);
      });
    }
    k.b(white, at(62) * 2 + 7, 7, at(62) * 2 + 7, 0, 60, 0);
    k.b("#ffe6b0", at(62) * 2 + 7.3, 2, at(62) * 2 + 7.3, 0, 63, 0, undefined, k.glow);
    k.b(white, 9, 5, 9, 0, 109, 0);
    k.b("#ffe6b0", 9.2, 1.6, 9.2, 0, 111, 0, undefined, k.glow);
    k.cyl(red, 0.5, 1.5, 34, 0, 131, 0, 8);
    k.cyl(white, 0.3, 0.6, 14, 0, 160, 0, 8);
    k.ball("#ff4a30", 0.9, 0, 175, 0, k.glow);
    k.tower("#d8d4ca", 18, 16, 18, 0, 0, 0, 1);
    for (const y of [20, 50, 90]) k.lamps.push({ at: [0, y, 0], color: "#ff7a3a" });
  },
  needle(k) {
    const c = "#c4d2dc";
    k.lathe(c, [[13, 0], [10, 30], [7.6, 80], [6, 140], [5.6, 200], [3, 236], [1.6, 262], [0.5, 290]], 0, 0, 0, 16);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.bar("#e6eef2", [Math.cos(a) * 15, 0, Math.sin(a) * 15], [Math.cos(a + 0.9) * 6.6, 140, Math.sin(a + 0.9) * 6.6], 0.7);
      k.bar("#e6eef2", [Math.cos(a) * 15, 0, Math.sin(a) * 15], [Math.cos(a - 0.9) * 6.6, 140, Math.sin(a - 0.9) * 6.6], 0.7);
    }
    k.lathe("#e9eef0", [[6, 0], [12, 5], [12.4, 10], [6, 13]], 0, 152, 0);
    k.lathe("#e9eef0", [[5, 0], [9, 4], [9.2, 7], [4, 10]], 0, 200, 0);
    for (const [r, y] of [[12.6, 159], [9.4, 205], [7, 120]]) k.ring("#8ad0ff", r, 0.35, 0, y, 0, true, k.glow);
    k.ball("#ffffff", 0.9, 0, 291, 0, k.glow);
    k.b("#c9ced2", 27, 6, 27, 0, 0, 0);
  },
  pagoda(k) {
    const [red, roof] = ["#b0331f", "#39424a"];
    k.b("#b8b2a6", 15, 1.5, 15, 0, 0, 0);
    let y = 1.5;
    for (let i = 0; i < 5; i++) {
      const w = 11 - i * 1.25;
      k.b(red, w, 3.6, w, 0, y, 0);
      k.b("#efe6d2", w + 0.1, 1.6, w * 0.55, 0, y + 0.8, 0);
      k.b("#efe6d2", w * 0.55, 1.6, w + 0.1, 0, y + 0.8, 0);
      k.b(roof, w + 6, 1.7, w + 6, 0, y + 3.6, 0, { topW: 0.55, topD: 0.55 });
      for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) k.bar(roof, [(sx * (w + 5)) / 2, y + 3.7, (sz * (w + 5)) / 2], [(sx * (w + 7)) / 2, y + 4.7, (sz * (w + 7)) / 2], 0.5);
      y += 5;
    }
    k.cyl("#d8a840", 0.2, 0.3, 9, 0, y, 0, 6);
    for (let i = 0; i < 6; i++) k.ring("#d8a840", 0.9 - i * 0.08, 0.12, 0, y + 1.5 + i, 0, true);
    k.b(red, 20, 5, 14, -26, 0, 14);
    k.b(roof, 25, 5, 19, -26, 5, 14, { topW: 0.6, topD: 0.1 });
    for (const x of [-8, 8]) {
      k.cyl(red, 0.85, 1.05, 12, x, 0, 40, 12);
      k.cyl("#22262a", 1.3, 1.3, 1, x, 0, 40, 12);
    }
    k.b(red, 19, 1.1, 1.1, 0, 8.6, 40);
    k.b(red, 23, 1.2, 1.5, 0, 11.6, 40);
    k.b("#22262a", 25, 0.8, 1.9, 0, 12.8, 40);
    k.b("#22262a", 1.6, 2.2, 0.6, 0, 9.6, 40);
    for (let i = 0; i < 4; i++) for (const x of [-5, 5]) k.ball("#ffb066", 0.6, x, 2.6, 10 + i * 7, k.glow, [1, 1.3, 1]);
    k.lamps.push({ at: [0, 8, 24], color: "#ff9a50" });
  },
  crossing(k) {
    k.lamps.push({ at: [0, 12, 0], color: "#cfe0ff" });
  },
  // --- Goa ---
  church(k) {
    const [w, blue] = ["#f6f3ea", "#5a86b8"];
    k.b(w, 20, 15, 34, 0, 0, 9);
    k.b("#a5472e", 23, 7, 36, 0, 15, 9, { topW: 0.05, topD: 0.98 });
    k.b(w, 14, 24, 4, 0, 0, -9);
    k.b(w, 12, 5, 3.6, 0, 24, -9, { topW: 0.2 });
    k.b(blue, 14.4, 0.6, 4.4, 0, 23.6, -9);
    k.b(w, 0.5, 3.4, 0.5, 0, 28.6, -9);
    k.b(w, 2, 0.5, 0.5, 0, 30.2, -9);
    for (const x of [-10, 10]) {
      k.b(w, 7, 23, 7, x, 0, -8);
      k.b(blue, 7.5, 0.6, 7.5, x, 14.6, -8);
      k.b(blue, 7.5, 0.6, 7.5, x, 23, -8);
      k.b("#2a3440", 3, 4, 7.1, x, 17, -8);
      k.b(w, 6, 4, 6, x, 23.6, -8);
      k.cone(w, 4.6, 6, x, 27.6, -8);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.cone(w, 0.6, 2.4, x + a * 2.8, 27.6, -8 + b * 2.8);
    }
    k.b("#4a3626", 3.4, 6, 0.3, 0, 1, -11.1);
    k.b("#ffe6b0", 2.8, 3.4, 0.3, 0, 12, -11.1, undefined, k.glow);
    // Stairs that cross back and forth up the front.
    for (let i = 0; i < 4; i++) {
      const wd = 24 - i * 3;
      k.b(w, wd, 0.9, 5, 0, i * 0.35, -14.5 + i * 0.9);
      k.b(blue, wd + 0.2, 0.2, 0.3, 0, i * 0.35 + 0.8, -17 + i * 0.9);
    }
    k.lamps.push({ at: [0, 9, -16], color: "#ffe0a8" });
  },
  fort(k) {
    const [red, white] = ["#a4583c", "#f0ece0"];
    k.b(red, 60, 6, 5, 0, -1.5, -26);
    for (const x of [-30, 30]) k.b(red, 5, 6, 44, x, -1.5, -6);
    for (let i = 0; i < 15; i++) k.b(red, 2.4, 1.4, 5.2, -28 + i * 4, 4.5, -26);
    for (const x of [-30, 30]) {
      for (let i = 0; i < 11; i++) k.b(red, 5.2, 1.4, 2.4, x, 4.5, -26 + i * 4);
      k.cyl(red, 4.6, 5.6, 9, x, -2, 16, 12);
      k.cyl(red, 4.6, 5.6, 9, x, -2, -27, 12);
    }
    k.cyl(white, 4, 5.4, 9, 0, 0, 0, 20);
    k.cyl("#c8372b", 3.5, 4, 6, 0, 9, 0, 20);
    k.cyl(white, 3.1, 3.5, 6, 0, 15, 0, 20);
    k.cyl("#4a4a48", 4.4, 4.4, 0.6, 0, 21, 0, 20);
    k.cyl("#fff0c0", 1.8, 1.8, 3, 0, 21.6, 0, 12, k.glow);
    k.dome("#c8372b", 2.8, 0, 24.6, 0, 0.8);
    const beam = new Kit();
    beam.b("#fff0c0", 0.5, 0.5, 26, 0, -0.2, 14, undefined, beam.glow);
    k.spin.push({ parts: beam, at: [0, 23, 0], axis: "y", speed: 0.9 });
    k.lamps.push({ at: [0, 22, 0], color: "#fff0c0" });
  },
  shacks(k) {
    for (const [x, z, c] of [[-24, 0, "#3f9ab0"], [-4, 2, "#e07a4a"], [17, -1, "#e8c84a"]] as const) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.b("#7a5a3a", 0.35, 4, 0.35, x + sx * 5.6, -0.3, z + sz * 4);
      k.b("#8a6a48", 12, 0.5, 9, x, 0, z);
      k.b(c, 11.6, 1.1, 0.3, x, 0.4, z + 4.2);
      k.b(c, 11.6, 3.2, 0.3, x, 0.4, z - 4.2);
      k.b("#a5894e", 14.6, 3.4, 11.6, x, 3.4, z, { topW: 0.55, topD: 0.08 });
      for (let i = -4; i <= 4; i++) k.ball("#ffd080", 0.16, x + i * 1.3, 3.3, z + 4.6, k.glow);
      k.lamps.push({ at: [x, 3.4, z + 4], color: "#ffb45a" });
    }
    for (let i = 0; i < 7; i++) {
      const x = -32 + i * 10;
      k.cyl("#e9e2d2", 0.06, 0.06, 2.6, x, 0, 13 + (i % 2) * 3, 5);
      k.solid.push(paintGeometry(new THREE.ConeGeometry(1.9, 0.7, 8).translate(x, 2.8, 13 + (i % 2) * 3), ["#e0503a", "#f0f0e4", "#2f8ac0"][i % 3]));
      k.b("#f2ead8", 0.8, 0.4, 2, x + 1.2, 0.1, 13 + (i % 2) * 3);
    }
    for (const [x, c] of [[-14, "#2f6fae"], [26, "#d8452f"]] as const) {
      k.b(c, 1.9, 1.1, 8, x, 0, 21, { topW: 1.25, topD: 1.1 });
      k.b("#f0ece0", 2.5, 0.2, 8.8, x, 1.1, 21);
    }
  },
  basilica(k) {
    const [red, pale] = ["#a35238", "#d9cdb6"];
    k.b(red, 24, 17, 50, 0, 0, 1);
    k.b("#8f3f2a", 27, 8, 51, 0, 17, 1, { topW: 0.05, topD: 0.98 });
    k.b(red, 24, 26, 3, 0, 0, -25);
    k.b(red, 13, 6, 2.6, 0, 26, -25, { topW: 0.3 });
    for (const x of [-12, -4.4, 4.4, 12]) k.b(pale, 1.3, 26, 3.4, x, 0, -25.2);
    for (const y of [8.6, 17, 25.6]) k.b(pale, 25.6, 0.8, 3.7, 0, y, -25.2);
    for (const x of [-8.2, 0, 8.2]) {
      k.b("#3a2a20", 3.6, 6.6, 0.4, x, 0.4, -26.6);
      k.ball("#ffe2a0", 1.4, x, 21, -26.4, k.glow, [1, 1, 0.15]);
      k.b("#2a3440", 2.4, 4.6, 0.4, x, 11, -26.6);
    }
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.b(red, 3, 13, 2, s * 13, 0, -16 + i * 8, { topW: 0.5 });
    k.lamps.push({ at: [0, 10, -30], color: "#ffd9a0" });
  },
  // --- Bali ---
  gate(k) {
    half(k, 9, 0, 1, 20, 9, 6);
    half(k, -9, 0, -1, 20, 9, 6);
    for (const s of [-1, 1]) {
      k.b("#8f8678", 18, 3, 1.6, s * 23, 0, 0);
      k.b("#a5563a", 18.4, 0.5, 2, s * 23, 3, 0);
    }
    for (let i = 0; i < 4; i++) k.b("#8a8478", 9 - i * 0.6, 0.35, 1.4, 0, i * 0.3, 2 - i * 1.2);
    meru(k, 0, -24, 1.4, 7, 13);
    k.b("#8a8478", 15, 1.4, 15, 0, 0, -24);
    for (const s of [-1, 1]) k.lamps.push({ at: [s * 5, 3, 5], color: "#ffb45a" });
  },
  lagoon(k) {
    k.b("#7a7468", 14, 1.6, 10, 0, -1, 0);
    meru(k, 0, 0, 0.6, 11, 10);
    for (const x of [-9, 9]) {
      k.b("#7a7468", 1.2, 2.2, 1.2, x, 0, 4);
      k.ball("#ffd080", 0.5, x, 2.8, 4, k.glow);
    }
  },
  terraces(k) {
    k.b("#7a7468", 7, 1, 6, 0, 0, 0);
    meru(k, 0, 0, 1, 3, 6.4);
    for (let i = 0; i < 5; i++) {
      const [x, z] = [Math.cos(i * 1.26) * 26, Math.sin(i * 1.26) * 26];
      k.b("#8a6a48", 0.16, 2.6, 0.16, x, 0, z);
      k.b("#d8452f", 1.4, 0.7, 0.05, x + 0.7, 1.9, z);
    }
  },
  stairs(k) {
    for (let i = 0; i < 4; i++) k.b(i % 2 ? "#8f8678" : "#7a7468", 54 - i * 5, 1.2, 40 - i * 7, 0, i * 0.6 - 0.6, -8 - i * 1.6);
    meru(k, 0, -16, 2.4, 11, 13);
    meru(k, -18, 2, 1.2, 7, 10);
    meru(k, 18, 2, 1.2, 5, 10);
    half(k, 7, 28, 1, 11, 5, 4);
    half(k, -7, 28, -1, 11, 5, 4);
    k.lamps.push({ at: [0, 4, 20], color: "#ffb45a" });
  },
  rock(k) {
    for (const [x, y, z, r] of [[0, -2, 0, 11], [6, -3, 5, 8], [-7, -3, 3, 8], [2, -3, -8, 8]]) k.solid.push(paintGeometry(new THREE.DodecahedronGeometry(r, 1).scale(1, 0.72, 1).translate(x, y, z), "#4f4a42"));
    k.b("#7a7468", 11, 2, 11, 0, 5, 0);
    meru(k, 0, 0, 6.6, 5, 9);
    meru(k, 6, 5, 3, 3, 4.6);
    for (let i = 0; i < 5; i++) k.ball("#4a7a34", 1.6, Math.cos(i * 1.3) * 7, 5, Math.sin(i * 1.3) * 7);
  },
  // --- Portugal ---
  redbridge(k) {
    const red = "#b8402c";
    const top = 84;
    for (const z of [-95, 95]) {
      for (const x of [-9.6, 9.6]) k.b(red, 3, top + 10, 5, x, -8, z);
      for (const y of [14, 34, 54, 74]) {
        k.b(red, 19, 2.4, 3.4, 0, y, z);
        if (y > 70) continue;
        k.bar(red, [-9, y + 2, z], [9, y + 20, z], 1);
        k.bar(red, [9, y + 2, z], [-9, y + 20, z], 1);
      }
      k.b(red, 23, 3, 6, 0, top, z);
      k.b("#b9b2a4", 34, 6, 20, 0, SEA - 3, z);
      k.lamps.push({ at: [0, 13, z], color: "#ffd0a0" });
      k.ball("#ff4030", 0.8, 0, top + 4, z, k.glow);
    }
    for (const x of [-9.6, 9.6]) {
      const y = (z: number) => {
        const a = Math.abs(z);
        return a <= 95 ? 7 + (top - 5) * (a / 95) ** 2 : top + 2 - ((a - 95) / 140) * (top + 1);
      };
      for (let z = -235; z < 235; z += 10) {
        k.bar(red, [x, y(z), z], [x, y(z + 10), z + 10], 0.75);
        if (Math.abs(z) < 215 && Math.abs(Math.abs(z) - 95) > 4) k.b(red, 0.2, Math.max(0.2, y(z) - 1), 0.2, x, 1, z);
      }
      k.b(red, 0.7, 1, 400, x * 0.93, -2.6, 0);
      for (let z = -190; z < 190; z += 12) k.bar(red, [x * 0.93, -2.4, z], [x * 0.93, -0.6, z + 6], 0.4);
    }
  },
  castle(k, l) {
    const stone = "#c2a878";
    for (const [i, [x, z, w, d]] of l.solid.entries()) {
      const tower = i >= 4;
      const h = tower ? 19 : 11;
      k.b(stone, w, h + 6, d, x, -6, z);
      const step = 2.6;
      for (let u = -w / 2 + 0.7; u < w / 2; u += step) for (const s of [-1, 1]) k.b(stone, 1.3, 1.5, 0.8, x + u, h, z + s * (d / 2 - 0.4));
      for (let u = -d / 2 + 0.7; u < d / 2; u += step) for (const s of [-1, 1]) k.b(stone, 0.8, 1.5, 1.3, x + s * (w / 2 - 0.4), h, z + u);
    }
    k.b("#3a2e22", 5, 7, 5.4, 0, 0, 30);
    k.b(stone, 14, 24, 14, -8, -3, -8);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      k.b(stone, 1.6, 1.8, 1, -14 + i * 3, 21, -8 + s * 6.4);
      k.b(stone, 1, 1.8, 1.6, -8 + s * 6.4, 21, -14 + i * 3);
    }
    k.b("#8a8478", 0.2, 9, 0.2, -8, 21, -8);
    k.b("#c8372b", 4, 2.4, 0.08, -6, 27, -8);
    for (const [x, z] of [[20, 32], [-20, 32], [0, -34]]) k.lamps.push({ at: [x, 4, z], color: "#ffc070" });
  },
  arch(k) {
    const stone = "#e2dac8";
    for (const x of [-14, 14]) {
      k.b(stone, 11, 20, 9, x, 0, 0);
      for (const s of [-1, 1]) for (const u of [-3.6, 3.6]) k.cyl("#efe9da", 0.8, 0.95, 16, x + u, 2, s * 5, 10);
      k.b(stone, 12.4, 1.4, 11.4, x, 18.6, 0);
    }
    const shape = new THREE.Shape();
    shape.moveTo(-8.6, 9);
    shape.absarc(0, 9.6, 8.55, Math.PI, 0, true);
    shape.lineTo(8.6, 20);
    shape.lineTo(-8.6, 20);
    k.solid.push(paintGeometry(new THREE.ExtrudeGeometry(shape, { depth: 9, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -4.5), stone));
    k.b(stone, 38, 6, 9.6, 0, 20, 0);
    k.b("#efe9da", 40, 1, 11, 0, 25.6, 0);
    k.b(stone, 14, 4, 7, 0, 26.6, 0);
    for (const x of [-3.4, 0, 3.4]) {
      k.b("#efe9da", 1.6, x ? 3.4 : 5, 1.5, x, 30.6, 0, { topW: 0.6, topD: 0.6 });
      k.ball("#efe9da", 0.7, x, x ? 34.6 : 36.2, 0);
    }
    k.lamps.push({ at: [0, 8, 0], color: "#ffd8a0" });
  },
  rivertower(k) {
    const stone = "#e4dcc6";
    k.b(stone, 15, 8, 15, 0, -5, 0);
    k.b(stone, 11, 24, 11, 0, 3, 0);
    k.b("#efe8d6", 12.6, 1, 12.6, 0, 17, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      k.cyl(stone, 1.4, 0.8, 4, x * 7, 2, z * 7, 10);
      k.dome(stone, 1.6, x * 7, 6, z * 7, 1.2);
      k.cyl(stone, 1.2, 0.7, 4, x * 5.4, 25, z * 5.4, 10);
      k.dome(stone, 1.4, x * 5.4, 29, z * 5.4, 1.2);
    }
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      k.b(stone, 1.2, 1.5, 0.7, -4.6 + i * 2.3, 27, s * 5.2);
      k.b(stone, 0.7, 1.5, 1.2, s * 5.2, 27, -4.6 + i * 2.3);
    }
    k.b("#2a3440", 11.2, 3, 2, 0, 12, 0);
    k.b("#2a3440", 2, 3, 11.2, 0, 12, 0);
  },
  statue(k) {
    const c = "#d2ccbe";
    for (const x of [-5.6, 5.6]) for (const z of [-5.6, 5.6]) k.b(c, 4.2, 48, 4.2, x, 0, z, { topW: 0.72, topD: 0.72 });
    k.b(c, 16, 5, 16, 0, 0, 0);
    k.b(c, 15, 5, 15, 0, 45, 0);
    k.b(c, 8, 3, 8, 0, 50, 0);
    k.b("#e6e1d6", 6, 19, 5, 0, 53, 0, { topW: 0.62, topD: 0.7 });
    k.b("#e6e1d6", 27, 2.7, 2.8, 0, 66, 0);
    k.ball("#e6e1d6", 1.9, 0, 75, 0, k.solid, [1, 1.25, 1]);
    k.lamps.push({ at: [0, 40, 10], color: "#fff0d0" });
  },
};

export function buildLandmarks(city: City, style: StyleDef, details: Details, facades: THREE.Material[]) {
  const group = new THREE.Group();
  const movers: Mover[] = [];
  const lights: GlowLight[] = [];
  const solid = surface(style, { map: concreteTexture(style, "#eeeae2", 17), vertexColors: true, roughness: 0.82, side: THREE.DoubleSide, relief: { id: "concrete", details, reach: 60, strength: 0.7 } });
  const glass = surface(style, { vertexColors: true, roughness: 0.12, metalness: 0.5 });
  const shine = style.id === "neon" ? 2.1 : style.flat ? 1 : 1.05;
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(shine, shine, shine) });
  const fill = (k: Kit, to: THREE.Object3D) => {
    for (const [parts, mat] of [[k.solid, solid], [k.glass, glass], [k.glow, glow]] as const) {
      if (!parts.length) continue;
      const mesh = new THREE.Mesh(merge(parts), mat);
      parts.forEach((p) => p.dispose());
      mesh.castShadow = mat !== glow;
      mesh.receiveShadow = mat === solid;
      to.add(mesh);
    }
  };
  for (const l of city.def.landmarks) {
    const make = BUILD[l.id];
    if (!make) continue;
    const k = new Kit();
    make(k, l, city);
    const g = new THREE.Group();
    // Bridges and piers start at street level, not on the river bed.
    g.position.set(l.x, city.def.water(l.x, l.z) > -4 && city.def.beach ? Math.max(city.heightAt(l.x, l.z), SEA + 0.6) : city.heightAt(l.x, l.z), l.z);
    g.rotation.y = (l.turn * Math.PI) / 180;
    group.add(g);
    fill(k, g);
    for (const [kind, list] of Object.entries(Object.groupBy(k.towers, (t) => t.kind))) {
      const m = new Mass();
      for (const t of list!) windows(m, t);
      const mesh = new THREE.Mesh(m.build(), facades[Number(kind)]);
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
    }
    for (const s of k.spin) {
      const at = new THREE.Group();
      at.position.set(...s.at);
      fill(s.parts, at);
      at.traverse((o) => (o.userData.moves = true));
      g.add(at);
      movers.push((time) => (at.rotation[s.axis] = time * s.speed));
    }
    g.updateMatrixWorld();
    for (const { at, color } of k.lamps) {
      const p = new THREE.Vector3(...at).applyMatrix4(g.matrixWorld);
      lights.push({ x: p.x, y: p.y, z: p.z, color: new THREE.Color(color) });
    }
  }
  return { group, movers, lights };
}

function windows(m: Mass, t: Kit["towers"][number]) {
  const c = new THREE.Color(t.tint);
  const q: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  const v = Math.max(1, Math.round((t.y1 - t.y0) / 3.4)) / FACADE_FLOORS;
  const low = (i: number): V3 => [t.x + (q[i % 4][0] * t.w) / 2, t.y0, t.z + (q[i % 4][1] * t.d) / 2];
  const high = (i: number): V3 => [t.x + t.lean + (q[i % 4][0] * t.w * t.topW) / 2, t.y1, t.z + (q[i % 4][1] * t.d * t.topD) / 2];
  for (let i = 0; i < 4; i++) {
    const n = Math.max(1, Math.round((i % 2 ? t.d : t.w) / 3.3)) / FACADE_BAYS;
    const k = i % 2 ? t.topD : t.topW;
    const pad = (n * (1 - k)) / 2;
    m.quad(low(i), low(i + 1), high(i + 1), high(i), c, [[0, 0], [n, 0], [n - pad, v], [pad, v]]);
  }
  m.quad(high(0), high(1), high(2), high(3), c.multiplyScalar(0.7), [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]]);
}
