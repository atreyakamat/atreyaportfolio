// Runs several tsx jobs side by side, half the processor's threads at most.
import { bin } from "./bin.mjs";
import { spawn } from "node:child_process";
import { cpus } from "node:os";

/** Each job is a list of arguments and prints JSON lines. Returns every row. */
export async function runInPool(jobs) {
  const rows = [];
  const queue = [...jobs];
  const work = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      await new Promise((done) => {
        let out = "";
        const p = spawn(process.execPath, [bin("tsx/dist/cli.mjs"), ...job]);
        p.stdout.on("data", (d) => (out += d));
        p.stderr.on("data", (d) => process.stderr.write(d));
        p.on("close", () => {
          for (const l of out.trim().split("\n")) if (l.startsWith("{")) rows.push(JSON.parse(l));
          done();
        });
      });
    }
  };
  await Promise.all(Array.from({ length: Math.max(2, Math.floor(cpus().length / 2)) }, work));
  return rows;
}
