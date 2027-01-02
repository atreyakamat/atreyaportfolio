// Serves the built game, runs the given node scripts at the same time, then stops the server.
// Usage: node scripts/serve-and.mjs "shot.mjs out tour.js" ["another.mjs ..."]
import { spawn } from "node:child_process";
const port = process.env.PORT ?? "3211";
const env = { ...process.env, PORT: port };
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", port], { stdio: "ignore", env });
for (let i = 0; i < 80; i++) {
  if (await fetch(`http://localhost:${port}`).then((r) => r.ok, () => false)) break;
  await new Promise((f) => setTimeout(f, 120));
}
const codes = await Promise.all(
  process.argv.slice(2).map((line) => {
    const [file, ...args] = line.match(/"[^"]*"|\S+/g).map((a) => a.replace(/^"|"$/g, ""));
    return new Promise((done) => spawn(process.execPath, [`scripts/${file}`, ...args], { stdio: "inherit", env }).on("close", done));
  }),
);
server.kill();
process.exit(codes.some(Boolean) ? 1 : 0);
