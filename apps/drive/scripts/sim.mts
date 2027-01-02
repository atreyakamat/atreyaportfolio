// Races every car on every track, without graphics. Run: npm run sim [-- --quick]
// Fails if a class is uneven by more than 4% or any car gets stuck.
import { bin } from "./bin.mjs";
import { spawn } from "node:child_process";
import { BODIES, CLASSES, STOCK_BUILD, type BodyId } from "../src/game/content/cars";
import { Driver } from "../src/game/sim/ai";
import { makeRng } from "../src/game/sim/math";
import { allTracks } from "../src/game/sim/track";
import { STEP, World } from "../src/game/sim/world";

const job = process.argv.indexOf("--car");
if (job > 0) {
  // One car on its own process: a full race on every track, against traffic and rivals.
  const id = process.argv[job + 1] as BodyId;
  for (const t of allTracks()) {
  const w = new World({ mode: "race", track: t.id, reverse: t.key !== t.id, laps: 1, difficulty: "normal", traffic: true, seed: 5, build: { ...STOCK_BUILD, body: id, spoiler: "none" } });
  const bot = new Driver(makeRng(3));
  bot.skill = 0.9;
  let slow = 0;
  let resets = 0;
  while (w.time < 260 && !w.player!.finishTime) {
    w.step(w.phase === "running" ? bot.race(w.player!.vehicle, w.track, w.entities, STEP, true) : bot.controls);
    if (w.time > 6 && w.player!.vehicle.speed < 3) slow += STEP;
    for (const e of w.events.splice(0)) if (e.type === "reset" && e.id === w.player!.id) resets++;
  }
  console.log(JSON.stringify({ id, track: t.key, time: w.player!.finishTime, place: w.player!.place, slow, resets }));
  }
} else {
  const { runInPool } = await import("./pool.mjs");
  console.log("Solo laps, average of every track:");
  const solo = await new Promise<string>((done) => {
    let out = "";
    const p = spawn(process.execPath, [bin("tsx/dist/cli.mjs"), "scripts/balance.mts"]);
    p.stdout.on("data", (d) => (out += d));
    p.on("close", () => done(out));
  });
  console.log(solo);
  const rows = await runInPool(BODIES.map((b) => ["scripts/sim.mts", "--car", b.id]));
  let bad = false;
  console.log("One-lap races with traffic and three rivals of the same class (finish time and place):");
  for (const cls of CLASSES) {
    for (const b of BODIES.filter((x) => x.cls === cls)) {
      const cells = allTracks().map((t) => {
        const r = rows.find((x) => x.id === b.id && x.track === t.key);
        const stuck = !r || !r.time || r.slow > 6;
        bad ||= stuck;
        return `${t.key} ${r?.time ? r.time.toFixed(1) : "?"}s #${r?.place}${stuck ? " STUCK" : ""}`;
      });
      console.log(`  ${cls} ${b.name.padEnd(10)} ${cells.join("  ")}`);
    }
  }
  for (const m of solo.matchAll(/^(\w)\s+spread ([\d.]+)%/gm)) if (Number(m[2]) > 4) { bad = true; console.log(`Class ${m[1]} is uneven: ${m[2]}%`); }
  console.log(bad ? "FAILED" : "All cars finish, every class within 4%.");
  process.exit(bad ? 1 : 0);
}
