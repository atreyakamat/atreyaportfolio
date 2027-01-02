import { describe, expect, it } from "vitest";
import { Driver } from "@/game/sim/ai";
import { makeRng } from "@/game/sim/math";
import { idleControls } from "@/game/sim/vehicle";
import { STEP, World, type GameEvent } from "@/game/sim/world";

function race(difficulty: "easy" | "normal" | "hard", traffic: boolean) {
  const w = new World({ mode: "race", laps: 2, difficulty, traffic, seed: 5 });
  const bot = new Driver(makeRng(1));
  const log: GameEvent[] = [];
  while (w.time < 300 && w.racers.some((r) => !r.finishTime)) {
    const c = w.phase === "running" ? bot.race(w.player!.vehicle, w.track, w.entities, STEP, true) : idleControls();
    w.step(c);
    log.push(...w.events.splice(0));
  }
  return { w, log };
}

describe("race", () => {
  it.each(["easy", "normal", "hard"] as const)("every car finishes on %s", (difficulty) => {
    const { w, log } = race(difficulty, true);
    expect(w.racers).toHaveLength(4);
    for (const r of w.racers) expect(r.finishTime).toBeGreaterThan(100);
    expect(w.racers.map((r) => r.place).sort()).toEqual([1, 2, 3, 4]);
    expect(log.filter((e) => e.type === "count")).toHaveLength(3);
    expect(log.filter((e) => e.type === "lap" && e.id === w.player!.id)).toHaveLength(2);
  });

  it("does not count a lap for reversing over the line", () => {
    const w = new World({ mode: "trial", laps: 2 });
    while (w.phase === "countdown") w.step(idleControls());
    const c = { ...idleControls(), throttle: 1 };
    for (let i = 0; i < 300; i++) w.step(c);
    for (let i = 0; i < 1500; i++) w.step({ ...idleControls(), brake: 1 });
    for (let i = 0; i < 400; i++) w.step(c);
    expect(w.player!.lap).toBe(1);
    expect(w.player!.lastLap).toBe(0);
  });

  it("is repeatable from the same seed", () => {
    const a = race("normal", false).w.racers.map((r) => r.finishTime);
    const b = race("normal", false).w.racers.map((r) => r.finishTime);
    expect(a).toEqual(b);
  });
});
