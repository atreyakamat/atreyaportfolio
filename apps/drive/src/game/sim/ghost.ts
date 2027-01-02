import type { BodyId } from "../content/cars";
import { clamp, wrapAngle } from "./math";
import type { Track } from "./track";
import type { Vehicle } from "./vehicle";

/** Samples a second. Three bytes each, so a 90 second lap is under 3 KB. */
export const GHOST_RATE = 8;
const D_UNIT = 0.1;
const SIDE_UNIT = 0.1;
const TURN_UNIT = Math.PI / 127;

/** One saved lap. */
export interface GhostLap {
  time: number;
  body: BodyId;
  paint: string;
  /** Distance at the first sample, metres from the line. */
  from: number;
  /** Forward step, sideways position and nose angle for each sample. */
  data: Int8Array;
}

export interface GhostPose {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
}

/** Writes down a lap as it is driven. */
export class GhostRecorder {
  private bytes: number[] = [];
  private from = 0;
  private reached = 0;
  private next = 0;

  start() {
    this.bytes = [];
    this.next = 0;
  }

  /** `t` is seconds into the lap and `d` metres past the line. */
  feed(t: number, d: number, car: Vehicle) {
    while (t >= this.next / GHOST_RATE) {
      if (this.next === 0) this.from = this.reached = d;
      // Rounding is carried forward, so error never adds up.
      const step = clamp(Math.round((d - this.reached) / D_UNIT), -127, 127);
      this.reached += step * D_UNIT;
      this.bytes.push(
        step,
        clamp(Math.round(car.road.lateral / SIDE_UNIT), -127, 127),
        clamp(Math.round(wrapAngle(car.heading - car.road.heading) / TURN_UNIT), -127, 127),
      );
      this.next++;
    }
  }

  finish(time: number, body: BodyId, paint: string): GhostLap {
    return { time, body, paint, from: this.from, data: Int8Array.from(this.bytes) };
  }
}

/** Plays a saved lap back. Has no body, so nothing can hit it. */
export class Ghost {
  readonly pose: GhostPose = { x: 0, y: 0, z: 0, heading: 0, speed: 0 };
  /** Distance at each sample. */
  private readonly d: Float32Array;

  constructor(
    readonly lap: GhostLap,
    private readonly track: Track,
  ) {
    const n = Math.floor(lap.data.length / 3);
    this.d = new Float32Array(n);
    let d = lap.from;
    for (let i = 0; i < n; i++) this.d[i] = d += lap.data[i * 3] * D_UNIT;
  }

  /** Move to `t` seconds into the lap. */
  seek(t: number) {
    const n = this.d.length;
    if (!n) return this.pose;
    const at = clamp(t * GHOST_RATE, 0, n - 1);
    const i = Math.min(n - 1, Math.floor(at));
    const j = Math.min(n - 1, i + 1);
    const k = at - i;
    const b = this.lap.data;
    const mix = (c: number) => b[i * 3 + c] + (b[j * 3 + c] - b[i * 3 + c]) * k;
    const p = this.track.pointAt(this.track.startS + this.d[i] + (this.d[j] - this.d[i]) * k, mix(1) * SIDE_UNIT);
    const turn = b[i * 3 + 2] * TURN_UNIT + wrapAngle((b[j * 3 + 2] - b[i * 3 + 2]) * TURN_UNIT) * k;
    this.pose.x = p.x;
    this.pose.y = p.y;
    this.pose.z = p.z;
    this.pose.heading = p.heading + turn;
    this.pose.speed = (this.d[j] - this.d[i]) * GHOST_RATE;
    return this.pose;
  }

  /** Seconds the saved lap took to get this far. */
  timeAt(d: number) {
    let lo = 0;
    let hi = this.d.length - 1;
    if (hi < 1 || d <= this.d[0]) return 0;
    if (d >= this.d[hi]) return this.lap.time;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.d[mid] <= d) lo = mid;
      else hi = mid;
    }
    return (lo + clamp((d - this.d[lo]) / Math.max(0.01, this.d[hi] - this.d[lo]), 0, 1)) / GHOST_RATE;
  }
}
