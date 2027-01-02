// Draws the open cities from above. Run: npx tsx scripts/city-map.mts out-folder [ids]
import { mkdirSync, writeFileSync } from "node:fs";
import { CITIES } from "../src/game/content/cities";
import { getCity } from "../src/game/sim/city";
const [out = "maps", ids] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
for (const d of CITIES) {
  if (ids && !ids.split(",").includes(d.id)) continue;
  const t = performance.now();
  const c = getCity(d.id);
  const ms = performance.now() - t;
  const S = d.size;
  const p: string[] = [];
  for (let z = -S; z < S; z += 10) for (let x = -S; x < S; x += 10) {
    const wet = d.water(x + 5, z + 5) > 0 && c.kerbAt(x + 5, z + 5) > 1.4;
    const h = c.heightAt(x + 5, z + 5);
    p.push(`<rect x="${x}" y="${z}" width="10.5" height="10.5" fill="${wet ? "#2f6d9a" : d.beach && h < 1 ? "#e6d3a0" : `hsl(${100 - d.green(x, z) * 0},${10 + 30 * d.green(x, z)}%,${40 + h * 0.7}%)`}"/>`);
  }
  for (const h of c.houses) p.push(`<rect x="${-h.w / 2}" y="${-h.d / 2}" width="${h.w}" height="${h.d}" fill="${h.tint}" stroke="#333" stroke-width="${h.h > 45 ? 3 : 0.5}" transform="translate(${h.x} ${h.z}) rotate(${(-h.angle * 180) / Math.PI})"/>`);
  for (const k of c.net.chains) p.push(`<polyline points="${[...k.x].map((x, i) => `${x.toFixed(1)},${k.z[i].toFixed(1)}`).join(" ")}" fill="none" stroke="${k.rank === 0 ? "#d33" : k.rank === 1 ? "#222" : "#555"}" stroke-width="${k.hw * 2}"/>`);
  for (const n of c.net.nodes) p.push(`<circle cx="${n.x}" cy="${n.z}" r="4" fill="#fff"/>`);
  for (const b of c.solids) p.push(`<rect x="${-b.w / 2}" y="${-b.d / 2}" width="${b.w}" height="${b.d}" fill="#f0f" transform="translate(${b.x} ${b.z}) rotate(${(-b.angle * 180) / Math.PI})"/>`);
  for (const l of d.landmarks) p.push(`<circle cx="${l.x}" cy="${l.z}" r="${l.r}" fill="none" stroke="#f0f" stroke-width="4"/><text x="${l.x}" y="${l.z - l.r}" font-size="26" fill="#f0f">${l.id}</text>`);
  writeFileSync(`${out}/${d.id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-S} ${-S} ${2 * S} ${2 * S}" width="900" height="900">${p.join("")}</svg>`);
  console.log(`${d.id}: ${ms.toFixed(0)} ms, ${c.net.nodes.length} junctions, ${c.net.chains.length} streets, ${(c.net.chains.reduce((a, k) => a + k.length, 0) / 1000).toFixed(1)} km, ${c.houses.length} buildings, ${c.trees.length} trees, ${c.signs.length} signs, circuit ${c.loop.xs.length * 2} m`);
}
