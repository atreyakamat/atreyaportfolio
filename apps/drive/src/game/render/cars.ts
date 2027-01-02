import * as THREE from "three";
import { clamp, damp, lerp, wrapAngle } from "../sim/math";
import { STOCK_BUILD } from "../content/cars";
import type { GhostLap } from "../sim/ghost";
import { STEP, type Entity, type World } from "../sim/world";
import type { Pose } from "./camera";
import { NPC_PAINTS, buildCarView, buildNpcView, type CarView } from "./carMesh";
import type { Details } from "./bake";
import { DentedCar } from "./dents";
import { buildRideView } from "./rides";
import type { GlowLight } from "./road";
import type { Tier } from "./quality";
import { applyTier } from "./shaders";
import type { StyleDef } from "./styles";

export interface CarActor {
  entity: Entity;
  view: CarView;
  pose: Pose;
  pitch: number;
  roll: number;
  /** Made when the car can be damaged. */
  dents: DentedCar | null;
  /** Close enough to throw a shadow. */
  casting: boolean;
  /** Edge light the car is easing toward. */
  glow: THREE.Color;
}

const tint = new THREE.Color();

/** Pale glassy shell in the car's own colour. */
function ghostMaterial(paint: string) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(paint).lerp(new THREE.Color("#a8dcff"), 0.72), transparent: true, opacity: 0.4, depthWrite: true });
}

/** Keeps one mesh per car in the world and moves it every frame. */
export class CarLayer {
  readonly root = new THREE.Group();
  readonly actors: CarActor[] = [];
  private world: World | null = null;
  private readonly euler = new THREE.Euler(0, 0, 0, "YXZ");

  /** Quality for cars that appear later. */
  tier: Tier | null = null;

  /** Where the camera was on the last frame. */
  readonly eye = new THREE.Vector3();
  private turn = 0;

  constructor(
    private readonly style: StyleDef,
    private readonly details: Details,
    /** Lamps and signs, for edge light. */
    private readonly lights: readonly GlowLight[],
  ) {}

  /** The see-through car from a saved lap. */
  private ghost: { lap: GhostLap; view: CarView; mat: THREE.Material } | null = null;

  private showGhost(w: World, alpha: number) {
    const lap = w.ghost?.lap ?? null;
    if (this.ghost && this.ghost.lap !== lap) this.dropGhost();
    if (!lap || !w.ghost) return;
    if (!this.ghost) {
      const view = buildCarView({ ...STOCK_BUILD, body: lap.body, paint: lap.paint }, this.style, this.details, { headlights: false });
      const mat = ghostMaterial(lap.paint);
      view.root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        // The ground shadow would give it weight.
        if (o.parent === view.root) o.visible = false;
        o.material = mat;
        o.castShadow = false;
        o.renderOrder = 5;
      });
      this.root.add(view.root);
      this.ghost = { lap, view, mat };
    }
    const me = w.player!;
    const p = w.ghost.seek(w.time - me.lapStart - (1 - alpha) * STEP);
    const { root, wheels, wheelR } = this.ghost.view;
    root.position.set(p.x, p.y + 0.03, p.z);
    root.rotation.y = p.heading;
    // Never in the way: it fades out as the player drives through it.
    const near = Math.hypot(p.x - me.vehicle.x, p.z - me.vehicle.z);
    this.ghost.mat.opacity = 0.42 * clamp((near - 1) / 6, 0.12, 1);
    root.visible = w.phase !== "over";
    for (const wheel of wheels) wheel.spin.rotation.x += (p.speed / wheelR) * 0.016 * wheel.spin.userData.dir;
  }

  private dropGhost() {
    if (!this.ghost) return;
    this.root.remove(this.ghost.view.root);
    this.ghost.view.dispose();
    this.ghost.mat.dispose();
    this.ghost = null;
  }

  setWorld(world: World | null) {
    this.clear();
    this.world = world;
  }

  private spawn(e: Entity) {
    let view: CarView;
    if (e.build) view = buildCarView(e.build, this.style, this.details);
    else if (e.kind === "cop") view = buildNpcView(e.cruise > 1 ? "interceptor" : "cop", "#15181c", this.style);
    else if (e.ride) view = buildRideView(e.ride, e.vehicle.track.land!.def.id, e.id, this.style);
    else view = buildNpcView(e.id % 4 === 0 ? "van" : "saloon", NPC_PAINTS[e.id % NPC_PAINTS.length], this.style);
    if (this.tier) applyTier(view.root, this.tier);
    this.root.add(view.root);
    this.actors.push({ entity: e, view, pose: { x: 0, y: 0, z: 0, heading: 0 }, pitch: 0, roll: 0, dents: null, casting: true, glow: new THREE.Color(0, 0, 0) });
  }

  update(dt: number, alpha: number, time: number, hidePlayer: boolean) {
    const w = this.world;
    if (!w) return;
    // Police join mid-chase, so new cars are picked up as they appear.
    for (let i = this.actors.length; i < w.entities.length; i++) this.spawn(w.entities[i]);
    this.showGhost(w, alpha);
    this.turn++;
    for (const [n, a] of this.actors.entries()) {
      // A few cars a frame is plenty: the colour eases in anyway.
      if (a.entity.active && (this.turn + n) % 6 === 0) this.findGlow(a);
      a.view.rim.value.lerp(a.glow, damp(5, dt));
      const v = a.entity.vehicle;
      const { root, body, wheels } = a.view;
      root.visible = a.entity.active && !(hidePlayer && a.entity.kind === "player");
      if (!a.entity.active) continue;
      // Police cars that rejoin are new cars, so their record changes.
      if (a.dents && a.dents.damage !== a.entity.damage) {
        a.dents.dispose();
        a.dents = null;
      }
      if (!a.dents && a.entity.damage) a.dents = new DentedCar(a.view, a.entity.damage, this.tier?.dent ?? 0.3);
      a.dents?.update(dt, v.speed, time, v.vx, v.vz);
      this.thin(a);
      const jump = Math.abs(v.x - v.px) + Math.abs(v.z - v.pz) > 5;
      const t = jump ? 1 : alpha;
      a.pose.x = lerp(v.px, v.x, t);
      a.pose.y = lerp(v.py, v.y, t);
      a.pose.z = lerp(v.pz, v.z, t);
      a.pose.heading = v.ph + wrapAngle(v.heading - v.ph) * t;

      this.euler.set(-Math.atan(v.slope), a.pose.heading, Math.atan(v.bank));
      root.position.set(a.pose.x, a.pose.y + 0.03, a.pose.z);
      root.quaternion.setFromEuler(this.euler);

      const k = damp(9, dt);
      a.pitch = lerp(a.pitch, clamp(-v.accelG * 0.0022, -0.045, 0.06), k);
      a.roll = lerp(a.roll, clamp(-v.yawRate * v.forward * 0.0016, -0.07, 0.07), k);
      body.rotation.set(a.pitch, 0, a.roll);
      const spin = v.wheelSpin / a.view.wheelR;
      for (const wheel of wheels) {
        wheel.spin.rotation.x = spin * wheel.spin.userData.dir;
        if (wheel.front) wheel.hub.rotation.y = -v.steer * 0.42 + (v.drifting ? -v.slip * 0.6 : 0);
      }
      if (a.view.wing) {
        // Lies flat, rises with speed, stands up as an air brake.
        const want = v.braking && v.speed > 14 ? 0.95 : clamp((v.speed - 18) / 40, 0, 1) * 0.3;
        a.view.wing.rotation.x = lerp(a.view.wing.rotation.x, want, damp(9, dt));
      }
      if (a.view.tail) {
        const on = v.braking ? 2.6 : 0.65;
        a.view.tail.color.setRGB(on, on * 0.1, on * 0.07);
      }
      if (a.view.beacons) {
        const f = (time * 3.2 + a.entity.id * 0.37) % 1;
        const strobe = Math.sin(time * 60) > -0.2 ? 1 : 0.25;
        const [r, b] = a.view.beacons;
        r.color.setRGB(f < 0.5 ? 4 * strobe : 0.35, 0.05, 0.04);
        b.color.setRGB(0.05, 0.16, f >= 0.5 ? 4.5 * strobe : 0.35);
      }
    }
  }

  /** Cars far from the camera cost less: no shadow past the soft edge of the shadow map, nothing past the fog. */
  private thin(a: CarActor) {
    const d = Math.hypot(a.pose.x - this.eye.x, a.pose.z - this.eye.z);
    if (this.tier && d > this.tier.view) a.view.root.visible = false;
    const near = a.casting ? d < 80 : d < 72;
    if (near === a.casting) return;
    a.casting = near;
    a.view.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (!near) o.userData.cast ??= o.castShadow;
      o.castShadow = near && (o.userData.cast ?? o.castShadow);
    });
  }

  /** Sky colour plus the nearest sign or lamp. */
  private findGlow(a: CarActor) {
    const { x, y, z } = a.pose;
    const night = this.style.id === "neon";
    a.glow.set(this.style.id === "neon" ? this.style.hemiSky : this.style.horizon).multiplyScalar(night ? 0.3 : 0.2);
    let best: GlowLight | null = null;
    let d = 42;
    for (const l of this.lights) {
      const k = Math.hypot(l.x - x, l.z - z) + Math.abs(l.y - y) * 0.4;
      if (k < d) {
        d = k;
        best = l;
      }
    }
    if (best) a.glow.add(tint.copy(best.color).multiplyScalar((1 - d / 42) * (night ? 0.8 : 0.12)));
  }

  find(e: Entity | undefined) {
    return this.actors.find((a) => a.entity === e);
  }

  private clear() {
    this.dropGhost();
    for (const a of this.actors) {
      this.root.remove(a.view.root);
      a.dents?.dispose();
      a.view.dispose();
    }
    this.actors.length = 0;
  }

  dispose() {
    this.clear();
  }
}
