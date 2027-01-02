// Everything `npm run check` promises, with independent parts run side by side.
// Types, lint and tests do not depend on each other. The build rewrites
// .next/types, which the type check reads, so it starts once types are done.
import { spawn } from "node:child_process";
import { bin } from "./bin.mjs";

const run = (name, args) =>
  new Promise((done) => {
    const t = Date.now();
    let out = "";
    const p = spawn(process.execPath, args, { env: { ...process.env, FORCE_COLOR: "0" } });
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => {
      const ok = code === 0;
      const tail = out.trim().split("\n");
      console.log(`${ok ? "ok  " : "FAIL"} ${name} ${((Date.now() - t) / 1000).toFixed(1)}s`);
      if (!ok) console.log(tail.slice(-120).join("\n"));
      else if (name === "test") console.log(tail.filter((l) => /Tests|Test Files/.test(l)).join("\n"));
      done(ok);
    });
  });

const next = bin("next/dist/bin/next");
if (!(await run("typegen", [next, "typegen"]))) process.exit(1);
const types = run("types", [bin("typescript/bin/tsc"), "--noEmit"]);
const rest = [run("lint", [bin("eslint/bin/eslint.js"), "--cache", "--cache-strategy", "content", "--cache-location", "node_modules/.cache/eslint/"]), run("test", [bin("vitest/vitest.mjs"), "run"])];
const build = types.then((ok) => ok && run("build", [next, "build"]));
// `--then "<command>"` runs something against the fresh build while lint and tests finish.
const at = process.argv.indexOf("--then");
const extra =
  at > 0
    ? build.then((ok) => ok && new Promise((done) => spawn(process.argv[at + 1], { shell: true, stdio: "inherit" }).on("close", (c) => done(c === 0))))
    : true;
const all = await Promise.all([types, build, extra, ...rest]);
process.exit(all.every(Boolean) ? 0 : 1);
