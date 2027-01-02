import { describe, expect, it } from "vitest";
import { STOCK_BUILD, specFor } from "@/game/content/cars";
import { getTrack } from "@/game/sim/track";
import { collideVehicles, idleControls, Vehicle, type Controls } from "@/game/sim/vehicle";

const DT = 1 / 120;
const track = getTrack();
const car = (s = track.startS, lateral = 0) => {
  const v = new Vehicle(specFor(STOCK_BUILD), track);
  v.place(s, lateral);
  return v;
};
const run = (v: Vehicle, seconds: number, c: Partial<Controls>) => {
  const input = { ...idleControls(), ...c };
  for (let i = 0; i < seconds / DT; i++) v.step(DT, input);
};

describe("vehicle", () => {
  it("accelerates, then brakes to a stop without rolling back", () => {
    const v = car();
    run(v, 3, { throttle: 1 });
    expect(v.speed).toBeGreaterThan(28);
    let stopped = false;
    for (let i = 0; i < 400 && !stopped; i++) {
      v.step(DT, { ...idleControls(), brake: 1 });
      stopped = v.forward <= 0.6;
    }
    expect(stopped).toBe(true);
  });

  it("goes faster with nitro and empties the bottle", () => {
    const a = car();
    const b = car();
    run(a, 3, { throttle: 1 });
    run(b, 3, { throttle: 1, nitro: true });
    expect(b.speed).toBeGreaterThan(a.speed + 4);
    expect(b.nitro).toBeLessThan(0.3);
  });

  it("steers right for positive input", () => {
    const v = car();
    run(v, 1.2, { throttle: 1 });
    const before = v.road.lateral;
    run(v, 0.6, { throttle: 1, steer: 1 });
    expect(v.road.lateral).toBeGreaterThan(before + 0.5);
  });

  it("changes direction quickly, and builds brake pressure instead of snapping", () => {
    const v = car(track.startS - 100);
    run(v, 2.5, { throttle: 1 });
    run(v, 0.25, { throttle: 0.5, steer: 1 });
    expect(v.yawRate).toBeGreaterThan(0.1);
    run(v, 0.3, { throttle: 0.5, steer: -1 });
    expect(v.yawRate).toBeLessThan(-0.1);
    const b = car(track.startS - 100);
    run(b, 2.5, { throttle: 1 });
    const v0 = b.speed;
    run(b, 0.05, { brake: 1 });
    const early = (v0 - b.speed) / 0.05;
    const v1 = b.speed;
    run(b, 0.2, { brake: 1 });
    expect((v1 - b.speed) / 0.2).toBeGreaterThan(early * 1.5);
  });

  it("drifts on the handbrake, holds speed, refills nitro and recovers", () => {
    const v = car(track.startS - 40, -5);
    v.nitro = 0;
    run(v, 2.4, { throttle: 1 });
    v.nitro = 0;
    const entry = v.speed;
    run(v, 0.3, { throttle: 1, steer: 1, handbrake: true });
    expect(v.drifting).toBe(true);
    run(v, 0.35, { throttle: 1, steer: 0.6 });
    expect(Math.abs(v.slip)).toBeGreaterThan(0.15);
    expect(v.speed).toBeGreaterThan(entry * 0.8);
    expect(v.nitro).toBeGreaterThan(0.02);
    run(v, 1.4, { throttle: 1, steer: -0.7 });
    run(v, 1, { throttle: 1 });
    expect(Math.abs(v.slip)).toBeLessThan(0.2);
  });

  it("never leaves the road, whatever the player does", () => {
    const v = car();
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 200; k++) {
      run(v, 0.5, {
        throttle: rnd() > 0.2 ? 1 : 0,
        brake: rnd() > 0.8 ? 1 : 0,
        steer: rnd() * 2 - 1,
        handbrake: rnd() > 0.7,
        nitro: rnd() > 0.5,
      });
      expect(Math.abs(v.road.lateral)).toBeLessThan(track.halfWidth);
      expect(Number.isFinite(v.x + v.z + v.heading)).toBe(true);
    }
  });

  it("trades momentum in a car to car hit", () => {
    const a = car(track.startS, 0);
    const b = car(track.startS + 3.6, 0);
    a.vx = Math.sin(a.heading) * 20;
    a.vz = Math.cos(a.heading) * 20;
    const hit = collideVehicles(a, b);
    expect(hit?.force).toBeGreaterThan(10);
    expect(b.speed).toBeGreaterThan(5);
    expect(a.speed).toBeLessThan(16);
  });
});
