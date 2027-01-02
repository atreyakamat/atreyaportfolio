import { clamp, lerp, wrapAngle, type Rng } from "./math";
import { idleControls, type Controls, type Vehicle } from "./vehicle";
import type { Track } from "./track";

/** How a driver behaves, apart from pace. */
export interface Temper {
  /** Metres of wandering either side of the line. */
  swing: number;
  /** Nitro level at which they use it. Low is impatient. */
  nitroAt: number;
  /** How hard they cover the side you try, 0 to 1. */
  block: number;
  /** How hard they lean on a car beside them, 0 to 1. */
  ram: number;
}

export interface Obstacle {
  vehicle: Vehicle;
}

/**
 * Drives a car with the same controls a player has. It reads the fast line,
 * works out the highest speed that can still brake for what is ahead, and
 * leans away from cars in front.
 */
export class Driver {
  readonly controls: Controls = idleControls();
  /** 0.8 is careful, 1 is on the limit. */
  skill = 0.92;
  /** Fixed offset from the fast line so rivals do not stack up. */
  bias = 0;
  temper: Temper = { swing: 0.5, nitroAt: 0.55, block: 0, ram: 0 };
  /** The car this driver has a grudge against. */
  foe: Vehicle | null = null;
  private dodge = 0;
  private wobble: number;
  private stuck = 0;
  private backing = 0;
  private nitroHold = 0;
  private time = 0;

  constructor(rng: Rng) {
    this.wobble = rng() * 100;
  }

  /** Fastest speed now that still makes the corners ahead. */
  static safeSpeed(track: Track, car: Vehicle, skill: number) {
    const spec = car.spec;
    let limit = Infinity;
    const reach = 20 + car.speed * 2.4;
    for (let d = 0; d < reach; d += 6) {
      const k = Math.abs(track.lineCurvatureAt(car.road.s + d));
      if (k < 1e-4) continue;
      // Grip grows with speed on winged cars, so solve for both at once.
      const rough = track.onCobbles(car.road.s + d) ? 0.14 * (1 - spec.surefoot) : 0;
      const g = spec.grip * skill * (1 - rough);
      const corner = Math.min(90, Math.sqrt(g / Math.max(1e-5, k - (g * spec.aero) / 3600)));
      const v = Math.sqrt(corner * corner + 2 * spec.brake * 0.62 * Math.max(0, d - 4));
      if (v < limit) limit = v;
    }
    return limit;
  }

  race(car: Vehicle, track: Track, others: Obstacle[], dt: number, allowNitro: boolean) {
    this.time += dt;
    const c = this.controls;
    const v = car.speed;
    const s = car.road.s;

    // --- Look for cars in the way ---
    let push = 0;
    let slow = Infinity;
    for (const o of others) {
      const b = o.vehicle;
      if (b === car || Math.abs(b.y - car.y) > 3) continue;
      const gap = track.deltaS(s, b.road.s);
      const closing = v - b.speed;
      const range = 9 + Math.max(0, closing) * 1.5;
      if (gap < -5 || gap > range) continue;
      const side = b.road.lateral - car.road.lateral;
      const clear = 2.7;
      if (Math.abs(side) > clear + 0.6) continue;
      const room = track.halfWidth - 2;
      // Pass on whichever side has more space.
      const goRight = Math.abs(side) > 0.5 ? side < 0 : b.road.lateral < 0;
      let dir = goRight ? 1 : -1;
      if (dir > 0 && b.road.lateral + clear > room) dir = -1;
      if (dir < 0 && b.road.lateral - clear < -room) dir = 1;
      const want = b.road.lateral + dir * clear - car.road.lateral;
      if (Math.abs(want) > Math.abs(push)) push = want;
      if (gap > 3 && gap < 5 + closing * 0.5 && Math.abs(side) < 1.8) slow = Math.min(slow, b.speed + 1);
    }
    this.dodge = lerp(this.dodge, push, 1 - Math.exp(-5 * dt));

    // --- Steering ---
    const look = 7 + v * 0.42;
    const edge = track.halfWidth - 2.1;
    const drift = Math.sin(this.time * 0.35 + this.wobble) * this.temper.swing;
    let lateral = track.lineAt(s + look) + this.bias + drift;
    if (Math.abs(this.dodge) > 0.1) lateral = lerp(lateral, car.road.lateral + this.dodge, 0.85);
    if (this.foe) {
      const gap = track.deltaS(s, this.foe.road.s);
      if (gap < -4 && gap > -26) lateral = lerp(lateral, this.foe.road.lateral, this.temper.block * 0.6);
      else if (Math.abs(gap) < 4.5) lateral = lerp(lateral, this.foe.road.lateral, this.temper.ram * 0.8);
    }
    const target = track.pointAt(s + look, clamp(lateral, -edge, edge));
    const limit = Math.min(Driver.safeSpeed(track, car, this.skill), slow);
    this.steerTo(car, target.x, target.z, limit, dt);

    // --- Nitro on the straights ---
    this.nitroHold = Math.max(0, this.nitroHold - dt);
    const open = limit > car.spec.topSpeed * 1.25 && Math.abs(c.steer) < 0.25;
    if (allowNitro && open && car.nitro > this.temper.nitroAt && v > 25) this.nitroHold = 1.6;
    c.nitro = this.nitroHold > 0 && open && car.nitro > 0;
    return c;
  }

  /** Hold a lane at a steady speed. */
  cruise(car: Vehicle, track: Track, lane: number, speed: number, others: Obstacle[], dt: number) {
    let limit = Math.min(speed, Driver.safeSpeed(track, car, 0.6));
    for (const o of others) {
      const b = o.vehicle;
      if (b === car) continue;
      const gap = track.deltaS(car.road.s, b.road.s);
      if (gap > 0 && gap < 14 && Math.abs(b.road.lateral - car.road.lateral) < 2.2) {
        limit = Math.min(limit, Math.max(0, b.speed - 2));
      }
    }
    const t = track.pointAt(car.road.s + 10 + car.speed * 0.3, lane);
    this.steerTo(car, t.x, t.z, limit, dt);
    this.controls.nitro = false;
    return this.controls;
  }

  /** Point the car at a spot and hold a speed. Backs out if wedged. */
  steerTo(car: Vehicle, x: number, z: number, speed: number, dt: number) {
    const c = this.controls;
    const want = Math.atan2(x - car.x, z - car.z);
    const err = -wrapAngle(want - car.heading);
    const vf = car.forward;
    c.handbrake = false;

    if (car.speed < 1.5 && speed > 4) this.stuck += dt;
    else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 1.1) {
      this.backing = 1.2;
      this.stuck = 0;
    }
    if (this.backing > 0) {
      this.backing -= dt;
      c.throttle = 0;
      c.brake = 1;
      // Rolling backwards, the wheel works the other way.
      c.steer = clamp(-err * 2, -1, 1);
      return c;
    }

    c.steer = clamp(err * 2.6 - car.yawRate * 0.12, -1, 1);
    let goal = speed;
    if (Math.abs(err) > 0.9) goal = Math.min(goal, 9);
    const dv = goal - vf;
    c.throttle = dv > 0 ? clamp(dv * 0.6, 0.15, 1) : 0;
    c.brake = dv < -1.2 ? clamp(-dv * 0.16, 0, 1) : 0;
    return c;
  }
}
