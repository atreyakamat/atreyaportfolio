import { describe, expect, it } from "vitest";
import { award, careerBuild, careerWorld, carsFor, chapterOpen, currentChapter, didWin, eventOpen } from "@/game/career";
import { CHAPTERS, EVENTS, eventInfo } from "@/game/content/career";
import { CARDS } from "@/game/content/rivals";
import { BODIES, bodyInfo } from "@/game/content/cars";
import { settleCareer } from "@/game/rules";
import { Driver } from "@/game/sim/ai";
import { makeRng } from "@/game/sim/math";
import { createWorld } from "@/game/sim/pursuit";
import { STEP } from "@/game/sim/world";
import { newSave, readSave } from "@/game/state/save";

function play(id: string, skill: number, seed = 1) {
  const e = eventInfo(id)!;
  const save = newSave();
  const w = createWorld({ ...careerWorld(e), build: careerBuild(save, id, null), traffic: false, seed });
  const bot = new Driver(makeRng(seed));
  bot.skill = skill;
  while (w.phase !== "over" && w.time < 300) w.step(bot.race(w.player!.vehicle, w.track, w.entities, STEP, true));
  return { w, e, save };
}

describe("career", () => {
  it("has five chapters, one rival each, and mixes event kinds", () => {
    expect(CHAPTERS.map((c) => c.cls)).toEqual(["D", "C", "B", "A", "S"]);
    expect(new Set(CARDS.map((r) => r.name)).size).toBe(5);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
    for (const c of CHAPTERS) {
      expect(new Set(c.events.map((e) => e.kind))).toEqual(new Set(["race", "trial", "pursuit", "duel"]));
      expect(bodyInfo(c.rival.car).cls).toBe(c.cls);
      expect(bodyInfo(c.rival.car).chapter).toBe(c.n);
      expect(bodyInfo(c.loan).cls).toBe(c.cls);
      expect(c.rival.before && c.rival.beaten && c.rival.won).toBeTruthy();
    }
    // Every prize car can be won.
    expect(BODIES.filter((b) => b.chapter > 0).map((b) => b.id).sort()).toEqual(CARDS.map((r) => r.car).sort());
  });

  it("opens events and chapters in order", () => {
    let save = newSave();
    const [low, night] = CHAPTERS;
    const duel = low.events.find((e) => e.kind === "duel")!;
    expect(eventOpen(save, low.events[0])).toBe(true);
    expect(eventOpen(save, duel)).toBe(false);
    expect(chapterOpen(save, 2)).toBe(false);
    for (const e of low.events.slice(0, 3)) save = award(save, e.id).save;
    expect(eventOpen(save, duel)).toBe(true);
    expect(eventOpen(save, night.events[0])).toBe(false);
    save = award(save, duel.id).save;
    expect(currentChapter(save)).toBe(2);
    expect(eventOpen(save, night.events[0])).toBe(true);
    expect(save.cars).toContain("puffin");
  });

  it("can be finished from a new save without buying anything", () => {
    let save = newSave();
    for (const c of CHAPTERS) {
      expect(carsFor(save, c.cls, c.loan).length).toBeGreaterThan(0);
      for (const e of c.events) {
        expect(eventOpen(save, e)).toBe(true);
        save = award(save, e.id).save;
      }
    }
    expect(save.career).toHaveLength(EVENTS.length);
    for (const r of CARDS) expect(save.cars).toContain(r.car);
    // And it all survives being saved.
    const back = readSave(JSON.stringify(save));
    expect([...back.cars].sort()).toEqual([...save.cars].sort());
    expect({ ...back, cars: [] }).toEqual({ ...save, cars: [] });
  });

  it("pays prizes once, and fits parts to the whole class", () => {
    const save = newSave();
    const first = award(save, "low-race");
    expect(first.cash).toBe(900);
    for (const b of BODIES) expect(first.save.owned[b.id].tyres).toBe(b.cls === "D" ? 1 : 0);
    expect(first.save.garage.wrasse.parts.tyres).toBe(1);
    const again = award(first.save, "low-race");
    expect(again.cash).toBe(360);
    expect(again.save).toBe(first.save);
    expect(save.career).toEqual([]);
  });

  it("puts the rival on the grid in their own car", () => {
    const w = createWorld({ ...careerWorld(eventInfo("night-duel")!), build: careerBuild(newSave(), "night-duel", null) });
    const r = w.racers[0];
    expect([r.name, r.build!.body]).toEqual(["Osk Halloran", "dunlin"]);
    expect(r.driver!.temper.block).toBeGreaterThan(0.5);
    expect(w.racers).toHaveLength(4);
    expect(new Set(w.racers.map((x) => x.build!.body)).size).toBe(4);
  });

  it("ends a police escape when the time is up", () => {
    const { w, e, save } = play("low-chase", 0.9);
    expect(w.pursuit!.state).toBe("escaped");
    expect(didWin(w, e)).toBe(true);
    const out = settleCareer(w, save, e.id);
    expect(out.save.career).toEqual(["low-chase"]);
    expect(out.result.cash).toBeGreaterThanOrEqual(900);
  });

  it("judges races, trials and duels, and a loss costs nothing", () => {
    const quick = play("low-trial", 0.97);
    expect(didWin(quick.w, quick.e)).toBe(true);
    const slow = play("low-trial", 0.45);
    expect(didWin(slow.w, slow.e)).toBe(false);
    const lost = play("low-duel", 0.5);
    expect(didWin(lost.w, lost.e)).toBe(false);
    const out = settleCareer(lost.w, lost.save, "low-duel");
    expect(out.save).toBe(lost.save);
    expect(out.result.cash).toBeGreaterThanOrEqual(0);
    expect(out.result.career!.quote!.text).toBe(CARDS[0].won);
  });
});
