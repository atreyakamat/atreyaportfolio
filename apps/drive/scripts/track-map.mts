// Draws a track to an SVG and prints corner data. Run: npx tsx scripts/track-map.mts out.svg [harbour|lantern]
import { writeFileSync } from "node:fs";
import { getTrack, type TrackId } from "../src/game/sim/track";
const t = getTrack(process.argv[3] as TrackId | undefined);
let path = "", line = "";
let minR = Infinity, minSelf = Infinity, maxSlope = 0;
for (let i = 0; i < t.count; i++) {
  path += `${i ? "L" : "M"}${t.x[i].toFixed(1)},${t.z[i].toFixed(1)}`;
  const p = t.pointAt(i * t.step, t.line[i]);
  line += `${i ? "L" : "M"}${p.x.toFixed(1)},${p.z.toFixed(1)}`;
  minR = Math.min(minR, 1 / Math.abs(t.curvature[i]));
  maxSlope = Math.max(maxSlope, Math.abs(t.slopeAt(i * t.step)));
  for (let j = i + 60; j < t.count; j += 2) {
    if (t.count - j + i < 60 || Math.abs(t.y[i] - t.y[j]) > 5) continue;
    minSelf = Math.min(minSelf, Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]));
  }
}
let marks = "";
for (let s = 0; s < t.length; s += 200) { const p = t.pointAt(s); marks += `<text x="${p.x + 14}" y="${p.z}" font-size="14">${s} y${p.y.toFixed(1)}</text>`; }
const st = t.pointAt(t.startS);
writeFileSync(process.argv[2] ?? "track.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-450 -420 900 740" width="1100"><rect x="-450" y="-420" width="900" height="740" fill="#fff"/><path d="${path}Z" fill="none" stroke="#999" stroke-width="20"/><path d="${line}Z" fill="none" stroke="red" stroke-width="1.5"/><circle cx="${st.x}" cy="${st.z}" r="8" fill="green"/>${marks}</svg>`);
let mlr=Infinity;for(const c of t.lineCurvature)mlr=Math.min(mlr,1/Math.abs(c));
console.log({ minLineR: mlr, length: t.length, n: t.count, minR, minSelf, maxSlope, start: t.startS, tunnel: t.tunnel });
