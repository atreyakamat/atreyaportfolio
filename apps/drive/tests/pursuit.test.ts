import { describe, expect, it } from "vitest";
import { STOCK_BUILD } from "@/game/content/cars";
import { settle } from "@/game/rules";
import { Driver } from "@/game/sim/ai";
import { makeRng } from "@/game/sim/math";
import { COPS_AT, PursuitWorld, createWorld } from "@/game/sim/pursuit";
import { idleControls } from "@/game/sim/vehicle";
import { STEP, type GameEvent } from "@/game/sim/world";
import { newSave } from "@/game/state/save";

function chase(seed: number, seconds: number, level = 0, drive = true) {
  const parts = { engine: level, gearbox: level, tyres: level, brakes: level, nitro: level };
  const w = new PursuitWorld({ mode: "pursuit", seed, traffic: true, build: { ...STOCK_BUILD, parts } });
  const bot = new Driver(makeRng(3));
  const log: GameEvent[] = [];
  let most = 0;
  while (w.phase !== "over" && w.time < seconds) {
    w.step(drive ? bot.race(w.player!.vehicle, w.track, w.entities, STEP, true) : idleControls());
    most = Math.max(most, w.pursuit.cops);
    log.push(...w.events.splice(0));
  }
  return { w, log, most };
}

describe("police", () => {
  it("raises heat in order and brings more cars", () => {
    const { w, log, most } = chase(1, 150);
    const levels = log.flatMap((e) => (e.type === "heat" ? [e.level] : []));
    expect(levels).toEqual([2, 3, 4, 5]);
    expect(w.pursuit.heat).toBe(5);
    expect(most).toBeGreaterThanOrEqual(3);
    expect(most).toBeLessThanOrEqual(COPS_AT[5] + 3);
    expect(log.some((e) => e.type === "roadblock")).toBe(true);
  });

  it("arrests a player who sits still", () => {
    const { w, log } = chase(2, 90, 0, false);
    expect(w.pursuit.state).toBe("busted");
    expect(log.filter((e) => e.type === "busted")).toHaveLength(1);
    const { result } = settle(w, { ...newSave(), records: { ...newSave().records, races: 3 } });
    expect(result.good).toBe(false);
    expect(result.cash).toBeLessThanOrEqual(0);
  });

  it("can be escaped in a tuned car, and that pays", () => {
    const runs = [1, 2, 3, 4, 5, 6].map((s) => chase(s, 200, 2).w);
    const away = runs.filter((w) => w.pursuit.state === "escaped");
    expect(away.length).toBeGreaterThan(1);
    for (const w of away) expect(settle(w, newSave()).result.cash).toBeGreaterThan(300);
  });

  it("only makes a police world for police mode", () => {
    expect(createWorld({ mode: "pursuit" }).pursuit).not.toBeNull();
    expect(createWorld({ mode: "race" }).pursuit).toBeNull();
  });
});
