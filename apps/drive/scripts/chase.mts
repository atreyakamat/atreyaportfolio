// Headless chase report. Run: npx tsx scripts/chase.mts [--all]
import { PursuitWorld } from "../src/game/sim/pursuit";
import { STEP } from "../src/game/sim/world";
import { Driver } from "../src/game/sim/ai";
import { makeRng } from "../src/game/sim/math";
import { STOCK_BUILD } from "../src/game/content/cars";
const sum = new Map<string, string[]>();
for (const slip of [0, 9, 6]) for (const lvl of [0, 2]) for (const skill of [0.75, 0.92]) for (const seed of [1, 2, 3, 4, 5]) {
  const parts = { engine: lvl, gearbox: lvl, tyres: lvl, brakes: lvl, nitro: lvl };
  const w = new PursuitWorld({ mode: "pursuit", seed, traffic: true, build: { ...STOCK_BUILD, parts } });
  const bot = new Driver(makeRng(3)); bot.skill = skill;
  let blocks = 0, spikes = 0, maxBust = 0, resets = 0;
  while (w.phase !== "over" && w.time < 300) {
    // `slip` makes the bot crash into a wall every so many seconds.
    const c = bot.race(w.player!.vehicle, w.track, w.entities, STEP, true);
    if (slip && w.time % slip < 0.9) Object.assign(c, { steer: 1, throttle: 0.6, handbrake: w.time % slip < 0.5 });
    w.step(c);
    maxBust = Math.max(maxBust, w.pursuit.bust);
    for (const e of w.events) { if (e.type === "roadblock") blocks++; if (e.type === "spiked") spikes++; if (e.type === "reset") resets++; }
    w.events.length = 0;
  }
  const p = w.pursuit;
  const key = `slip ${slip} parts ${lvl} skill ${skill}`;
  sum.set(key, [...(sum.get(key) ?? []), `${p.state}@${w.time.toFixed(0)}s/heat${p.heat}`]);
  if (process.argv.includes("--all")) console.log(`slip ${slip} parts ${lvl} skill ${skill} seed ${seed}: ${p.state} t=${w.time.toFixed(0)} heat=${p.heat} takedowns=${p.takedowns} blocks=${blocks} spikes=${spikes} maxBust=${maxBust.toFixed(2)} resets=${resets} cars=${w.entities.length}`);
}

for (const [k, v] of sum) console.log(k.padEnd(28), v.join("  "));
