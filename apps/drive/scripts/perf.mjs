// Draw calls, triangles and frame time at 1080p, one configuration at a time so
// they do not disturb each other. Usage: node scripts/perf.mjs "<label>" [styles] [tiers]
// TRACK=<id> measures another road, MODE=drive an open city. Appends a table to PERFORMANCE.md. Needs a server on PORT (default 3210).
import { appendFileSync } from "node:fs";
import { card, game, open } from "./browser.mjs";

const [label = "run", styles = "realistic,neon,retro", tiers = "high,medium,low"] = process.argv.slice(2);
const browser = await open();
const rows = [];
let name = "";
for (const style of styles.split(",")) {
  for (const quality of tiers.split(",")) {
    const g = await game(browser, { size: [1920, 1080], settings: { track: process.env.TRACK ?? "harbour", style, quality, traffic: true, master: 0 } });
    name ||= await card(g.page);
    await g.k((m) => window.kerbline.useGame.getState().play(m), process.env.MODE ?? "race");
    await g.page.waitForTimeout(250);
    await g.frames(5);
    const r = await g.k(async () => {
      const K = window.kerbline;
      const gl = document.querySelector("canvas").getContext("webgl2");
      const px = new Uint8Array(4);
      // Reading a pixel back waits for the card to finish.
      const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const times = [];
      let calls = 0;
      let tris = 0;
      let n = 0;
      // Four places round the lap: grid, street, harbour, flyover.
      for (const jump of [6, 14, 18, 14]) {
        if (K.runtime.roam) {
          // Four junctions spread over the city, looking down a street.
          const { nodes } = K.runtime.roam.city.net;
          const at = nodes[Math.floor((nodes.length * (n + 0.5)) / 4)];
          K.runtime.world.travel(at.x, at.z);
          K.autopilot(2);
        } else K.autopilot(jump);
        for (let i = 0; i < 20; i++) K.frame();
        sync();
        await new Promise((f) => setTimeout(f, 60));
        for (let i = 0; i < 90; i++) {
          const t = performance.now();
          K.frame();
          sync();
          times.push(performance.now() - t);
        }
        const c = K.info();
        calls += c.calls;
        tris += c.triangles;
        n++;
      }
      times.sort((a, b) => a - b);
      const mean = times.reduce((a, b) => a + b) / times.length;
      return { mean, p95: times[Math.floor(times.length * 0.95)], calls: Math.round(calls / n), tris: Math.round(tris / n) };
    });
    if (g.problems.length) console.log([...new Set(g.problems)].join("\n"));
    rows.push(`| ${style} | ${quality} | ${r.calls} | ${Math.round(r.tris / 1000)}k | ${r.mean.toFixed(1)} | ${r.p95.toFixed(1)} |`);
    await g.ctx.close();
  }
}
await browser.close();
const table = `\n### ${label}\n\n${name}, 1920x1080\n\n| Style | Quality | Draw calls | Triangles | Frame ms, mean | Frame ms, 95th |\n| --- | --- | --- | --- | --- | --- |\n${rows.join("\n")}\n`;
console.log(table);
if (!process.env.DRY) appendFileSync("PERFORMANCE.md", table);
