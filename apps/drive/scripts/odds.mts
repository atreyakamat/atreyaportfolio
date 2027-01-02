// How often a keyboard-like driver wins. Run: npx tsx scripts/odds.mts
// The driver reacts every 0.13 s and can only press keys fully.
import { STOCK_BUILD, type BodyId } from "../src/game/content/cars";
import { Driver } from "../src/game/sim/ai";
import { makeRng } from "../src/game/sim/math";
import { homeTracks } from "../src/game/sim/track";
import { idleControls } from "../src/game/sim/vehicle";
import { STEP, World, type Difficulty } from "../src/game/sim/world";

const CARS: BodyId[] = ["wrasse", "skua", "needle", "garfish", "fulmar"];
const at = process.argv.indexOf("--job");
if (at > 0) {
  const [difficulty, parts, body] = process.argv.slice(at + 1) as [Difficulty, string, BodyId];
  const n = Number(parts);
  for (const t of homeTracks()) for (const seed of [1, 2]) {
    const w = new World({ mode: "race", laps: 2, traffic: true, seed, difficulty, track: t.id, reverse: t.key !== t.id, build: { ...STOCK_BUILD, body, parts: { engine: n, gearbox: n, tyres: n, brakes: n, nitro: n } } });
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
    const best = Math.min(...w.racers.filter((r) => r.kind === "rival").map((r) => r.finishTime || Infinity));
    console.log(JSON.stringify({ difficulty, parts: n, body, track: t.key, place: w.player!.place, time: w.player!.finishTime, best }));
  }
} else {
  const { runInPool } = await import("./pool.mjs");
  const jobs = [];
  for (const [d, p] of [["easy", 0], ["normal", 0], ["normal", 2], ["hard", 0], ["hard", 1], ["hard", 3]] as const) for (const b of CARS) jobs.push(["scripts/odds.mts", "--job", d, String(p), b]);
  const rows = await runInPool(jobs);
  for (const [d, p] of [["easy", 0], ["normal", 0], ["normal", 2], ["hard", 0], ["hard", 1], ["hard", 3]] as const) {
    const all = rows.filter((r) => r.difficulty === d && r.parts === p);
    const by = CARS.map((b) => `${b} ${all.filter((r) => r.body === b && r.place === 1).length}`).join(", ");
    const mean = all.reduce((a, r) => a + r.place, 0) / all.length;
    console.log(`${d}, parts ${p}: won ${all.filter((r) => r.place === 1).length} of ${all.length}, average place ${mean.toFixed(1)} (${by})`);
  }
}
