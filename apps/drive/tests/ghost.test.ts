import { describe, expect, it } from "vitest";
import { STOCK_BUILD } from "@/game/content/cars";
import { Driver } from "@/game/sim/ai";
import { Ghost, GHOST_RATE } from "@/game/sim/ghost";
import { makeRng } from "@/game/sim/math";
import { STEP, World } from "@/game/sim/world";
import { ghostKey, keepGhost, pack, packStore, readGhosts, unpack } from "@/game/state/ghosts";

function trial(skill: number, laps: number, ghost: World["newGhost"] = null, look?: (w: World) => void) {
  const w = new World({ mode: "trial", laps, track: "lantern", reverse: true, build: { ...STOCK_BUILD, body: "tern" }, ghost });
  const bot = new Driver(makeRng(1));
  bot.skill = skill;
  while (w.phase !== "over" && w.time < 400) {
    w.step(bot.race(w.player!.vehicle, w.track, w.entities, STEP, true));
    look?.(w);
  }
  return w;
}

const path: [number, number, number][] = [];
const slow = trial(0.8, 1, null, (w) => path.push([w.time, w.player!.vehicle.x, w.player!.vehicle.z]));
const lap = slow.newGhost!;

describe("ghost", () => {
  it("replays the lap where it was driven", () => {
    const g = new Ghost(lap, slow.track);
    for (let i = 200; i < path.length - 60; i += 97) {
      const [t, x, z] = path[i];
      const p = g.seek(t);
      expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(0.6);
    }
  });

  it("stays small, even with a full set saved", () => {
    const raw = JSON.stringify(pack(lap));
    expect(lap.data.length).toBeLessThan((lap.time + 1) * GHOST_RATE * 3 + 3);
    // Four layouts, five classes.
    expect(raw.length * 20).toBeLessThan(100_000);
  });

  it("shows a faster driver ahead and a slower one behind", () => {
    let gap = 0;
    trial(0.95, 1, lap, (w) => w.phase === "running" && w.time > 40 && w.time < 41 && (gap = w.ghostGap));
    expect(gap).toBeLessThan(-0.5);
    trial(0.7, 1, lap, (w) => w.phase === "running" && w.time > 40 && w.time < 41 && (gap = w.ghostGap));
    expect(gap).toBeGreaterThan(0.5);
  });

  it("is replaced only by a faster lap, and never blocks the road", () => {
    const quick = trial(0.95, 2, lap);
    expect(quick.newGhost!.time).toBeLessThan(lap.time);
    expect(quick.newGhost!.time).toBeCloseTo(quick.player!.bestLap, 5);
    expect(trial(0.7, 1, lap).newGhost).toBeNull();
    expect(quick.entities).toHaveLength(1);
  });

  it("survives saving, one for each track, direction and class", () => {
    const key = ghostKey("lantern-r", "tern");
    expect(key).toBe("lantern-r/C");
    const store = keepGhost({}, key, lap)!;
    const back = unpack(readGhosts(JSON.stringify(packStore(store)))[key])!;
    expect(back.data).toEqual(lap.data);
    expect(back.time).toBeCloseTo(lap.time, 2);
    expect(keepGhost(store, key, { ...lap, time: lap.time + 1 })).toBeNull();
    expect(keepGhost(store, ghostKey("lantern", "tern"), lap)).toHaveProperty("lantern/C");
  });

  it("ignores rubbish", () => {
    for (const raw of [null, "", "{", "[]", '{"version":9}', '{"version":1,"laps":{"x":1,"harbour/C":{"time":5}}}']) expect(readGhosts(raw)).toEqual({});
  });
});
