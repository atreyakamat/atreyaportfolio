import type { VehicleSpec } from "../content/cars";
import { approach, clamp, damp, lerp, saturate, wrapAngle } from "./math";
import type { City, Push } from "./city";
import type { Track, TrackPoint } from "./track";

export interface Controls {
  throttle: number;
  brake: number;
  /** -1 left, 1 right. */
  steer: number;
  handbrake: boolean;
  nitro: boolean;
}

export const idleControls = (): Controls => ({
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
  nitro: false,
});

export interface Impact {
  /** Speed lost into the wall or other car, m/s. */
  force: number;
  x: number;
  y: number;
  z: number;
}

const GEAR_TOP = [0.17, 0.32, 0.48, 0.65, 0.83, 1.02];
export const CAR_RADIUS = 1.02;
/** Share of full power each layout can use from rest. */
const LAUNCH = { front: 0.72, rear: 0.76, all: 1 } as const;
/** Pulling power lost at the cornering limit. */
const CORNER_LOSS = { front: 0.3, rear: 0.28, all: 0.12 } as const;
/** How far the nose runs wide with the wheel and the gas both hard over. */
const UNDERSTEER = { front: 0.05, rear: 0, all: 0.09 } as const;

/** Cornering grip at a speed. Wings press harder the faster the car goes. */
export const gripAt = (spec: VehicleSpec, v: number) => spec.grip * (1 + spec.aero * Math.min(1.6, (v / 60) ** 2));

/**
 * Arcade car. Velocity is split into forward and sideways parts. Grip bleeds
 * the sideways part away; a drift is a state where it bleeds slowly while the
 * nose turns faster, so the car travels sideways without losing much speed.
 */
export class Vehicle {
  x = 0;
  y = 0;
  z = 0;
  heading = 0;
  vx = 0;
  vz = 0;
  yawRate = 0;
  steer = 0;

  /** Previous step, for render interpolation. */
  px = 0;
  py = 0;
  pz = 0;
  ph = 0;

  drifting = false;
  driftDir = 0;
  driftTime = 0;
  /** Angle between where the car points and where it goes. */
  slip = 0;
  nitro = 1;
  nitroOn = false;
  gear = 1;
  rpm = 0;
  /** Forward acceleration, used for body pitch. */
  accelG = 0;
  /** Seconds since the last hard hit. */
  hitTimer = 9;
  /** 0 to 1, drops when tyres are shredded or the engine is hurt. */
  health = 1;
  wheelSpin = 0;
  braking = false;
  /** Turbo pressure, 0 to 1. */
  boost = 0;
  /** How hard the driven wheels are spinning, 0 to 1. */
  spin = 0;
  /** Catch-up help for AI cars. 1 is none. */
  power = 1;
  /** Temporary grip loss, for example after spikes. */
  gripScale = 1;

  /** Damage that slows the car, 0 to 1. Stays 0 when damage is only for looks. */
  wear = 0;
  /** Steering offset from bent wheels, positive to the right. */
  pull = 0;

  readonly road: TrackPoint = { s: 0, lateral: 0, heading: 0, index: -1 };
  /** Loudest wall hit during the last step, or null. */
  wallHit: Impact | null = null;
  scraping = 0;

  private shiftTimer = 0;
  private gripBlend = 1;
  /** Brake pressure, 0 to 1. */
  private pedal = 0;

  /** Set in an open city: the car may go anywhere that is not solid. */
  free: City | null = null;

  constructor(
    public spec: VehicleSpec,
    readonly track: Track,
  ) {}

  /** Climb per metre along the nose. */
  get slope() {
    const land = this.track.land;
    if (land) return land.slopeAt(this.x, this.z, this.heading);
    return this.track.slopeAt(this.road.s) * Math.cos(this.heading - this.road.heading);
  }
  /** Lean of the ground across the car, positive when the left side is higher. */
  get bank() {
    const land = this.track.land;
    if (land) return land.slopeAt(this.x, this.z, this.heading + Math.PI / 2);
    return this.track.slopeAt(this.road.s) * Math.cos(this.heading + Math.PI / 2 - this.road.heading);
  }

  /** Put the car anywhere in an open city, standing still. */
  drop(x: number, z: number, heading: number) {
    this.x = this.px = x;
    this.z = this.pz = z;
    this.y = this.py = this.track.land?.heightAt(x, z) ?? 0;
    this.heading = this.ph = heading;
    this.halt();
  }

  private halt() {
    this.vx = this.vz = this.yawRate = this.steer = this.slip = 0;
    this.drifting = false;
    this.nitroOn = false;
    this.boost = this.spin = 0;
    this.gripBlend = 1;
  }

  get speed() {
    return Math.hypot(this.vx, this.vz);
  }
  /** Signed speed along the nose. */
  get forward() {
    return this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading);
  }

  place(s: number, lateral: number, reverse = false) {
    const p = this.track.pointAt(s, lateral);
    this.x = this.px = p.x;
    this.y = this.py = this.track.land?.heightAt(p.x, p.z) ?? p.y;
    this.z = this.pz = p.z;
    this.heading = this.ph = p.heading + (reverse ? Math.PI : 0);
    this.halt();
    this.track.project(this.x, this.z, Math.round(this.track.wrapS(s) / this.track.step), this.road);
  }

  step(dt: number, c: Controls) {
    this.px = this.x;
    this.py = this.y;
    this.pz = this.z;
    this.ph = this.heading;
    this.hitTimer += dt;
    this.wallHit = null;
    this.scraping = 0;

    const spec = this.spec;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    let vf = this.vx * sin + this.vz * cos;
    // Sideways speed, positive to the right.
    let vr = -this.vx * cos + this.vz * sin;
    const speed = Math.hypot(vf, vr);
    // The wheel moves fastest when changing sides, so a flick or a catch is
    // instant, and slowest when adding lock at speed, so straights stay calm.
    const wheel = clamp(c.steer + this.pull * saturate(speed / 12), -1, 1);
    const crossing = this.steer * wheel < 0;
    this.steer = approach(this.steer, wheel, dt * (crossing ? 13 : wheel === 0 ? 9 : lerp(8.5, 6, saturate(speed / 60))));

    // --- Engine, brakes, nitro -------------------------------------------
    const top = spec.topSpeed * lerp(0.72, 1, this.health) * this.power * (1 - 0.14 * this.wear);
    this.nitroOn = c.nitro && this.nitro > 0 && vf > 4 && c.brake < 0.1;
    if (this.nitroOn) this.nitro = Math.max(0, this.nitro - dt / spec.nitroTime);
    const cap = this.nitroOn ? top * 1.2 : top;
    this.updateGear(dt, vf, top);

    let accel = 0;
    const pull = clamp(1 - (vf / cap) ** 2, 0, 1);
    // Rough ground loosens every tyre, less so on cars built for it.
    const hold = this.gripScale * (1 - (this.free ? this.free.roughAt(this.x, this.z) : this.track.roughAt(this.road.s, this.road.lateral)) * 0.4 * (1 - spec.surefoot));
    this.boost = approach(this.boost, c.throttle > 0.3 && vf > -0.5 ? 1 : 0, dt / (c.throttle > 0.3 ? Math.max(0.05, spec.lag) : 0.5));
    let spinning = 0;
    if (c.throttle > 0 && vf > -0.5) {
      const shiftCut = this.shiftTimer > 0 ? 0.35 : 1;
      const launch = lerp(LAUNCH[spec.drive], 1, saturate(vf / 8));
      const turbo = 1 - spec.turbo * (1 - this.boost ** 2);
      let push = spec.accel * this.power * (1 - 0.2 * this.wear) * c.throttle * pull * shiftCut * launch * turbo;
      push += spec.electric * c.throttle * saturate(1 - vf / 48);
      // Tyres that are busy cornering have less left to push with.
      const corner = saturate(Math.abs(this.yawRate * vf) / spec.grip);
      const bite = spec.traction * hold * (1 + vf * 0.014) * (1 - corner * CORNER_LOSS[spec.drive]);
      if (push > bite) {
        spinning = saturate((push / bite - 1) * 2.6);
        push = bite * (1 - 0.14 * this.spin);
      }
      accel += push;
    } else if (c.throttle > 0) {
      accel += spec.brake * c.throttle;
    }
    this.spin = approach(this.spin, spinning, dt * (spinning > this.spin ? 7 : 4));
    if (this.nitroOn) accel += spec.nitroPower * (0.35 + 0.65 * pull);
    this.braking = false;
    // Pressure builds over a tenth of a second instead of arriving at once.
    this.pedal = approach(this.pedal, c.brake, dt * (c.brake > this.pedal ? 9 : 16));
    if (c.brake > 0) {
      if (vf > 0.6) {
        // Wings and settled weight make the brakes bite harder from high speed.
        accel -= spec.brake * this.pedal * (1 + 0.14 * saturate((vf - 20) / 40));
        this.braking = true;
      } else if (vf > -13) {
        accel -= 9 * c.brake;
      }
    }
    if (c.handbrake && Math.abs(vf) > 0.5) accel -= Math.sign(vf) * (this.drifting ? 3.2 : 8);
    if (c.throttle < 0.05 && c.brake < 0.05) accel -= clamp(vf, -1, 1) * 2.6;
    if (vf > cap) accel -= (vf - cap) * 0.9;
    accel -= this.slope * 5;
    const before = vf;
    vf += accel * dt;
    // Brakes stop the car, they do not throw it backwards in one step.
    if (this.braking && before > 0 && vf < 0) vf = 0;
    this.accelG = lerp(this.accelG, accel, damp(9, dt));

    // --- Drift state -------------------------------------------------------
    this.slip = speed > 3 ? Math.atan2(vr, Math.abs(vf)) : 0;
    const steerIn = Math.abs(this.steer);
    if (!this.drifting) {
      const kick = c.handbrake && steerIn > 0.2 && vf > 13;
      // Brake while on the gas at full lock also breaks the tail loose.
      const brakeSlide = c.brake > 0.5 && c.throttle > 0.5 && steerIn > 0.85 && vf > 20;
      if (kick || brakeSlide) {
        this.drifting = true;
        this.driftDir = Math.sign(this.steer);
        this.driftTime = 0;
        // The tail steps out at once instead of waiting for the wheel.
        this.yawRate += this.driftDir * (spec.drive === "front" ? 0.35 : 0.55);
      }
    } else {
      this.driftTime += dt;
      const settled = this.driftTime > 0.45 && Math.abs(this.slip) < 0.1 && !c.handbrake;
      // Let a slide change direction when it has swung through straight.
      if (settled && steerIn > 0.8 && Math.sign(this.steer) !== this.driftDir && this.driftTime < 1.2) {
        this.driftDir = Math.sign(this.steer);
        this.driftTime = 0.2;
      } else if (settled || vf < 9) {
        this.drifting = false;
        // Caught cleanly: most of the grip is back already, no second wobble.
        this.gripBlend = settled ? 0.45 : 0;
        this.yawRate *= settled ? 0.6 : 1;
      }
    }

    // --- Turning -------------------------------------------------------------
    const dir = vf >= 0 ? 1 : -1;
    const v = Math.max(Math.abs(vf), 0.01);
    let yawWant: number;
    let grip: number;
    if (this.drifting) {
      const into = this.steer * this.driftDir; // 1 turning in, -1 opposite lock
      const base = into > 0 ? 0.42 + 0.72 * into : 0.42 + 0.95 * into;
      yawWant = this.driftDir * base * (c.handbrake ? 1.3 : 1) * clamp(30 / v + 0.25, 0.7, 1.35);
      // Hold the slide inside a catchable angle.
      const over = Math.abs(this.slip) - 0.72;
      if (over > 0) yawWant -= this.driftDir * over * 5;
      grip = spec.driftGrip * (c.throttle > 0.1 ? 1 : 1.9);
      this.gripBlend = 0;
    } else {
      const limit = Math.min(v / 5.5, (gripAt(spec, v) * hold * (1 - 0.1 * this.wear)) / v, 2.1);
      // Power pushes a front-driven car wide and brings a rear-driven tail round.
      const lean = spec.drive === "front" ? -0.3 * this.spin : spec.drive === "rear" ? 0.12 * this.spin : 0;
      const push = (UNDERSTEER[spec.drive] * c.throttle) * steerIn ** 3;
      yawWant = this.steer * limit * dir * (this.nitroOn ? 0.86 : 1) * (1 + lean - push + 0.07 * this.pedal * saturate(v / 25));
      this.gripBlend = Math.min(1, this.gripBlend + dt * 2.4);
      grip = lerp(spec.driftGrip * 1.4, 9.5, this.gripBlend) * (spec.drive === "rear" ? 1 - 0.5 * this.spin : 1);
    }
    this.yawRate = lerp(this.yawRate, yawWant, damp(this.drifting ? 6 : spec.turnIn * 1.6, dt));
    // Positive steer is right, positive heading is left.
    this.heading = wrapAngle(this.heading - this.yawRate * dt);

    // --- Grip: rotate speed from sideways to forward ---------------------------
    const s2 = Math.sin(this.heading);
    const c2 = Math.cos(this.heading);
    const wx = this.vxFrom(sin, cos, vf, vr);
    const wz = this.vzFrom(sin, cos, vf, vr);
    vf = wx * s2 + wz * c2;
    vr = -wx * c2 + wz * s2;
    const total = Math.hypot(vf, vr);
    const vrNext = vr * Math.exp(-grip * dt);
    const kept = Math.sqrt(Math.max(0, total * total - vrNext * vrNext));
    const keep = this.drifting ? 0.93 : 0.82;
    vf = Math.sign(vf || 1) * lerp(Math.abs(vf), kept, keep);
    vr = vrNext;
    if (speed < 0.4 && c.throttle === 0 && c.brake === 0) {
      vf = 0;
      vr = 0;
    }
    this.vx = vf * s2 - vr * c2;
    this.vz = vf * c2 + vr * s2;

    // --- Nitro refill ------------------------------------------------------------
    if (!this.nitroOn) {
      let gain = 0.018;
      if (this.drifting) gain += 0.17 * saturate(Math.abs(this.slip) / 0.45) * saturate(v / 25);
      this.nitro = Math.min(1, this.nitro + gain * dt);
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.wheelSpin += vf * dt;
    if (this.free) this.collideCity(this.free, dt);
    else {
      this.collideWalls(dt);
      this.track.project(this.x, this.z, this.road.index, this.road);
    }
    this.y = this.track.land?.heightAt(this.x, this.z) ?? this.track.heightAt(this.road.s);
  }

  private vxFrom(sin: number, cos: number, vf: number, vr: number) {
    return vf * sin - vr * cos;
  }
  private vzFrom(sin: number, cos: number, vf: number, vr: number) {
    return vf * cos + vr * sin;
  }

  private updateGear(dt: number, vf: number, top: number) {
    const r = Math.max(0, vf) / top;
    this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    if (vf < -0.5) {
      this.gear = -1;
      this.rpm = lerp(this.rpm, clamp(-vf / 13, 0.12, 0.7), damp(10, dt));
      return;
    }
    if (this.gear < 1) this.gear = 1;
    if (this.gear < 6 && r > GEAR_TOP[this.gear - 1]) {
      this.gear++;
      this.shiftTimer = 0.11;
    } else if (this.gear > 1 && r < GEAR_TOP[this.gear - 2] * 0.86) {
      this.gear--;
    }
    const lo = this.gear > 1 ? GEAR_TOP[this.gear - 2] * 0.62 : 0;
    const target = clamp((r - lo) / (GEAR_TOP[this.gear - 1] - lo), 0.1, 1.05);
    this.rpm = lerp(this.rpm, target, damp(14, dt));
  }

  /** Front and rear circles against both road edges. */
  private collideWalls(dt: number) {
    const reach = this.spec.length * 0.5 - CAR_RADIUS * 0.75;
    const probe = Vehicle.probe;
    for (const end of [1, -1]) {
      const cx = this.x + Math.sin(this.heading) * reach * end;
      const cz = this.z + Math.cos(this.heading) * reach * end;
      this.track.project(cx, cz, this.road.index, probe);
      const over = Math.abs(probe.lateral) + CAR_RADIUS - this.track.halfWidth;
      if (over <= 0) continue;
      const side = Math.sign(probe.lateral);
      // Unit vector pointing out through the wall.
      const nx = -Math.cos(probe.heading) * side;
      const nz = Math.sin(probe.heading) * side;
      this.x -= nx * over;
      this.z -= nz * over;
      const into = this.vx * nx + this.vz * nz;
      if (into <= 0) continue;
      const tx = Math.sin(probe.heading);
      const tz = Math.cos(probe.heading);
      let along = this.vx * tx + this.vz * tz;
      // Glancing hits cost little, square hits cost a lot.
      along *= 1 - clamp(into * 0.011, 0, 0.45) - 0.12 * dt;
      const bounce = into > 5 ? into * 0.22 : 0;
      this.vx = tx * along - nx * bounce;
      this.vz = tz * along - nz * bounce;
      const dirAlong = along >= 0 ? 0 : Math.PI;
      const face = Math.abs(wrapAngle(this.heading - probe.heading)) < Math.PI / 2 ? 0 : Math.PI;
      if (end === 1 && Math.abs(along) > 3 && face === dirAlong) {
        const off = wrapAngle(probe.heading + face - this.heading);
        this.heading = wrapAngle(this.heading + off * Math.min(1, dt * 9 + into * 0.012));
        this.yawRate *= 0.6;
      }
      this.scraping = Math.max(this.scraping, Math.abs(along));
      if (into > 2.5 && into > (this.wallHit?.force ?? 0)) {
        this.wallHit = { force: into, x: cx + nx, y: this.y + 0.5, z: cz + nz };
      }
      if (into > 9) {
        this.drifting = false;
        this.hitTimer = 0;
      }
    }
  }
  /** Front and rear circles against buildings, water and the edge of the map. */
  private collideCity(city: City, dt: number) {
    const reach = this.spec.length * 0.5 - CAR_RADIUS * 0.75;
    const p = Vehicle.wall;
    for (const end of [1, -1]) {
      const cx = this.x + Math.sin(this.heading) * reach * end;
      const cz = this.z + Math.cos(this.heading) * reach * end;
      if (city.push(cx, cz, CAR_RADIUS, p).over <= 0) continue;
      const { nx, nz, over } = p;
      this.x -= nx * over;
      this.z -= nz * over;
      const into = this.vx * nx + this.vz * nz;
      if (into <= 0) continue;
      // Along the wall, whichever way the car is already going.
      let tx = -nz;
      let tz = nx;
      let along = this.vx * tx + this.vz * tz;
      if (along < 0) [tx, tz, along] = [-tx, -tz, -along];
      along *= 1 - clamp(into * 0.011, 0, 0.45) - 0.12 * dt;
      const bounce = into > 5 ? into * 0.22 : 0;
      this.vx = tx * along - nx * bounce;
      this.vz = tz * along - nz * bounce;
      if (end === 1 && along > 3 && this.forward > 0 && into < along * 1.5) {
        const off = wrapAngle(Math.atan2(tx, tz) - this.heading);
        this.heading = wrapAngle(this.heading + off * Math.min(1, dt * 9 + into * 0.012));
        this.yawRate *= 0.6;
      }
      this.scraping = Math.max(this.scraping, along);
      if (into > 2.5 && into > (this.wallHit?.force ?? 0)) this.wallHit = { force: into, x: cx + nx, y: this.y + 0.5, z: cz + nz };
      if (into > 9) {
        this.drifting = false;
        this.hitTimer = 0;
      }
    }
  }
  private static wall: Push = { over: 0, nx: 0, nz: 0 };
  private static probe: TrackPoint = { s: 0, lateral: 0, heading: 0, index: 0 };
}

/** Push two cars apart and trade momentum. Returns the hit, or null. */
export function collideVehicles(a: Vehicle, b: Vehicle): Impact | null {
  if (Math.abs(a.y - b.y) > 3) return null;
  const dx0 = b.x - a.x;
  const dz0 = b.z - a.z;
  if (dx0 * dx0 + dz0 * dz0 > 36) return null;
  const ra = a.spec.length * 0.5 - CAR_RADIUS * 0.75;
  const rb = b.spec.length * 0.5 - CAR_RADIUS * 0.75;
  let hit: Impact | null = null;
  for (const ea of [1, 0, -1]) {
    for (const eb of [1, 0, -1]) {
      const ax = a.x + Math.sin(a.heading) * ra * ea;
      const az = a.z + Math.cos(a.heading) * ra * ea;
      const bx = b.x + Math.sin(b.heading) * rb * eb;
      const bz = b.z + Math.cos(b.heading) * rb * eb;
      const dx = bx - ax;
      const dz = bz - az;
      const d = Math.hypot(dx, dz);
      const min = CAR_RADIUS * 1.92;
      if (d >= min || d < 1e-4) continue;
      const nx = dx / d;
      const nz = dz / d;
      const wa = b.spec.mass / (a.spec.mass + b.spec.mass);
      const wb = 1 - wa;
      const pen = min - d;
      a.x -= nx * pen * wa;
      a.z -= nz * pen * wa;
      b.x += nx * pen * wb;
      b.z += nz * pen * wb;
      const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (rel <= 0) continue;
      const j = rel * 1.25;
      a.vx -= nx * j * wa;
      a.vz -= nz * j * wa;
      b.vx += nx * j * wb;
      b.vz += nz * j * wb;
      // Off-centre hits spin the cars a little.
      a.yawRate += clamp(ea * (nx * Math.cos(a.heading) - nz * Math.sin(a.heading)) * rel * 0.05, -1, 1) * wa;
      b.yawRate -= clamp(eb * (nx * Math.cos(b.heading) - nz * Math.sin(b.heading)) * rel * 0.05, -1, 1) * wb;
      if (rel > 7) {
        a.hitTimer = 0;
        b.hitTimer = 0;
      }
      if (!hit || rel > hit.force) {
        hit = { force: rel, x: (ax + bx) / 2, y: a.y + 0.6, z: (az + bz) / 2 };
      }
    }
  }
  return hit;
}
