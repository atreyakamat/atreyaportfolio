import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { specFor, STOCK_BUILD } from "@/game/content/cars";
import { bend, bumperBar, refine } from "@/game/render/dents";
import { Damage } from "@/game/sim/damage";
import { getTrack } from "@/game/sim/track";
import { idleControls, Vehicle } from "@/game/sim/vehicle";
import { STEP, World, type DamageMode } from "@/game/sim/world";

const track = getTrack();
const car = () => {
  const v = new Vehicle(specFor(STOCK_BUILD), track);
  v.place(track.startS, 0);
  v.heading = 1.1;
  return v;
};
/** A point in the car's own space, put into the world. */
const at = (v: Vehicle, left: number, front: number, force: number) => ({
  force,
  x: v.x + Math.cos(v.heading) * left + Math.sin(v.heading) * front,
  y: v.y + 0.5,
  z: v.z - Math.sin(v.heading) * left + Math.cos(v.heading) * front,
});

describe("damage", () => {
  it("dents where the hit landed, pushing inward", () => {
    const v = car();
    const d = new Damage();
    d.hit(v, at(v, 0.3, 2.6, 15));
    d.hit(v, at(v, 1.1, 0.1, 15));
    const [nose, side] = d.dents;
    expect(nose.z).toBeCloseTo(v.spec.length / 2, 2);
    expect(nose.x).toBeCloseTo(0.3, 2);
    expect(nose.nz).toBeLessThan(-0.95);
    expect(side.x).toBeCloseTo(v.spec.width / 2, 2);
    expect(side.nx).toBeLessThan(-0.95);
    expect(d.zones.front).toBeGreaterThan(0);
    expect(d.zones.left).toBeGreaterThan(0);
    expect(d.zones.right).toBe(0);
  });

  it("breaks the lamps on the corner that was hit", () => {
    const v = car();
    const d = new Damage();
    d.hit(v, at(v, 0.9, 2.3, 16));
    expect(d.broken).toEqual({ frontLeft: true, frontRight: false, rearLeft: false, rearRight: false });
  });

  it("ignores taps, loosens bumpers and smokes after heavy hits, and stays bounded", () => {
    const v = car();
    const d = new Damage();
    d.hit(v, at(v, 0, 2.4, 2));
    expect(d.version).toBe(0);
    for (let i = 0; i < 400; i++) d.hit(v, at(v, Math.sin(i * 7.1), Math.cos(i * 3.3) * 2.4, 30));
    expect(d.bumpers.front).toBe("gone");
    expect(d.smoke).toBeGreaterThan(0.5);
    expect(d.dents.length).toBeLessThanOrEqual(22);
    expect(Math.max(...d.dents.map((x) => x.depth))).toBeLessThanOrEqual(0.3);
    expect(d.total).toBeLessThanOrEqual(1);
  });

  it("hangs a bumper before it comes off", () => {
    const v = car();
    const d = new Damage();
    const seen: string[] = [];
    for (let i = 0; i < 20; i++) {
      d.hit(v, at(v, 0, 2.4, 9));
      if (seen.at(-1) !== d.bumpers.front) seen.push(d.bumpers.front);
    }
    expect(seen).toEqual(["fixed", "loose", "gone"]);
    expect(d.bumpers.rear).toBe("fixed");
  });

  const crashed = (damage: DamageMode) => {
    const w = new World({ mode: "drive", damage, seed: 1 });
    const c = { ...idleControls(), throttle: 1, steer: 0 };
    for (let i = 0; i < 120 * 14; i++) w.step({ ...c, steer: i % 480 > 330 ? 1 : 0 });
    const v = w.player!.vehicle;
    v.place(w.track.startS, 0);
    for (let i = 0; i < 120 * 5; i++) w.step(c);
    return { w, speed: v.speed };
  };
  it("changes handling only when asked to", () => {
    const [off, looks, full] = [crashed("off"), crashed("looks"), crashed("full")];
    expect(off.w.player!.damage).toBeNull();
    expect(looks.w.player!.damage!.total).toBeGreaterThan(0.05);
    expect(looks.w.player!.vehicle.wear).toBe(0);
    expect(looks.speed).toBe(off.speed);
    expect(full.w.player!.vehicle.wear).toBeGreaterThan(0.05);
    expect(full.speed).toBeLessThan(off.speed);
    // Repairs are free: the next event starts clean.
    expect(new World({ mode: "drive", damage: "full" }).player!.damage!.total).toBe(0);
    expect(STEP).toBeGreaterThan(0);
  });
});

describe("dented bodywork", () => {
  const soup = refine(new THREE.BoxGeometry(2, 1, 4), 0.3);
  const copy = () => ({ pos: soup.pos.slice(), normal: soup.normal.slice(), uv: soup.uv, color: soup.color.slice() });

  it("cuts long edges and keeps the surface area", () => {
    let area = 0;
    for (let i = 0; i < soup.pos.length; i += 9) {
      const p = [0, 3, 6].map((k) => new THREE.Vector3(...soup.pos.slice(i + k, i + k + 3)));
      expect(Math.max(p[0].distanceTo(p[1]), p[1].distanceTo(p[2]), p[2].distanceTo(p[0]))).toBeLessThanOrEqual(0.3001);
      area += new THREE.Triangle(...(p as [THREE.Vector3, THREE.Vector3, THREE.Vector3])).getArea();
    }
    expect(area).toBeCloseTo(2 * (2 + 8 + 4), 3);
  });

  it("moves metal near the dent only, scratches it, and opens no cracks", () => {
    const to = copy();
    bend(soup, to, [{ x: 1, y: 0.2, z: 1, nx: -1, nz: 0, depth: 0.2 }], true);
    const seen = new Map<string, string>();
    let deepest = 0;
    for (let i = 0; i < soup.pos.length; i += 3) {
      const was = Array.from(soup.pos.slice(i, i + 3));
      const now = Array.from(to.pos.slice(i, i + 3));
      const far = Math.hypot(was[0] - 1, was[2] - 1);
      if (far > 1) expect(now).toEqual(was);
      deepest = Math.max(deepest, was[0] - now[0]);
      const key = was.map((v) => v.toFixed(4)).join();
      const v = now.map((n) => n.toFixed(4)).join();
      expect(seen.get(key) ?? v).toBe(v);
      seen.set(key, v);
      expect(Number.isFinite(to.normal[i])).toBe(true);
    }
    expect(deepest).toBeGreaterThan(0.1);
    expect(deepest).toBeLessThan(0.35);
    expect(Math.min(...to.color)).toBeLessThan(0.5);
  });
});

describe("a bumper that came off", () => {
  it("is a slim painted bar, not a slab", () => {
    for (const dir of [1, -1]) {
      const g = bumperBar(0.9, dir);
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      expect(max.x - min.x).toBeCloseTo(1.8);
      expect(max.y - min.y).toBeLessThan(0.3);
      expect(max.z - min.z).toBeLessThan(0.45);
      for (const v of [...g.attributes.position.array, ...g.attributes.normal.array]) expect(Number.isFinite(v)).toBe(true);
    }
  });
});
