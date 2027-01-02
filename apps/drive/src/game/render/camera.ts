import * as THREE from "three";
import { clamp, damp, lerp, wrapAngle } from "../sim/math";
import type { Vehicle } from "../sim/vehicle";
import type { TrackPoint } from "../sim/track";

export type CameraMode = "chase" | "far" | "bonnet";
export const CAMERA_MODES: CameraMode[] = ["chase", "far", "bonnet"];

/** Interpolated pose handed to the renderer. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export class CameraRig {
  mode: CameraMode = "chase";
  shake = 0;
  /** Fixed view for screenshots. */
  override: ((cam: THREE.PerspectiveCamera, pose: Pose) => void) | null = null;
  private yaw = 0;
  private dist = 6;
  private height = 2;
  private fov = 62;
  private lag = 0;
  private roll = 0;
  private fresh = true;
  private t = 0;
  private hint = -1;
  /** Share of the full distance there is space for. */
  private room = 1;
  private readonly point: TrackPoint = { s: 0, lateral: 0, heading: 0, index: 0 };

  snap() {
    this.fresh = true;
    this.shake = 0;
  }

  next() {
    this.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(this.mode) + 1) % CAMERA_MODES.length];
    this.fresh = true;
    return this.mode;
  }

  follow(cam: THREE.PerspectiveCamera, car: Vehicle, pose: Pose, dt: number, lookBack: boolean, shakeScale: number) {
    this.t += dt;
    const speed = car.speed;
    const ratio = clamp(speed / car.spec.topSpeed, 0, 1.25);
    // Sit between where the nose points and where the car is going.
    const travel = speed > 6 && car.forward > 0 ? Math.atan2(car.vx, car.vz) : pose.heading;
    const aim = pose.heading + wrapAngle(travel - pose.heading) * 0.55;
    if (this.fresh) {
      this.yaw = aim;
      this.lag = 0;
      this.hint = -1;
    }
    this.yaw += wrapAngle(aim - this.yaw) * damp(car.drifting ? 5 : 8.5, dt);
    this.lag = lerp(this.lag, clamp(car.accelG * 0.045, -0.7, 1.3) + (car.nitroOn ? 0.7 : 0), damp(3, dt));
    this.roll = lerp(this.roll, -car.yawRate * ratio * 0.035, damp(5, dt));

    const far = this.mode === "far";
    const wantDist = (far ? 8.4 : 5.5) + ratio * 0.5 + this.lag;
    const wantHeight = far ? 3.1 : 1.95;
    const wantFov = 60 + ratio * 15 + (car.nitroOn ? 9 : 0);
    if (this.fresh) {
      this.dist = wantDist;
      this.height = wantHeight;
      this.fov = wantFov;
      this.fresh = false;
    }
    this.dist = lerp(this.dist, wantDist, damp(6, dt));
    this.height = lerp(this.height, wantHeight, damp(6, dt));
    this.fov = lerp(this.fov, wantFov, damp(4, dt));

    this.shake = Math.max(0, this.shake - dt * 1.9);
    const rumble = (ratio > 0.75 ? (ratio - 0.75) * 0.05 : 0) + (car.nitroOn ? 0.022 : 0);
    const amp = (this.shake * this.shake * 0.32 + rumble) * shakeScale;
    const sx = Math.sin(this.t * 71) * amp + Math.sin(this.t * 43) * amp * 0.6;
    const sy = Math.sin(this.t * 59 + 1) * amp + Math.sin(this.t * 37) * amp * 0.5;

    if (this.mode === "bonnet" && !lookBack) {
      const f = car.spec.length * 0.12;
      const sin = Math.sin(pose.heading);
      const cos = Math.cos(pose.heading);
      const slope = car.slope;
      cam.position.set(pose.x + sin * f + sx * 0.3, pose.y + 1.18 + sy * 0.3, pose.z + cos * f);
      cam.lookAt(pose.x + sin * 20, pose.y + 1.0 + slope * 19, pose.z + cos * 20);
    } else {
      const yaw = lookBack ? this.yaw + Math.PI : this.yaw;
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      let x = pose.x - sin * this.dist;
      let z = pose.z - cos * this.dist;
      // Keep the lens inside the barriers and under the tunnel roof.
      const track = car.track;
      let floor: number;
      if (car.free) {
        // Come closer rather than look through a building.
        let room = 1;
        for (let t = 0.3; t <= 1; t += 0.1) {
          if (!car.free.walled(pose.x + (x - pose.x) * t, pose.z + (z - pose.z) * t, 0.45)) continue;
          room = Math.max(0.3, t - 0.1);
          break;
        }
        this.room = room < this.room ? room : lerp(this.room, room, damp(3, dt));
        x = pose.x + (x - pose.x) * this.room;
        z = pose.z + (z - pose.z) * this.room;
        floor = car.free.heightAt(x, z);
      } else {
        this.hint = car.road.index;
        const p = track.project(x, z, this.hint, this.point);
        const edge = track.halfWidth - 0.35;
        if (Math.abs(p.lateral) > edge) {
          const over = p.lateral - Math.sign(p.lateral) * edge;
          x += Math.cos(p.heading) * over;
          z -= Math.sin(p.heading) * over;
        }
        floor = track.land?.heightAt(x, z) ?? track.heightAt(p.s);
      }
      const y = Math.max(floor + 0.9, lerp(pose.y, floor, 0.35) + this.height);
      cam.position.set(x + sx * cos, y + sy, z - sx * sin);
      const ahead = far ? 3.5 : 3;
      cam.lookAt(pose.x + sin * ahead, pose.y + (far ? 1.0 : 1.05) + sy * 0.4, pose.z + cos * ahead);
      cam.rotateZ(this.roll);
    }
    if (Math.abs(cam.fov - this.fov) > 0.02) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }

  /** Slow roadside shots behind the main menu. */
  attract(cam: THREE.PerspectiveCamera, car: Vehicle, pose: Pose, time: number) {
    const shot = Math.floor(time / 9);
    const t = (time % 9) / 9;
    const track = car.track;
    const kind = shot % 3;
    cam.fov = 48;
    if (kind === 0) {
      const a = pose.heading + Math.PI * (0.78 + t * 0.5);
      cam.position.set(pose.x + Math.sin(a) * 7.5, pose.y + 1.3 + t * 1.2, pose.z + Math.cos(a) * 7.5);
      this.clampTo(cam, car);
      cam.lookAt(pose.x, pose.y + 0.7, pose.z);
    } else if (kind === 1) {
      const p = track.pointAt(car.road.s - 14 - t * 6, -3 + t * 6);
      cam.position.set(p.x, p.y + 4.4, p.z);
      cam.lookAt(pose.x, pose.y + 0.8, pose.z);
    } else {
      const p = track.pointAt(car.road.s + 16 - t * 9, 6.5);
      cam.position.set(p.x, p.y + 0.8, p.z);
      cam.lookAt(pose.x, pose.y + 0.9, pose.z);
    }
    cam.updateProjectionMatrix();
    this.fresh = true;
  }

  private clampTo(cam: THREE.PerspectiveCamera, car: Vehicle) {
    const p = car.track.project(cam.position.x, cam.position.z, car.road.index, this.point);
    const edge = car.track.halfWidth - 0.5;
    if (Math.abs(p.lateral) > edge) {
      const over = p.lateral - Math.sign(p.lateral) * edge;
      cam.position.x += Math.cos(p.heading) * over;
      cam.position.z -= Math.sin(p.heading) * over;
    }
  }
}
