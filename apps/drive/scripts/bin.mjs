// Finds a file inside an installed package. In the monorepo, npm hoists packages to the
// root node_modules, so look here first and then in each parent folder.
import { existsSync } from "node:fs";
import path from "node:path";

export function bin(file) {
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    const found = path.join(dir, "node_modules", file);
    if (existsSync(found)) return found;
    if (dir === path.dirname(dir)) throw new Error(`${file} is not installed. Run npm install at the repo root.`);
  }
}
