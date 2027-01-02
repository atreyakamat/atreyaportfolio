// Numbers behind how a car feels. Run: npx tsx scripts/feel.mts [body]
import { specFor, STOCK_BUILD, type BodyId } from "../src/game/content/cars";
import { getTrack } from "../src/game/sim/track";
import { idleControls, Vehicle, type Controls } from "../src/game/sim/vehicle";

const DT = 1 / 120;
const track = getTrack();
const make = (speed: number) => {
  const v = new Vehicle(specFor({ ...STOCK_BUILD, body: (process.argv[2] ?? "skua") as BodyId, spoiler: "none" }), track);
  v.place(track.startS - 100, 0);
  v.vx = Math.sin(v.heading) * speed;
  v.vz = Math.cos(v.heading) * speed;
  return v;
};
const run = (v: Vehicle, c: Partial<Controls>, until: () => boolean, max = 6) => {
  let t = 0;
  for (; t < max && !until(); t += DT) v.step(DT, { ...idleControls(), ...c });
  return t;
};
const ms = (t: number) => `${Math.round(t * 1000)} ms`;
for (const speed of [15, 35, 55]) {
  const v = make(speed);
  const full = Math.min(speed / 5.5, v.spec.grip / speed, 2.1);
  const turn = run(v, { throttle: 0.6, steer: 1 }, () => v.yawRate > full * 0.8);
  const flip = run(v, { throttle: 0.6, steer: -1 }, () => v.yawRate < -full * 0.6);
  console.log(`steer at ${speed} m/s: 80% turn in ${ms(turn)}, left to right in ${ms(flip)}`);
}
{
  const v = make(35);
  const enter = run(v, { throttle: 1, steer: 1, handbrake: true }, () => Math.abs(v.slip) > 0.2);
  const before = v.speed;
  run(v, { throttle: 1, steer: 0.3 }, () => false, 0.5);
  const exit = run(v, { throttle: 1, steer: -0.6 }, () => !v.drifting && Math.abs(v.slip) < 0.06);
  console.log(`drift: in ${ms(enter)}, straight again ${ms(exit)} after counter-steer, speed kept ${Math.round((v.speed / before) * 100)}%`);
}
{
  const v = make(45);
  const s = v.road.s;
  const t = run(v, { brake: 1 }, () => v.speed < 1);
  console.log(`brake 162 to 0 km/h: ${track.deltaS(s, v.road.s).toFixed(1)} m in ${t.toFixed(2)} s`);
}
