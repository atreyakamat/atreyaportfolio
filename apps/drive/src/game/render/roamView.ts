import * as THREE from "three";
import type { Marker, RoamWorld } from "../sim/roam";
import { box, merge, paintGeometry } from "./geo";
import type { StyleDef } from "./styles";

const COLORS: Record<string, string> = { race: "#ff5a3a", trial: "#4ad8ff", pursuit: "#5a7aff", job: "#7dff8a", goal: "#ffc21a", camera: "#ffffff", card: "#ffe08a" };
const GATES = 6;
const CARDS = 5;
const POLES = 3;
const ARROWS = 22;

/** Rings to drive into, postcards, speed cameras, and arrows along the route. */
export class RoamView {
  readonly root = new THREE.Group();
  private readonly gates: { at: THREE.Group; mat: THREE.MeshBasicMaterial; beam: THREE.MeshBasicMaterial }[] = [];
  private readonly cards: THREE.Mesh[] = [];
  private readonly poles: THREE.Mesh[] = [];
  private readonly arrows: THREE.InstancedMesh;
  private readonly near: { d: number; m: Marker }[] = [];

  constructor(style: StyleDef) {
    const bright = style.id === "neon" ? 1.8 : 1.15;
    // Colour fades upward through vertex colours, so no texture is needed.
    const fade = (g: THREE.BufferGeometry, h: number, low: number) => {
      const p = g.attributes.position;
      const c = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) c.set([1, 1, 1, low * (1 - p.getY(i) / h) ** 1.4], i * 4);
      g.setAttribute("color", new THREE.BufferAttribute(c, 4));
      return g;
    };
    const ring = fade(new THREE.CylinderGeometry(8, 8, 2.6, 40, 1, true).translate(0, 1.3, 0), 2.6, 0.42);
    const pillar = fade(new THREE.CylinderGeometry(0.9, 0.9, 70, 10, 1, true).translate(0, 35, 0), 70, 0.5);
    for (let i = 0; i < GATES; i++) {
      const at = new THREE.Group();
      const opts = { vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false };
      const mat = new THREE.MeshBasicMaterial(opts);
      const beam = new THREE.MeshBasicMaterial(opts);
      const a = new THREE.Mesh(ring, mat);
      const b = new THREE.Mesh(pillar, beam);
      a.renderOrder = b.renderOrder = 6;
      at.add(a, b);
      this.gates.push({ at, mat, beam });
      this.root.add(at);
    }
    const card = merge([
      paintGeometry(box(1.7, 1.15, 0.06, 0, 0, 0), "#fff6dc"),
      paintGeometry(box(1.5, 0.5, 0.08, 0, 0.2, 0), "#3fa8d8"),
      paintGeometry(box(1.5, 0.42, 0.08, 0, -0.26, 0), "#e8a23a"),
      paintGeometry(box(0.3, 0.3, 0.1, 0.45, 0.24, 0), "#ff5a3a"),
    ]);
    const cardMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(bright, bright, bright) });
    for (let i = 0; i < CARDS; i++) {
      const m = new THREE.Mesh(card, cardMat);
      this.cards.push(m);
      this.root.add(m);
    }
    const pole = merge([
      paintGeometry(box(0.16, 4.2, 0.16, 0, 2.1, 0), "#50565c"),
      paintGeometry(box(0.8, 0.95, 0.7, 0, 4.4, 0), "#f0b81e"),
      paintGeometry(box(0.4, 0.4, 0.1, 0, 4.5, 0.36), "#101214"),
    ]);
    const poleMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    for (let i = 0; i < POLES; i++) {
      const m = new THREE.Mesh(pole, poleMat);
      this.poles.push(m);
      this.root.add(m);
    }
    const arrow = new THREE.BufferGeometry();
    arrow.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 1.3, 1.25, 0, -0.35, 1.25, 0, -1.2, 0, 0, 0.45, -1.25, 0, -1.2, -1.25, 0, -0.35], 3));
    arrow.setIndex([0, 1, 3, 1, 2, 3, 0, 3, 5, 5, 3, 4]);
    this.arrows = new THREE.InstancedMesh(arrow, new THREE.MeshBasicMaterial({ color: new THREE.Color(COLORS.goal).multiplyScalar(bright), transparent: true, opacity: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), ARROWS);
    this.arrows.frustumCulled = false;
    this.arrows.renderOrder = 3;
    this.root.add(this.arrows);
  }

  update(w: RoamWorld, time: number) {
    const { roam, city } = w;
    const car = w.player!.vehicle;
    const goal = roam.job ?? roam.goal;
    this.near.length = 0;
    for (const m of roam.markers) {
      if (m.kind === "sight" || (roam.job && m.kind !== "card" && m.kind !== "camera")) continue;
      const d = Math.hypot(m.x - car.x, m.z - car.z);
      if (d < 420) this.near.push({ d, m });
    }
    this.near.sort((a, b) => a.d - b.d);
    let g = 0;
    let c = 0;
    let p = 0;
    const gate = (x: number, y: number, z: number, kind: string, d: number) => {
      const s = this.gates[g++];
      if (!s) return;
      s.at.visible = true;
      s.at.position.set(x, y, z);
      const pulse = 0.85 + 0.15 * Math.sin(time * 3.2);
      s.mat.color.set(COLORS[kind]).multiplyScalar(pulse * 1.3);
      // Clear once the car is inside, or it paints the whole screen.
      s.mat.opacity = Math.min(1, Math.max(0.22, (d - 6) / 26));
      s.beam.color.set(COLORS[kind]).multiplyScalar(1.1);
      s.beam.opacity = Math.min(1, Math.max(0, (d - 14) / 30));
    };
    if (goal) gate(goal.x, city.heightAt(goal.x, goal.z), goal.z, roam.job ? "job" : "goal", Math.hypot(goal.x - car.x, goal.z - car.z));
    for (const { m, d } of this.near) {
      if (m.kind === "card") {
        const o = this.cards[c++];
        if (!o) continue;
        o.visible = d < 260;
        o.position.set(m.x, m.y + 1.35 + Math.sin(time * 2 + m.n) * 0.15, m.z);
        o.rotation.y = time * 1.6 + m.n;
      } else if (m.kind === "camera") {
        const o = this.poles[p++];
        if (!o) continue;
        o.visible = true;
        const off = city.locate(m.x, m.z).chain.hw + 1.1;
        const x = m.x - Math.cos(m.heading) * off;
        const z = m.z + Math.sin(m.heading) * off;
        o.position.set(x, city.heightAt(x, z), z);
        o.rotation.y = m.heading + Math.PI / 2;
      } else gate(m.x, m.y, m.z, m.kind, d);
    }
    for (; g < GATES; g++) this.gates[g].at.visible = false;
    for (; c < CARDS; c++) this.cards[c].visible = false;
    for (; p < POLES; p++) this.poles[p].visible = false;
    this.guide(w, time);
  }

  /** Arrows that flow along the road toward the goal. */
  private guide(w: RoamWorld, time: number) {
    const { route } = w.roam;
    const car = w.player!.vehicle;
    let n = 0;
    if (route.length > 1) {
      // Start at the nearest point of the route, so arrows never lie behind.
      let from = 0;
      let best = Infinity;
      for (let i = 0; i < Math.min(route.length, 24); i++) {
        const d = Math.hypot(route[i][0] - car.x, route[i][1] - car.z);
        if (d < best) {
          best = d;
          from = i;
        }
      }
      let left = 12 + ((time * 7) % 13);
      for (let i = from + 1; i < route.length && n < ARROWS; i++) {
        const [ax, az] = route[i - 1];
        const [bx, bz] = route[i];
        const len = Math.hypot(bx - ax, bz - az);
        const h = Math.atan2(bx - ax, bz - az);
        for (; left < len && n < ARROWS; left += 13) {
          const x = ax + ((bx - ax) * left) / len;
          const z = az + ((bz - az) * left) / len;
          const s = Math.min(1, (ARROWS - n) / 6);
          q.setFromEuler(e.set(-Math.atan(w.city.slopeAt(x, z, h)), h, 0));
          this.arrows.setMatrixAt(n++, m4.compose(v.set(x, w.city.heightAt(x, z) + 0.07, z), q, one.set(s, s, s)));
        }
        left -= len;
      }
    }
    this.arrows.count = n;
    this.arrows.visible = n > 0;
    this.arrows.instanceMatrix.needsUpdate = true;
  }
}
const q = new THREE.Quaternion();
const e = new THREE.Euler(0, 0, 0, "YXZ");
const v = new THREE.Vector3();
const one = new THREE.Vector3();
const m4 = new THREE.Matrix4();
