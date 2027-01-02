// Can every career event be won? Run: npx tsx scripts/career.mts
// A keyboard-like driver plays each event in the loan car, five times.
import { award, careerBuild, careerWorld, didWin } from "../src/game/career";
import { CHAPTERS, chapterOf, eventInfo, EVENTS } from "../src/game/content/career";
import { Driver } from "../src/game/sim/ai";
import { makeRng } from "../src/game/sim/math";
import { createWorld } from "../src/game/sim/pursuit";
import { idleControls } from "../src/game/sim/vehicle";
import { STEP, type Difficulty } from "../src/game/sim/world";
import { newSave } from "../src/game/state/save";

const at = process.argv.indexOf("--job");
if (at > 0) {
  const e = eventInfo(process.argv[at + 1])!;
  // By the time a rival will race you, three events have been won, with their parts.
  let save = newSave();
  if (e.kind === "duel") for (const x of chapterOf(e.id).events.slice(0, 3)) save = award(save, x.id).save;
  for (const difficulty of ["easy", "normal", "hard"] as Difficulty[]) {
    let won = 0;
    const laps: number[] = [];
    for (let seed = 1; seed <= 5; seed++) {
      const w = createWorld({ ...careerWorld(e), build: careerBuild(save, e.id, null), traffic: e.kind !== "trial", difficulty, seed });
      const bot = new Driver(makeRng(seed));
      bot.skill = 0.88;
      let keys = idleControls();
      let wait = 0;
      while (w.phase !== "over" && w.time < 400) {
        const c = bot.race(w.player!.vehicle, w.track, w.entities, STEP, true);
        wait -= STEP;
        if (wait <= 0) {
          wait = 0.13;
          keys = { ...c, steer: Math.abs(c.steer) < 0.14 ? 0 : Math.sign(c.steer) * (Math.abs(c.steer) < 0.5 ? 0.5 : 1), throttle: c.throttle > 0.3 ? 1 : 0, brake: c.brake > 0.25 ? 1 : 0 };
        }
        w.step(keys);
        w.events.length = 0;
      }
      if (didWin(w, e)) won++;
      laps.push(w.player!.bestLap);
    }
    console.log(JSON.stringify({ id: e.id, difficulty, won, lap: Math.min(...laps) }));
  }
} else {
  const { runInPool } = await import("./pool.mjs");
  const rows = await runInPool(EVENTS.map((e) => ["scripts/career.mts", "--job", e.id]));
  console.log("Wins out of 5 in the loan car on Easy, Normal, Hard");
  for (const c of CHAPTERS) for (const e of c.events) {
    const of = (d: string) => rows.find((r) => r.id === e.id && r.difficulty === d);
    console.log(`  ${c.cls} ${e.id.padEnd(13)} ${e.kind.padEnd(8)} ${of("easy")?.won} ${of("normal")?.won} ${of("hard")?.won}${e.kind === "trial" ? `   best lap ${of("normal")?.lap.toFixed(1)}, target ${e.target}` : ""}`);
  }
}
