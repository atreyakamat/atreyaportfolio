import { clamp, wrapAngle } from "./math";
import type { Vehicle } from "./vehicle";

type Pt = [x: number, z: number];

/** A way to go, in even steps, that a driver can follow. */
export class Path {
  readonly x: number[] = [];
  readonly z: number[] = [];
  static readonly STEP = 4;
  private i = 0;

  /** `side` metres to the right of the line. */
  constructor(pts: Pt[], side = 0) {
    this.extend(pts, side);
  }

  get length() {
    return this.x.length * Path.STEP;
  }
  /** Metres still to go. */
  get left() {
    return (this.x.length - this.i) * Path.STEP;
  }

  extend(pts: Pt[], side = 0) {
    const raw: Pt[] = [];
    let left = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1];
      const dx = pts[i][0] - ax;
      const dz = pts[i][1] - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      for (; left < len; left += Path.STEP) raw.push([ax + (dx * left) / len - (dz / len) * side, az + (dz * left) / len + (dx / len) * side]);
      left -= len;
    }
    const from = Math.max(0, this.x.length - 5);
    for (const [x, z] of raw) {
      this.x.push(x);
      this.z.push(z);
    }
    // Round the corners, where a lane jumps from one street to the next.
    for (let p = 0; p < 4; p++) {
      for (let i = Math.max(1, from); i < this.x.length - 1; i++) {
        this.x[i] = (this.x[i - 1] + 2 * this.x[i] + this.x[i + 1]) / 4;
        this.z[i] = (this.z[i - 1] + 2 * this.z[i] + this.z[i + 1]) / 4;
      }
    }
  }

  /** Forget what has been driven. */
  trim() {
    if (this.i < 60) return;
    this.x.splice(0, this.i - 10);
    this.z.splice(0, this.i - 10);
    this.i = 10;
  }

  /** Where to aim and how fast to go. */
  follow(car: Vehicle, grip: number) {
    let best = Infinity;
    const from = this.i;
    for (let k = Math.max(0, from - 3); k < Math.min(this.x.length, from + 14); k++) {
      const d = (this.x[k] - car.x) ** 2 + (this.z[k] - car.z) ** 2;
      if (d < best) {
        best = d;
        this.i = k;
      }
    }
    const v = car.speed;
    const last = this.x.length - 1;
    const at = Math.min(last, this.i + Math.max(1, Math.round((5 + v * 0.36) / Path.STEP)));
    let limit = 90;
    for (let k = this.i + 1; k < Math.min(last - 1, this.i + 6 + v * 0.6); k++) {
      const bend = Math.abs(wrapAngle(this.headingAt(k + 1) - this.headingAt(k - 1))) / (2 * Path.STEP);
      if (bend < 0.004) continue;
      const corner = Math.sqrt(grip / bend);
      limit = Math.min(limit, Math.sqrt(corner * corner + 2 * 9 * Math.max(0, (k - this.i - 1) * Path.STEP)));
    }
    return { x: this.x[at], z: this.z[at], limit, off: Math.sqrt(best) };
  }

  headingAt(i: number) {
    const a = clamp(i, 0, this.x.length - 2);
    return Math.atan2(this.x[a + 1] - this.x[a], this.z[a + 1] - this.z[a]);
  }
}
