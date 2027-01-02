import * as THREE from "three";

/** One repeated thing standing somewhere. */
export interface Item {
  x: number;
  y: number;
  z: number;
  turn: number;
  /** Height, or plain scale. */
  h: number;
}
export interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  cast?: boolean;
  receive?: boolean;
  /** Matrix for one item. Plain position, turn and scale when left out. */
  pose?: (item: Item, m: THREE.Matrix4) => void;
}

const CELL = 64;
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function pose(out: THREE.Matrix4, x: number, y: number, z: number, turn: number, sx: number, sy: number) {
  return out.compose(p.set(x, y, z), q.setFromAxisAngle(UP, turn), s.set(sx, sy, sx));
}

/**
 * Thousands of trees or lamps in a fixed number of draw calls: only the ones
 * near the camera and in front of it are handed to the graphics card.
 */
export class Scatter {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[];
  private readonly mats: Float32Array[];
  private readonly cells = new Map<number, number[]>();
  private readonly gone = new Set<number>();
  private readonly loose: { m: THREE.Matrix4; v: THREE.Vector3; axis: THREE.Vector3; spin: number; life: number; from: THREE.Vector3; turn: THREE.Quaternion }[] = [];
  private readonly room: number;
  private count = 0;

  constructor(
    private readonly items: Item[],
    parts: Part[],
    /** Drawn this much further than the tier says. */
    private readonly far = 1,
    most = 1400,
  ) {
    this.room = Math.min(items.length, most) + LOOSE;
    items.forEach((it, i) => {
      const k = key(Math.floor(it.x / CELL), Math.floor(it.z / CELL));
      const l = this.cells.get(k);
      if (l) l.push(i);
      else this.cells.set(k, [i]);
    });
    this.mats = parts.map((part) => {
      const out = new Float32Array(items.length * 16);
      items.forEach((it, i) => {
        if (part.pose) part.pose(it, m);
        else pose(m, it.x, it.y, it.z, it.turn, it.h, it.h);
        m.toArray(out, i * 16);
      });
      return out;
    });
    this.meshes = parts.map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, this.room);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = part.cast ?? false;
      mesh.receiveShadow = part.receive ?? false;
      mesh.matrixAutoUpdate = false;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    });
  }

  /** Pick what to draw. */
  update(cam: THREE.Vector3, fx: number, fz: number, props: number) {
    const reach = props * this.far;
    let n = 0;
    const last = this.room - LOOSE;
    const c0 = Math.floor((cam.x - reach) / CELL);
    const c1 = Math.floor((cam.x + reach) / CELL);
    const r0 = Math.floor((cam.z - reach) / CELL);
    const r1 = Math.floor((cam.z + reach) / CELL);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const list = this.cells.get(key(c, r));
        if (!list) continue;
        const dx = (c + 0.5) * CELL - cam.x;
        const dz = (r + 0.5) * CELL - cam.z;
        const ahead = dx * fx + dz * fz;
        // Far to the side or behind, past where its shadow could reach.
        if (ahead < -90 || Math.abs(dx * fz - dz * fx) > Math.max(0, ahead) * 1.25 + 110) continue;
        for (const i of list) {
          if (n >= last) break;
          const it = this.items[i];
          const d = Math.hypot(it.x - cam.x, it.z - cam.z);
          if (d > reach || this.gone.has(i)) continue;
          // Grow in at the edge instead of popping.
          const k = Math.min(1, (reach - d) / 26);
          for (let j = 0; j < this.meshes.length; j++) {
            const to = this.meshes[j].instanceMatrix.array as Float32Array;
            const from = this.mats[j];
            const a = i * 16;
            const b = n * 16;
            for (let e = 0; e < 12; e++) to[b + e] = from[a + e] * k;
            to[b + 12] = from[a + 12];
            to[b + 13] = it.y + (from[a + 13] - it.y) * k;
            to[b + 14] = from[a + 14];
            to[b + 15] = 1;
          }
          n++;
        }
      }
    }
    this.count = n;
    this.send();
  }

  /** Knock over whatever stands within `r` of a spot. Returns where, or null. */
  knock(x: number, z: number, r: number, vx: number, vz: number): Item | null {
    const list = this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return null;
    for (const i of list) {
      const it = this.items[i];
      if (this.gone.has(i) || (it.x - x) ** 2 + (it.z - z) ** 2 > r * r) continue;
      this.gone.add(i);
      if (this.loose.length >= LOOSE) this.loose.shift();
      const speed = Math.hypot(vx, vz);
      this.loose.push({
        m: pose(new THREE.Matrix4(), it.x, it.y, it.z, it.turn, it.h, it.h),
        from: new THREE.Vector3(it.x, it.y + 0.2, it.z),
        turn: new THREE.Quaternion().setFromAxisAngle(UP, it.turn),
        v: new THREE.Vector3(vx * 0.9, 2.5 + speed * 0.14, vz * 0.9),
        axis: new THREE.Vector3(vz, (speed * ((i % 5) - 2)) / 6, -vx).normalize(),
        spin: 2 + speed * 0.16,
        life: 5,
      });
      return it;
    }
    return null;
  }

  /** Move what has been knocked over. */
  tumble(dt: number, ground: (x: number, z: number) => number) {
    if (!this.loose.length) return;
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const l = this.loose[i];
      l.life -= dt;
      if (l.life <= 0) {
        this.loose.splice(i, 1);
        continue;
      }
      l.v.y -= 16 * dt;
      l.from.addScaledVector(l.v, dt);
      const floor = ground(l.from.x, l.from.z) + 0.25;
      if (l.from.y < floor) {
        l.from.y = floor;
        l.v.y = Math.abs(l.v.y) * 0.3;
        l.v.x *= 0.6;
        l.v.z *= 0.6;
        l.spin *= 0.55;
      }
      l.turn.premultiply(q.setFromAxisAngle(l.axis, l.spin * dt));
      const k = Math.min(1, l.life);
      l.m.compose(l.from, l.turn, s.set(k, k, k));
    }
    this.send();
  }

  private send() {
    this.loose.forEach((l, i) => {
      for (const mesh of this.meshes) l.m.toArray(mesh.instanceMatrix.array, (this.count + i) * 16);
    });
    const n = this.count + this.loose.length;
    for (const mesh of this.meshes) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, n * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  reset() {
    this.gone.clear();
    this.loose.length = 0;
  }
}
const LOOSE = 10;
const key = (c: number, r: number) => (c + 500) * 1000 + r + 500;
