import { STOCK_BUILD } from "@/game/content/cars";
import type { CITIES } from "@/game/content/cities";
import { Driver } from "@/game/sim/ai";
import { makeRng } from "@/game/sim/math";
import { Path } from "@/game/sim/path";
import { createWorld } from "@/game/sim/pursuit";
import type { RoamWorld } from "@/game/sim/roam";
import { idleControls } from "@/game/sim/vehicle";
import { STEP, type GameEvent } from "@/game/sim/world";

export const start = (track: (typeof CITIES)[number]["id"], extra = {}) =>
  createWorld({ mode: "drive", track, build: STOCK_BUILD, traffic: true, seed: 4, ...extra }) as RoamWorld;
export const run = (w: RoamWorld, seconds: number, drive: () => ReturnType<typeof idleControls>) => {
  const out: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    w.step(drive());
    out.push(...w.events.splice(0));
  }
  return out;
};
/** Drive the player along the streets to a spot. */
export function goTo(w: RoamWorld, x: number, z: number, most = 150, pace = 24) {
  const bot = new Driver(makeRng(1));
  const car = w.player!.vehicle;
  const path = new Path([[car.x, car.z], ...w.city.net.route(car.x, car.z, x, z)]);
  const out: GameEvent[] = [];
  for (let t = 0; t < most && Math.hypot(car.x - x, car.z - z) > 6; t += STEP) {
    const to = path.follow(car, 9);
    w.step(bot.steerTo(car, to.x, to.z, Math.min(pace, to.limit), STEP));
    out.push(...w.events.splice(0));
  }
  return out;
}
