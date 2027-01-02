// Serves the static build in out/ at /drive/, the same path as the live site.
// `next start` does not work with a static export.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

const port = Number(process.env.PORT ?? 3000);
const root = path.resolve("out");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".txt": "text/plain" };

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (!url.pathname.startsWith("/drive/")) {
    res.writeHead(302, { location: `/drive/${url.search}` }).end();
    return;
  }
  let file = path.join(root, url.pathname.slice("/drive".length));
  if (url.pathname.endsWith("/")) file = path.join(file, "index.html");
  try {
    if (!file.startsWith(root + path.sep)) throw new Error("outside out/");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, () => console.log(`KERBLINE at http://localhost:${port}/drive/`));
