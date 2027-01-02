// Drives the open cities without graphics: a bot runs errands for five minutes in each while traffic flows.
// Run: npx tsx scripts/roam.mts   Fails if the bot or the traffic keeps getting stuck.
import { STOCK_BUILD } from "../src/game/content/cars";
import { CITIES } from "../src/game/content/cities";
import { Driver } from "../src/game/sim/ai";
import type { CityId } from "../src/game/sim/city";
import { makeRng } from "../src/game/sim/math";
import { Path } from "../src/game/sim/path";
import { RoamWorld } from "../src/game/sim/roam";
import { STEP } from "../src/game/sim/world";

const job = process.argv.indexOf("--city");
if (job > 0) {
  const id = process.argv[job + 1] as CityId;
  const w = new RoamWorld({ mode: "drive", track: id, build: STOCK_BUILD, traffic: true, seed: 11 });
  const rng = makeRng(5);
  const bot = new Driver(makeRng(2));
  const car = w.player!.vehicle;
  const { nodes } = w.city.net;
  let to = nodes[0];
  let path = new Path([[0, 0], [1, 0]]);
  const next = () => {
    to = nodes[Math.floor(rng() * nodes.length)];
    path = new Path([[car.x, car.z], ...w.city.net.route(car.x, car.z, to.x, to.z)], w.city.def.drive === "left" ? -2.4 : 2.4);
  };
  next();
  const count: Record<string, number> = {};
  let trips = 0, metres = 0, still = 0, jam = 0, seen = 0, off = 0, back = 0;
  const t0 = performance.now();
  for (let t = 0; t < 300; t += STEP) {
    const at = path.follow(car, 8);
    if (still > 4 && back <= 0) back = 1.4;
    const c = bot.steerTo(car, at.x, at.z, Math.min(27, at.limit), STEP);
    if (back > 0) {
      back -= STEP;
      Object.assign(c, { throttle: 0, brake: 1, steer: -c.steer });
      if (back <= 0) { still = 0; next(); }
    }
    w.step(c);
    metres += car.speed * STEP;
    still = car.speed < 1.5 ? still + STEP : Math.max(0, still - STEP);
    if (Math.hypot(car.x - to.x, car.z - to.z) < 12) { trips++; next(); }
    for (const e of w.events.splice(0)) count[e.type] = (count[e.type] ?? 0) + 1;
    if (Math.round(t / STEP) % 60 === 0) for (const e of w.entities) if (e.kind === "traffic" && e.active) {
      seen++;
      if (e.vehicle.speed < 1) jam++;
      if (w.city.kerbAt(e.vehicle.x, e.vehicle.z) > 1.5) off++;
    }
  }
  const ms = (performance.now() - t0) / (300 / STEP);
  console.log(JSON.stringify({ id, trips, km: +(metres / 1000).toFixed(1), resets: count.reset ?? 0, jam: +((jam / seen) * 100).toFixed(1), off: +((off / seen) * 100).toFixed(1), ms: +ms.toFixed(3), count }));
} else {
  const { runInPool } = await import("./pool.mjs");
  const rows = await runInPool(CITIES.map((c) => ["scripts/roam.mts", "--city", c.id]));
  let bad = false;
  for (const c of CITIES) {
    const r = rows.find((x: { id: string }) => x.id === c.id);
    const fail = !r || r.trips < 5 || r.resets > 6 || r.jam > 35 || r.off > 5;
    bad ||= fail;
    console.log(r ? `${c.name.padEnd(10)} ${r.trips} trips, ${r.km} km, ${r.resets} resets, traffic waiting ${r.jam}%, off the road ${r.off}%, ${r.ms} ms a step${fail ? "  PROBLEM" : ""}  ${JSON.stringify(r.count)}` : `${c.name} did not finish`);
  }
  process.exit(bad ? 1 : 0);
}
