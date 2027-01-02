// Solo laps for every car. Run: npx tsx scripts/balance.mts [--write]
// --write adjusts src/game/content/tune.ts until each class laps evenly.
import { writeFileSync } from "node:fs";
import { BODIES, CLASSES, specFor, STOCK_BUILD, type BodyId, type VehicleSpec } from "../src/game/content/cars";
import { TUNE } from "../src/game/content/tune";
import { Driver } from "../src/game/sim/ai";
import { makeRng } from "../src/game/sim/math";
import { homeTracks, type Track } from "../src/game/sim/track";
import { Vehicle, idleControls } from "../src/game/sim/vehicle";

/** Pace gap between neighbouring classes. */
const STEP = 0.955;
const DT = 1 / 120;
const tracks: Track[] = homeTracks();

/** One flying lap, timed from the second crossing of the line. */
export function lap(spec: VehicleSpec, track: Track) {
  const car = new Vehicle(spec, track);
  car.place(track.startS - 160, 0);
  const bot = new Driver(makeRng(3));
  bot.skill = 0.92;
  let gone = -160;
  let slow = 0;
  let from = -1;
  for (let t = 0; t < 260; t += DT) {
    const s = car.road.s;
    car.step(DT, t < 0.2 ? idleControls() : bot.race(car, track, [], DT, true));
    gone += track.deltaS(s, car.road.s);
    if (t > 5 && car.speed < 3) slow += DT;
    if (from < 0 && gone >= 0) from = t;
    if (gone >= track.length) return { time: t - from, slow };
  }
  return { time: 999, slow };
}

const k: Record<string, number> = { ...TUNE };
const spec = (id: BodyId, now: number) => {
  const s = specFor({ ...STOCK_BUILD, body: id, spoiler: "none" });
  const was = TUNE[id] ?? 1;
  const f = now / was;
  return { ...s, accel: s.accel * f, grip: s.grip * f, traction: s.traction * f, topSpeed: (s.topSpeed / (1 + (was - 1) * 0.6)) * (1 + (now - 1) * 0.6) };
};
const mean = (id: BodyId, pace = k[id] ?? 1) => {
  const l = tracks.map((t) => lap(spec(id, pace), t));
  return { time: l.reduce((a, b) => a + b.time, 0) / l.length, slow: Math.max(...l.map((x) => x.slow)), each: l.map((x) => x.time) };
};

const write = process.argv.includes("--write");
if (write) {
  // The Skua as first designed sets class C; other classes step away from it.
  const base = mean("skua", 1).time;
  for (const b of BODIES) {
    const goal = base * STEP ** (CLASSES.indexOf(b.cls) - 1);
    let last = { x: k[b.id] ?? 1, y: mean(b.id).time };
    for (let i = 0; i < 6 && Math.abs(last.y / goal - 1) > 0.003; i++) {
      const x = last.x * (last.y / goal) ** 1.6;
      k[b.id] = x;
      last = { x, y: mean(b.id).time };
    }
    k[b.id] = Math.round(last.x * 1000) / 1000;
  }
  const rows = BODIES.map((b) => `  ${b.id}: ${k[b.id]},`).join("\n");
  writeFileSync("src/game/content/tune.ts", `import type { BodyId } from "./cars";\n\n/** Pace of each car, written by scripts/balance.mts. */\nexport const TUNE: Partial<Record<BodyId, number>> = {\n${rows}\n};\n`);
}
for (const cls of CLASSES) {
  const rows = BODIES.filter((b) => b.cls === cls).map((b) => ({ b, ...mean(b.id) }));
  const times = rows.map((r) => r.time);
  const spread = Math.max(...times) / Math.min(...times) - 1;
  console.log(`${cls}  spread ${(spread * 100).toFixed(1)}%`);
  for (const r of rows) console.log(`   ${r.b.name.padEnd(10)} ${r.time.toFixed(2)}s  ${r.each.map((t) => t.toFixed(1)).join(" ")}  pace ${(k[r.b.id] ?? 1).toFixed(3)}  slow ${r.slow.toFixed(1)}s`);
}
