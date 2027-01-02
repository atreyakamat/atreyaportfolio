// Browser check. Usage: node scripts/shot.mjs <outDir> <file[,file...] with an async function body> [styles]
// Each body runs once per graphics style, all side by side, and gets
// { page, k, shot, frames, style } from a server on PORT (default 3210).
import { mkdirSync, readFileSync } from "node:fs";
import { game, open } from "./browser.mjs";

const [outDir, scriptFile, list = "realistic,neon,retro"] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const size = (process.env.SIZE ?? "1280x720").split("x").map(Number);
const extra = JSON.parse(process.env.SETTINGS ?? "{}");
const save = process.env.SAVE ? JSON.parse(readFileSync(process.env.SAVE, "utf8")) : undefined;
const bodies = scriptFile.split(",").map((f) => readFileSync(f, "utf8"));
const browser = await open();
let bad = false;
await Promise.all(
  list.split(",").flatMap((style) => bodies.map((body) => [style, body])).map(async ([style, body]) => {
    const g = await game(browser, { size, save, settings: { style, quality: "high", master: 0, ...extra } });
    const shot = (name) => g.page.screenshot({ path: `${outDir}/${name}-${style}.jpg`, type: "jpeg", quality: 88 });
    try {
      await new Function("page", "k", "shot", "frames", "style", `return (async () => {${body}})()`)(g.page, g.k, shot, g.frames, style);
    } catch (e) {
      g.problems.push(`script: ${e.message}`);
    }
    if (g.problems.length) bad = true;
    console.log(`${style}: ${g.problems.length ? [...new Set(g.problems)].join("\n") : "no console errors"}`);
  }),
);
await browser.close();
process.exit(bad ? 1 : 0);
