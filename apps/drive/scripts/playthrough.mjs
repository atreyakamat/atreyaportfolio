// Plays every mode to the end on every layout, in every style, and visits every screen.
// Fails on any console error. Usage: node scripts/serve-and.mjs playthrough.mjs
import { game, open } from "./browser.mjs";
const browser = await open();
const LAYOUTS = [["harbour", false], ["harbour", true], ["lantern", false], ["lantern", true]];

async function manual(style, part) {
  const g = await game(browser, { size: [960, 540], settings: { style, quality: "high", master: 0, laps: 1, damage: "full" } });
  const said = [];
  const S = (f, a) => g.k(f, a);
  const screen = () => S(() => window.kerbline.useGame.getState().screen);
  const fail = (m) => g.problems.push(`${style}: ${m}`);
  for (const [track, reverse] of LAYOUTS.filter(([t]) => t === part)) {
    await S(([t, r]) => window.kerbline.useGame.getState().set({ track: t, reverse: r }), [track, reverse]);
    await g.page.waitForTimeout(250);
    for (const mode of ["race", "trial", "pursuit", "drive"]) {
      await S((m) => window.kerbline.useGame.getState().play(m), mode);
      await g.page.waitForTimeout(150);
      await g.frames(6);
      const end = await S((mode) => {
        const K = window.kerbline;
        const w = K.runtime.world;
        for (let i = 0; i < 70 && w.phase !== "over"; i++) {
          K.autopilot(mode === "drive" ? 1 : 3);
          K.frame();
          // Chases are cut short by stopping, so both endings turn up.
          if (mode === "pursuit" && w.time > 45) for (let n = 0; n < 900 && w.phase !== "over"; n++) { w.step({ throttle: 0, brake: w.player.vehicle.forward > 0.5 ? 1 : 0, steer: 0, handbrake: true, nitro: false }); for (const e of w.events.splice(0)) K.runtime.emit(e); }
        }
        return { phase: w.phase, state: w.pursuit?.state, key: w.track.key, cars: w.entities.length };
      }, mode);
      if (mode === "drive") {
        await S(() => window.kerbline.useGame.getState().go("paused"));
        await g.frames(2);
        await S(() => window.kerbline.useGame.getState().go("menu"));
      } else {
        await g.page.waitForTimeout(3350);
        await g.frames(2);
        if (end.phase !== "over" || (await screen()) !== "results") fail(`${mode} on ${end.key} did not reach the results (${JSON.stringify(end)}, ${await screen()})`);
      }
      said.push(`${end.key} ${mode}${end.state ? ` ${end.state}` : ""}`);
    }
  }
  // Each style goes to two cities, so all six are visited: roam, use everything there is, race on its circuit, come back.
  for (const city of part !== "cities" ? [] : { realistic: ["london", "goa"], neon: ["tokyo", "singapore"], retro: ["bali", "lisbon"] }[style]) {
    await S((c) => { const s = window.kerbline.useGame.getState(); s.set({ reverse: false }); s.roam(c); }, city);
    await g.page.waitForTimeout(900);
    await g.frames(8);
    const did = await S(() => {
      const K = window.kerbline, w = K.runtime.world, v = w.player.vehicle, log = [];
      const step = (n) => { for (let i = 0; i < n; i++) { w.step({ throttle: 0, brake: 0, steer: 0, handbrake: true, nitro: false }); for (const e of w.events.splice(0)) { log.push(e.type + (e.state ? ":" + e.state : "")); K.runtime.emit(e); } } K.frame(); };
      const to = (m) => { v.drop(m.x, m.z, m.heading ?? 0); step(8); };
      if (!K.runtime.roam) return ["not roaming"];
      for (let i = 0; i < 12; i++) { K.autopilot(3); K.frame(); }
      to(w.roam.markers.find((m) => m.kind === "card"));
      to(w.roam.markers.find((m) => m.kind === "job"));
      w.use(); step(4);
      const j = w.roam.job;
      if (j) to(j);
      for (const l of w.city.def.landmarks) { w.travel(l.x, l.z); step(4); }
      w.begin(); step(60);
      w.end(true); step(4);
      to(w.roam.markers.find((m) => m.kind === "race"));
      w.use(); step(2);
      return log;
    });
    for (const need of ["card", "job:start", "job:done", "sight", "enter"]) if (!did.includes(need)) fail(`${city}: no ${need} (${[...new Set(did)]})`);
    await g.page.waitForTimeout(300);
    await g.frames(4);
    const race = await S(() => {
      const K = window.kerbline, w = K.runtime.world;
      for (let i = 0; i < 70 && w.phase !== "over"; i++) { K.autopilot(3); K.frame(); }
      return `${w.track.key} ${w.mode} ${w.phase}`;
    });
    if (race !== `${city} race over`) fail(`${city}: gate race went wrong (${race})`);
    await g.page.waitForTimeout(3350);
    await g.frames(2);
    await g.page.keyboard.press("Enter");
    await g.page.waitForTimeout(500);
    await g.frames(4);
    if (!(await S(() => window.kerbline.runtime.roam?.city.def.id === window.kerbline.useGame.getState().settings.track))) fail(`${city}: Enter on the results did not go back to the city`);
    const log = await S((c) => window.kerbline.useGame.getState().save.cities[c], city);
    if (!log?.cards.length || !log.sights.length || !log.jobs || !log.spot) fail(`${city}: progress was not saved (${JSON.stringify(log)})`);
    said.push(`${city} open world`);
  }
  for (const s of ["garage", "settings", "cities", "career", "menu"]) {
    await S((x) => window.kerbline.useGame.getState().go(x), s);
    await g.page.waitForTimeout(300);
    await g.frames(8);
  }
  // Every effect off and on again. Fog and occlusion share a depth copy that once broke when both went.
  if (part === "harbour") {
    await S(() => window.kerbline.useGame.getState().play("trial"));
    for (const on of [false, true]) {
      await S((on) => window.kerbline.useGame.getState().set({ fog: on, occlusion: on, reflections: on, shadows: on }), on);
      await g.page.waitForTimeout(300);
      await g.frames(6);
    }
    await S(() => window.kerbline.useGame.getState().go("menu"));
    await g.page.waitForTimeout(200);
  }
  console.log(`${style}, ${part}: ${said.join(", ")}`);
  await g.ctx.close();
  return g.problems.map((p) => `[${style} ${part}] ${p}`);
}

/** The game as a player gets it: real clock, real keys. */
async function live() {
  const g = await game(browser, { size: [1280, 720], settings: { style: "neon", master: 0 }, query: "" });
  const { page } = g;
  const text = () => page.evaluate(() => document.querySelector("main").innerText);
  const press = async (k, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await page.waitForTimeout(120); } };
  await page.waitForTimeout(3500);
  await press("Enter");
  await page.waitForTimeout(700);
  if (!/Low tide/.test(await text())) g.problems.push("live: Enter on the menu did not open the career");
  await press("Enter");
  await page.waitForTimeout(4200);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(4000);
  const speed = await page.evaluate(() => document.querySelector("main").innerText);
  if (!/Finish in the top 3/.test(speed)) g.problems.push("live: the career goal is not on screen");
  await page.keyboard.up("KeyW");
  const timeA = speed.match(/\d:\d\d\.\d\d/)?.[0];
  if (!timeA || timeA === "0:00.00") g.problems.push(`live: the clock is not running (${timeA})`);
  await press("Escape");
  if (!/Paused/.test(await text())) g.problems.push("live: Escape did not pause");
  await press("Escape");
  await page.waitForTimeout(200);
  if (/Paused/.test(await text())) g.problems.push("live: Escape did not resume");
  // The open city, from the menu, by keyboard alone.
  await page.evaluate(() => sessionStorage.setItem("kb-seeded", "1"));
  await page.reload();
  await page.waitForTimeout(3000);
  await press("ArrowDown");
  const on = await page.evaluate(() => document.activeElement?.textContent);
  if (!/Open world/.test(on ?? "")) g.problems.push(`the second menu item is ${on}, not Open world`);
  await press("Enter");
  await page.waitForTimeout(900);
  await press("Enter");
  await page.waitForTimeout(2500);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(2500);
  await page.keyboard.up("KeyW");
  if (!/London/.test(await text())) g.problems.push(`not in London: ${(await text()).slice(0, 200)}`);
  await press("KeyM");
  await page.waitForTimeout(300);
  if (!/Show me the way to/.test(await text())) g.problems.push("M did not open the map");
  await press("Enter");
  await page.waitForTimeout(500);
  if (!/Street race.*\d+ m|Street race.*km|\d m\b/s.test(await text())) g.problems.push("choosing a place on the map did not set a goal");
  await press("Escape");
  if (!/Paused/.test(await text())) g.problems.push("Escape did not pause in the city");
  await page.reload();
  await page.waitForTimeout(2500);
  const spot = await page.evaluate(() => JSON.parse(localStorage.getItem("kerbline.save") ?? "{}").cities?.london?.spot);
  if (!spot) g.problems.push("the parked car was not saved");
  console.log("live: menu, open world, driving, map, goal, pause and saved spot with real keys");
  console.log("live: menu, career, driving, pause and resume with real keys");
  await g.ctx.close();
  return g.problems.map((p) => `[live] ${p}`);
}

const jobs = [...["realistic", "neon", "retro"].flatMap((s) => [() => manual(s, "harbour"), () => manual(s, "lantern"), () => manual(s, "cities")]), () => live()];
// All at once is quickest. ONE_AT_A_TIME=1 is for machines short of memory or without a graphics card.
const results = [];
if (process.env.ONE_AT_A_TIME) for (const job of jobs) results.push(await job());
else results.push(...(await Promise.all(jobs.map((job) => job()))));
const problems = results.flat();
await browser.close();
console.log(problems.length ? [...new Set(problems)].join("\n") : "No console errors, every mode finished.");
process.exit(problems.length ? 1 : 0);
