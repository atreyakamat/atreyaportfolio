// Shared browser set-up for the picture and speed scripts.
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";

const PLACES = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
];
export const port = process.env.PORT ?? 3210;

/** Library chatter we cannot fix here: fiber still uses THREE.Clock, and the Windows shader compiler comments on rounding. */
const NOISE = /THREE\.Clock: This module has been deprecated|^THREE\.WebGLProgram: Program Info Log:(?![^]*error)[^]*warning X\d+/;

/** Real graphics card by default. SOFT=1 draws on the processor instead. IGPU=1 asks for the low-power card. */
export async function open() {
  const gpu = process.env.SOFT
    ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    : [...(process.platform === "win32" ? ["--use-angle=d3d11"] : []), ...(process.env.IGPU ? ["--force_low_power_gpu"] : ["--force_high_performance_gpu"])];
  return chromium.launch({
    executablePath: PLACES.find((p) => p && existsSync(p)),
    args: [...gpu, "--ignore-gpu-blocklist", "--no-sandbox", "--disable-gpu-vsync", "--disable-frame-rate-limit"],
  });
}

/** A page with the game loaded and its console watched. */
export async function game(browser, { size = [1280, 720], settings = {}, query = "?manual", save } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 });
  await ctx.addInitScript(([s, sv]) => {
    if (sessionStorage.getItem("kb-seeded")) return;
    sessionStorage.setItem("kb-seeded", "1");
    localStorage.setItem("kerbline.settings", JSON.stringify(s));
    if (sv) localStorage.setItem("kerbline.save", JSON.stringify(sv));
  }, [settings, save ?? null]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  const problems = [];
  page.on("console", (m) => {
    if (NOISE.test(m.text())) return;
    if (["error", "warning"].includes(m.type())) problems.push(`${m.type()}: ${m.text().slice(0, 900)}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  await page.goto(`http://localhost:${port}/drive/${query}`);
  if (query.includes("manual")) {
    // Give up at once, with the reason, when the page itself broke.
    const broke = new Promise((_, no) => page.on("pageerror", (e) => no(e)));
    broke.catch(() => {});
    if (problems.some((p) => p.startsWith("pageerror"))) throw new Error(problems.join("\n"));
    await Promise.race([page.waitForFunction(() => window.kerbline, null, { timeout: 20000 }), broke]).catch((e) => {
      throw new Error([e.message, ...problems].join("\n"));
    });
  }
  const k = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n = 1, dt = 1 / 60) => k(([n, dt]) => { for (let i = 0; i < n; i++) window.kerbline.frame(dt); }, [n, dt]);
  return { page, ctx, problems, k, frames };
}

export const card = (page) =>
  page.evaluate(() => {
    const g = document.createElement("canvas").getContext("webgl2");
    const x = g.getExtension("WEBGL_debug_renderer_info");
    return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
