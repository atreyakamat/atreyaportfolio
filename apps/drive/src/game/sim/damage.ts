import { clamp, saturate } from "./math";
import type { Impact, Vehicle } from "./vehicle";

/** One dent, in the car's own space: x left, y up, z forward. */
export interface Dent {
  x: number;
  y: number;
  z: number;
  /** Level direction the metal was pushed, into the car. */
  nx: number;
  nz: number;
  /** Metres. */
  depth: number;
}

export type LampId = "frontLeft" | "frontRight" | "rearLeft" | "rearRight";
export type BumperState = "fixed" | "loose" | "gone";
const MOST_DENTS = 22;
const DEEPEST = 0.3;
const LIGHTEST = 3;

/**
 * What a car has been through since the start. Every new world makes fresh
 * ones, so repairs between events are free.
 */
export class Damage {
  readonly dents: Dent[] = [];
  /** Damage to each end and side, 0 to 1. */
  readonly zones = { front: 0, rear: 0, left: 0, right: 0 };
  readonly broken: Record<LampId, boolean> = { frontLeft: false, frontRight: false, rearLeft: false, rearRight: false };
  readonly bumpers: { front: BumperState; rear: BumperState } = { front: "fixed", rear: "fixed" };
  /** Goes up whenever the car should look different. */
  version = 0;

  /** 0 is new, 1 is a wreck. */
  get total() {
    const z = this.zones;
    return saturate(z.front * 0.4 + z.rear * 0.25 + z.left * 0.2 + z.right * 0.2);
  }
  /** Smoke from the bonnet, 0 to 1. */
  get smoke() {
    return saturate((this.zones.front - 0.55) / 0.45);
  }

  /** Record a hit where it landed. */
  hit(car: Vehicle, at: Impact) {
    if (at.force < LIGHTEST) return;
    const sin = Math.sin(car.heading);
    const cos = Math.cos(car.heading);
    const dx = at.x - car.x;
    const dz = at.z - car.z;
    const halfW = car.spec.width / 2;
    const halfL = car.spec.length / 2;
    const x = clamp(dx * cos - dz * sin, -halfW, halfW);
    const z = clamp(dx * sin + dz * cos, -halfL, halfL);
    // Which face was struck: the one the point sits closest to.
    const side = (Math.abs(x) / halfW) ** 6;
    const end = (Math.abs(z) / halfL) ** 6;
    const len = Math.hypot(side, end) || 1;
    const nx = (-Math.sign(x) * side) / len;
    const nz = (-Math.sign(z) * end) / len;
    const depth = clamp((at.force - LIGHTEST) * 0.011 + 0.015, 0, 0.24);
    const y = clamp(at.y - car.y, 0.3, 0.9);

    const near = this.dents.find((d) => Math.hypot(d.x - x, d.z - z) < 0.45);
    if (near) near.depth = Math.min(DEEPEST, near.depth + depth * 0.4);
    else {
      if (this.dents.length >= MOST_DENTS) this.dents.sort((a, b) => b.depth - a.depth).pop();
      this.dents.push({ x, y, z, nx, nz, depth });
    }

    const hurt = (at.force - LIGHTEST) / 32;
    const zones = this.zones;
    const add = (k: keyof typeof zones, share: number) => (zones[k] = saturate(zones[k] + hurt * share));
    add(z > 0 ? "front" : "rear", Math.abs(nz));
    add(x > 0 ? "left" : "right", Math.abs(nx));

    // A lamp goes when metal beside it gives way.
    if (Math.abs(z) > halfL * 0.55 && depth > 0.06) {
      const half = z > 0 ? "front" : "rear";
      if (x > -halfW * 0.25) this.broken[`${half}Left`] = true;
      if (x < halfW * 0.25) this.broken[`${half}Right`] = true;
    }
    for (const end of ["front", "rear"] as const) {
      // It hangs first, and only another blow to that end tears it off.
      if (this.bumpers[end] === "loose" && zones[end] > 0.7) this.bumpers[end] = "gone";
      else if (this.bumpers[end] === "fixed" && zones[end] > 0.4) this.bumpers[end] = "loose";
    }
    this.version++;
  }

  /** Make the car drive the way it looks. */
  apply(car: Vehicle) {
    car.wear = this.total;
    // Bent steering pulls toward the side that was hit harder.
    car.pull = clamp((this.zones.right - this.zones.left) * 0.09, -0.07, 0.07);
  }
}
