import * as THREE from "three";
import type { Damage, Dent } from "../sim/damage";
import type { CarView } from "./carMesh";

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

interface Soup {
  pos: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  color: Float32Array;
}

/**
 * Cut long triangles until no edge is over `most` metres, so metal can bend.
 * Only the edge's own length decides, so neighbours are cut alike and no
 * cracks open between them.
 */
export function refine(g: THREE.BufferGeometry, most: number): Soup {
  const flat = g.index ? g.toNonIndexed() : g;
  const names = ["position", "normal", "uv", "color"] as const;
  const sizes = [3, 3, 2, 3];
  const from = names.map((n) => flat.attributes[n]?.array as Float32Array | undefined);
  const width = 11;
  const count = flat.attributes.position.count;
  const vert = (i: number) => {
    const v = new Array<number>(width);
    let o = 0;
    names.forEach((n, k) => {
      for (let c = 0; c < sizes[k]; c++) v[o++] = from[k]?.[i * sizes[k] + c] ?? (n === "color" ? 1 : 0);
    });
    return v;
  };
  const out: number[][] = [];
  const stack: [number[], number[], number[], number][] = [];
  const len = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let i = 0; i < count; i += 3) {
    stack.push([vert(i), vert(i + 1), vert(i + 2), 0]);
    while (stack.length) {
      const [a, b, c, deep] = stack.pop()!;
      const [ab, bc, ca] = [len(a, b), len(b, c), len(c, a)];
      const worst = Math.max(ab, bc, ca);
      if (worst <= most || deep > 9) {
        out.push(a, b, c);
        continue;
      }
      const mid = (p: number[], q: number[]) => p.map((v, k) => (v + q[k]) / 2);
      if (worst === ab) {
        const m = mid(a, b);
        stack.push([a, m, c, deep + 1], [m, b, c, deep + 1]);
      } else if (worst === bc) {
        const m = mid(b, c);
        stack.push([a, b, m, deep + 1], [a, m, c, deep + 1]);
      } else {
        const m = mid(c, a);
        stack.push([a, b, m, deep + 1], [m, b, c, deep + 1]);
      }
    }
  }
  if (flat !== g) flat.dispose();
  const n = out.length;
  const soup: Soup = { pos: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2), color: new Float32Array(n * 3) };
  out.forEach((v, i) => {
    soup.pos.set(v.slice(0, 3), i * 3);
    soup.normal.set(v.slice(3, 6), i * 3);
    soup.uv.set(v.slice(6, 8), i * 2);
    soup.color.set(v.slice(8, 11), i * 3);
  });
  return soup;
}

/**
 * Push metal in round each dent and mark how badly it is scraped. Runs in the
 * middle of a race over thousands of points, so it makes no garbage.
 */
export function bend(base: Soup, to: Soup, dents: readonly Dent[], scratch: boolean) {
  const from = base.pos;
  const p = to.pos;
  const nor = to.normal;
  const n = from.length / 3;
  const moved = new Uint8Array(n);
  for (let i = 0, o = 0; i < n; i++, o += 3) {
    const x = from[o];
    const y = from[o + 1];
    const z = from[o + 2];
    let ox = 0;
    let oy = 0;
    let oz = 0;
    let scar = 0;
    for (let k = 0; k < dents.length; k++) {
      const d = dents[k];
      const r = 0.42 + d.depth * 2.2;
      const dz = z - d.z;
      const dx = x - d.x;
      if (dz > r || dz < -r || dx > r || dx < -r) continue;
      const dy = (y - d.y) * 0.75;
      const far = (dx * dx + dy * dy + dz * dz) / (r * r);
      if (far >= 1) continue;
      const fall = (1 - far) * (1 - far);
      // The same spot always crumples the same way, so seams stay shut.
      const push = d.depth * fall * (0.86 + 0.26 * Math.sin(x * 11 + z * 4) * Math.sin(y * 13 + x * 3) + 0.14 * Math.sin(z * 15 + y * 5));
      ox += d.nx * push;
      oz += d.nz * push;
      oy += push * 0.2 * (Math.sin(z * 9 + x * 7) - 0.4);
      scar = Math.max(scar, fall * Math.min(1, 0.45 + d.depth * 5));
    }
    const size = Math.sqrt(ox * ox + oz * oz);
    const cap = size > 0.34 ? 0.34 / size : 1;
    p[o] = x + ox * cap;
    p[o + 1] = y + oy;
    p[o + 2] = z + oz * cap;
    if (size > 0.004) moved[i] = 1;
    const shade = scratch ? 1 - scar * 0.85 : 1;
    to.color[o] = base.color[o] * shade;
    to.color[o + 1] = base.color[o + 1] * shade;
    to.color[o + 2] = base.color[o + 2] * shade;
  }
  // Creased metal is faceted. Untouched panels keep their smooth normals.
  nor.set(base.normal);
  for (let i = 0; i < n; i += 3) {
    if (!moved[i] && !moved[i + 1] && !moved[i + 2]) continue;
    const o = i * 3;
    const ux = p[o + 3] - p[o];
    const uy = p[o + 4] - p[o + 1];
    const uz = p[o + 5] - p[o + 2];
    const vx = p[o + 6] - p[o];
    const vy = p[o + 7] - p[o + 1];
    const vz = p[o + 8] - p[o + 2];
    const a = uy * vz - uz * vy;
    const b = uz * vx - ux * vz;
    const c = ux * vy - uy * vx;
    const l = Math.sqrt(a * a + b * b + c * c);
    if (l < 1e-9) continue;
    for (let q = o; q < o + 9; q += 3) {
      // Half way to faceted keeps a crease without looking like paper.
      const nx = nor[q] + a / l;
      const ny = nor[q + 1] + b / l;
      const nz = nor[q + 2] + c / l;
      const m = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nor[q] = nx / m;
      nor[q + 1] = ny / m;
      nor[q + 2] = nz / m;
    }
  }
}

/** Refined panels, shared by every car of a kind. */
const refined = new WeakMap<THREE.BufferGeometry, Map<number, Soup>>();
function refineOnce(g: THREE.BufferGeometry, most: number) {
  let by = refined.get(g);
  if (!by) refined.set(g, (by = new Map()));
  let s = by.get(most);
  if (!s) by.set(most, (s = refine(g, most)));
  return s;
}

interface Panel {
  mesh: THREE.Mesh;
  part: string | undefined;
  was: THREE.BufferGeometry;
  base: Soup;
  now: Soup;
}

interface Loose {
  hinge: THREE.Group;
  /** Which way it hangs. */
  side: number;
  drop: number;
  /** Set once it has come off: where it is flying. */
  off: { v: THREE.Vector3; axis: THREE.Vector3; spin: number; life: number; floor: number } | null;
}

const turn = new THREE.Quaternion();

/** Bends one car to match its damage record. Nothing is made until the first hit. */
export class DentedCar {
  private panels: Panel[] | null = null;
  private seen = 0;
  private wait = 0;
  private readonly loose: { front: Loose | null; rear: Loose | null } = { front: null, rear: null };

  constructor(
    private readonly view: CarView,
    readonly damage: Damage,
    private readonly fineness: number,
  ) {
    // The slow part is done here, while the grid is loading, not mid-crash.
    for (const o of this.parts()) refineOnce(o.geometry, this.finenessOf(o));
  }

  private parts() {
    return this.view.body.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && !!o.geometry.attributes.position?.count);
  }

  /** Small dark parts only have to follow the paint, so they are cut less finely. */
  private finenessOf(o: THREE.Mesh) {
    return o.userData.part === "paint" ? this.fineness : Math.max(0.3, this.fineness);
  }

  update(dt: number, speed: number, time: number, vx = 0, vz = 0) {
    this.wait -= dt;
    if (this.damage.version !== this.seen && this.wait <= 0) {
      // A long scrape reports many hits. A few rebuilds a second is plenty.
      this.wait = 0.12;
      this.seen = this.damage.version;
      this.rebuild();
    }
    for (const end of ["front", "rear"] as const) {
      const l = this.loose[end];
      if (!l) continue;
      if (!l.off && this.damage.bumpers[end] === "gone") this.tear(l, end, vx, vz);
      if (l.off) {
        this.fly(l, dt);
        continue;
      }
      l.drop = Math.min(1, l.drop + dt * 3);
      const shake = Math.min(1, speed / 30) * (Math.sin(time * 31) * 0.5 + Math.sin(time * 47 + 1) * 0.5);
      l.hinge.rotation.z = l.side * (0.13 * l.drop + 0.025 * shake);
      l.hinge.rotation.y = l.side * (end === "front" ? -1 : 1) * (0.07 * l.drop + 0.02 * shake);
    }
  }

  private start() {
    this.panels = [];
    for (const o of this.parts()) {
      const part = o.userData.part as string | undefined;
      const base = refineOnce(o.geometry, this.finenessOf(o));
      const now: Soup = { pos: base.pos.slice(), normal: base.normal.slice(), uv: base.uv, color: base.color.slice() };
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(now.pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(now.normal, 3));
      g.setAttribute("uv", new THREE.BufferAttribute(now.uv, 2));
      g.setAttribute("color", new THREE.BufferAttribute(now.color, 3));
      this.panels.push({ mesh: o, part, was: o.geometry, base, now });
      o.geometry = g;
    }
  }

  private rebuild() {
    if (!this.panels) this.start();
    const { dents, broken, bumpers } = this.damage;
    for (const p of this.panels!) {
      bend(p.base, p.now, dents, p.part === "paint" || p.part === "stripe");
      if (p.part === "head" || p.part === "tail") this.breakLamps(p, broken);
      const a = p.mesh.geometry.attributes;
      a.position.needsUpdate = a.normal.needsUpdate = a.color.needsUpdate = true;
      p.mesh.geometry.computeBoundingSphere();
    }
    // Pop-up lamps hang off their own hinge.
    if (this.view.popup && (broken.frontLeft || broken.frontRight)) this.view.popup.at.rotation.z = broken.frontLeft ? 0.06 : -0.06;
    for (const end of ["front", "rear"] as const) {
      if (bumpers[end] !== "fixed") this.hang(end);
    }
  }

  private breakLamps(p: Panel, broken: Damage["broken"]) {
    const end = p.part === "head" ? "front" : "rear";
    const n = p.base.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const x = p.base.pos[i * 3];
      if (!(x >= 0 ? broken[`${end}Left`] : broken[`${end}Right`])) continue;
      // Dead glass, with a few pale cracks.
      const v = hash(Math.floor(i / 3), 7, end === "front" ? 1 : 2) > 0.7 ? 0.09 : 0.012;
      p.now.color.fill(v, i * 3, i * 3 + 3);
    }
  }

  /** Move the low corner panels onto a hinge at one side, so they sag. */
  private hang(end: "front" | "rear") {
    const [halfL, halfW] = this.view.half;
    const dir = end === "front" ? 1 : -1;
    const test = (p: Panel, i: number) => {
      const z = ((p.base.pos[i * 3 + 2] + p.base.pos[i * 3 + 5] + p.base.pos[i * 3 + 8]) / 3) * dir;
      const y = (p.base.pos[i * 3 + 1] + p.base.pos[i * 3 + 4] + p.base.pos[i * 3 + 7]) / 3;
      return z > halfL - 0.3 && y < 0.5;
    };
    let l = this.loose[end];
    const first = !l;
    // Once off it keeps its shape. Only the hole it left still has to be drawn.
    const flying = !!l?.off;
    if (!l) {
      const z = this.damage.zones;
      const side = z.left > z.right ? 1 : -1;
      const hinge = new THREE.Group();
      hinge.position.set(-side * halfW * 0.8, 0.46, dir * (halfL - 0.25));
      this.view.body.add(hinge);
      l = this.loose[end] = { hinge, side: -side, drop: 0, off: null };
    }
    const at = l.hinge.position;
    let slot = 0;
    for (const p of this.panels!) {
      if (p.part !== "paint" && p.part !== "trim") continue;
      const picked: number[] = [];
      const n = p.base.pos.length / 3;
      for (let i = 0; i < n; i += 3) if (test(p, i)) picked.push(i);
      if (!picked.length) continue;
      let mesh = l.hinge.children[slot++] as THREE.Mesh | undefined;
      if (flying && !mesh) continue;
      if (first || !mesh) {
        const g = new THREE.BufferGeometry();
        const size = picked.length * 3;
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(size * 3), 3));
        g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(size * 3), 3));
        g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(size * 2), 2));
        g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(size * 3), 3));
        mesh = new THREE.Mesh(g, p.mesh.material);
        mesh.castShadow = p.mesh.castShadow;
        l.hinge.add(mesh);
      }
      const a = flying ? null : mesh.geometry.attributes;
      picked.forEach((i, k) => {
        for (let v = 0; a && v < 3; v++) {
          const s = (i + v) * 3;
          const t = (k * 3 + v) * 3;
          const src = p.now;
          (a.position.array as Float32Array).set([src.pos[s] - at.x, src.pos[s + 1] - at.y, src.pos[s + 2] - at.z], t);
          for (let c = 0; c < 3; c++) {
            (a.normal.array as Float32Array)[t + c] = src.normal[s + c];
            (a.color.array as Float32Array)[t + c] = src.color[s + c];
          }
        }
        // Pull the original back inside and darken it: the bare beam behind.
        for (let v = 0; v < 3; v++) {
          const s = (i + v) * 3;
          p.now.pos[s] *= 0.93;
          p.now.pos[s + 2] -= dir * 0.09;
          p.now.color.fill(0.04, s, s + 3);
        }
      });
      if (!a) continue;
      a.position.needsUpdate = a.normal.needsUpdate = a.color.needsUpdate = true;
      mesh.geometry.computeBoundingSphere();
    }
  }

  /** Let go of a bumper: it leaves the car and tumbles down the road. */
  private tear(l: Loose, end: "front" | "rear", vx: number, vz: number) {
    const world = this.view.root.parent;
    if (!world) return;
    // Keeps its place and turn while changing owner.
    world.attach(l.hinge);
    const dir = end === "front" ? 1 : -1;
    const speed = Math.hypot(vx, vz);
    // The torn panels drag black flaps of floor along. In the air it is a clean bar instead.
    const halfW = this.view.half[1];
    const paint = this.panels?.find((p) => p.part === "paint");
    if (paint) {
      for (const m of l.hinge.children) m.visible = false;
      const bar = new THREE.Mesh(bumperBar(halfW * 0.94, dir), paint.mesh.material);
      bar.castShadow = paint.mesh.castShadow;
      l.hinge.add(bar);
      // Tumble about its middle, not about the corner it hung from.
      l.hinge.position.add(turnAt.set(-l.side * halfW * 0.8, -0.1, dir * 0.15).applyQuaternion(l.hinge.quaternion));
    }
    l.off = {
      v: new THREE.Vector3(vx * 0.55 + l.side * 1.5, 3 + speed * 0.07, vz * 0.55),
      axis: new THREE.Vector3(vz + 0.1, l.side * speed * 0.5, -vx).normalize(),
      spin: dir * (4 + speed * 0.12),
      life: 7,
      floor: this.view.root.position.y + 0.12,
    };
  }

  private fly(l: Loose, dt: number) {
    const o = l.off!;
    if (o.life <= 0) return;
    o.life -= dt;
    const { position, quaternion } = l.hinge;
    o.v.y -= 14 * dt;
    position.addScaledVector(o.v, dt);
    if (position.y < o.floor) {
      position.y = o.floor;
      o.v.set(o.v.x * 0.72, Math.abs(o.v.y) > 1 ? Math.abs(o.v.y) * 0.35 : 0, o.v.z * 0.72);
      o.spin *= 0.6;
    }
    quaternion.premultiply(turn.setFromAxisAngle(o.axis, o.spin * dt));
    l.hinge.scale.setScalar(Math.max(0.001, Math.min(1, o.life)));
    l.hinge.visible = o.life > 0;
  }

  dispose() {
    for (const p of this.panels ?? []) {
      p.mesh.geometry.dispose();
      p.mesh.geometry = p.was;
    }
    for (const l of [this.loose.front, this.loose.rear]) {
      if (!l) continue;
      l.hinge.children.forEach((m) => (m as THREE.Mesh).geometry.dispose());
      l.hinge.removeFromParent();
    }
    if (this.view.popup) this.view.popup.at.rotation.z = 0;
    this.panels = null;
  }
}

const turnAt = new THREE.Vector3();

/** A loose bumper: a shallow bow of painted plastic, dark on the inside. */
export function bumperBar(half: number, dir: number) {
  const g = new THREE.BoxGeometry(half * 2, 0.24, 0.05, 14, 2, 1);
  const p = g.attributes.position;
  const color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.abs(p.getX(i)) / half;
    const outside = p.getZ(i) * dir > 0;
    // Corners wrap round the car, and top and bottom edges roll inward.
    const roll = Math.abs(p.getY(i)) > 0.1 ? 0.035 : 0;
    p.setZ(i, p.getZ(i) - dir * (0.05 * t * t + 1.5 * Math.max(0, t - 0.8) ** 1.5 + roll));
    color.fill(outside ? 1 : 0.16, i * 3, i * 3 + 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}
