// Switches style 12 times and checks that nothing is left behind on the graphics card.
// Also checks that the renderer itself never tone maps, so ACES in the effects runs once.
import { game, open } from "./browser.mjs";
const browser = await open();
const g = await game(browser, { settings: { style: "realistic", quality: "high", master: 0 } });
await g.k(() => window.kerbline.useGame.getState().play("race"));
await g.page.waitForTimeout(250);
const seen = {};
let bad = false;
const note = async (label) => {
  // Two passes: mirror and shadow maps are made on the first frames.
  await g.frames(6);
  const i = await g.k(() => window.kerbline.info());
  const now = `${i.memory.geometries} geometries, ${i.memory.textures} textures, ${i.programs} programs`;
  console.log(`${label.padEnd(12)} ${now}`);
  if (i.toneMapping !== 0) { console.log("renderer tone mapping is on"); bad = true; }
  return i;
};
await note("start");
for (let n = 1; n <= 12; n++) {
  const style = ["neon", "retro", "realistic"][(n - 1) % 3];
  await g.k((s) => window.kerbline.useGame.getState().set({ style: s }), style);
  await g.page.waitForTimeout(350);
  const i = await note(`${n} ${style}`);
  // The first visit fills shared caches. After that a style must always cost the same.
  (seen[style] ??= []).push(i);
}
// The same again for changing track.
seen.tracks = [];
for (let n = 0; n < 4; n++) {
  for (const track of ["lantern", "harbour"]) {
    await g.k((t) => window.kerbline.useGame.getState().set({ track: t }), track);
    await g.page.waitForTimeout(350);
  }
  seen.tracks.push(await note(`track ${n + 1}`));
}
// And for going round the open cities, which are the biggest things to free.
seen.cities = [];
for (let n = 0; n < 5; n++) {
  for (const city of ["london", "goa", "lisbon"]) {
    await g.k((t) => window.kerbline.useGame.getState().roam(t), city);
    await g.page.waitForTimeout(700);
    await g.frames(4);
  }
  await note(`cities ${n + 1}`);
  // Shapes of traffic and rivals are kept for the next time they turn up, so compare in a trial, which has neither.
  await g.k(() => { const s = window.kerbline.useGame.getState(); s.go("menu"); s.set({ track: "harbour" }); s.play("trial"); });
  await g.page.waitForTimeout(700);
  seen.cities.push(await note(`  and home`));
}
for (const [style, list] of Object.entries(seen)) {
  const [a, z] = [list[1], list.at(-1)];
  if (style === "cities") {
    // Each new kind of traffic adds its shape once, so the count climbs, slows and stops.
    const n = list.map((i) => i.memory.geometries);
    const settled = n.at(-1) - n.at(-2) <= 3 && z.memory.textures <= a.memory.textures && z.programs <= a.programs;
    console.log(`cities: ${settled ? "settled" : "GROWS"} (${n.join(", ")})`);
    if (!settled) bad = true;
    continue;
  }
  const flat = z.memory.geometries <= a.memory.geometries && z.memory.textures <= a.memory.textures && z.programs <= a.programs;
  console.log(`${style}: ${flat ? "flat" : "GROWS"}`);
  if (!flat) bad = true;
}
if (g.problems.length) { console.log([...new Set(g.problems)].join("\n")); bad = true; }
await browser.close();
process.exit(bad ? 1 : 0);
