import * as THREE from "three";
import type { CityId, Ride } from "../sim/city";
import { buildNpcView, NPC_PAINTS, simpleView, type CarView } from "./carMesh";
import { box, merge, paintGeometry } from "./geo";
import type { StyleDef } from "./styles";

const part = (c: string, g: THREE.BufferGeometry) => paintGeometry(g, c);
const GLASS = "#10161b";
const tyre = (r: number, w: number, x: number, z: number) => part("#141416", new THREE.CylinderGeometry(r, r, w, 12).rotateZ(Math.PI / 2).translate(x, r, z));
const cache = new Map<string, { body: THREE.BufferGeometry; head: THREE.BufferGeometry; tail: THREE.BufferGeometry }>();
const CABS: Partial<Record<CityId, string[]>> = { london: ["#14161a", "#14161a", "#1d2a3a"], singapore: ["#2a6fc8", "#e8c81e", "#d8382c"], tokyo: ["#1f3f8a", "#e8b81e", "#2f8a4f", "#14161a"] };

function bus(place: CityId) {
  const double = place === "london";
  const c = double ? "#c4161c" : place === "tokyo" ? "#e8e4d8" : place === "goa" ? "#2f6fb8" : "#2f8f5a";
  const [w, l] = [2.5, 9.4];
  const h = double ? 4.1 : 2.75;
  const g = [part(c, box(w, h, l, 0, 0.4 + h / 2, 0)), part("#e9e6dc", box(w * 0.96, 0.14, l * 0.98, 0, 0.46 + h, 0))];
  for (let d = 0; d < (double ? 2 : 1); d++) {
    const y = 2.05 + d * 1.95;
    g.push(part(GLASS, box(w + 0.03, 0.85, l * 0.9, 0, y, -0.1)), part(GLASS, box(w * 0.88, d ? 0.95 : 1.25, l + 0.03, 0, y - (d ? 0 : 0.1), 0)));
    for (let i = 0; i < 6; i++) g.push(part(c, box(w + 0.05, 0.86, 0.12, 0, y, -l * 0.42 + i * 1.5)));
  }
  if (place !== "london") g.push(part(place === "goa" ? "#f0c030" : "#d8402c", box(w + 0.04, 0.24, l + 0.02, 0, 1.25, 0)));
  for (const z of [3, -2.9]) for (const x of [-1.08, 1.08]) g.push(tyre(0.5, 0.36, x, z));
  return { g, w, l, y: 0.95 };
}

function tram() {
  const [w, l] = [2.4, 9];
  const g = [part("#f0b81c", box(w, 1.25, l, 0, 1.15, 0)), part("#f2ead2", box(w, 1.3, l * 0.98, 0, 2.4, 0)), part("#e8e2d0", box(w * 0.92, 0.28, l * 0.94, 0, 3.2, 0)), part("#5a3a24", box(w + 0.04, 0.12, l + 0.03, 0, 1.78, 0))];
  g.push(part(GLASS, box(w + 0.03, 0.85, l * 0.88, 0, 2.4, 0)), part(GLASS, box(w * 0.86, 0.95, l + 0.02, 0, 2.4, 0)));
  for (let i = 0; i < 8; i++) g.push(part("#f2ead2", box(w + 0.05, 0.86, 0.16, 0, 2.4, -l * 0.42 + i * 1.08)));
  g.push(part("#2a2c2e", box(w * 0.8, 0.5, 5, 0, 0.32, 0)), part("#3a3c3e", box(0.08, 0.08, 3.6, 0, 4.1, -1.2, { rx: 0.42 })));
  return { g, w, l, y: 1.05 };
}

function rickshaw() {
  const g = [
    part("#1f8a4a", box(1.36, 0.8, 1.7, 0, 0.78, -0.45, { topD: 0.95 })), part("#f0c020", box(1.36, 0.24, 2, 0, 1.2, -0.4)), part("#16181a", box(1.4, 0.12, 2.1, 0, 1.86, -0.35, { topW: 0.86, topD: 0.86 })),
    part("#16181a", box(1.3, 0.5, 0.08, 0, 1.55, -1.3)), part("#1f8a4a", box(0.9, 0.75, 0.7, 0, 0.72, 0.85, { topW: 0.8, topD: 0.55 })), part(GLASS, box(1, 0.5, 0.05, 0, 1.45, 0.72, { rx: -0.2 })),
    part("#c98a5a", box(0.34, 0.5, 0.3, 0, 1.18, 0.2)), part("#5a3a28", new THREE.SphereGeometry(0.15, 8, 6).translate(0, 1.58, 0.2)),
  ];
  for (const x of [-0.6, 0.6]) g.push(part("#16181a", box(0.05, 0.62, 0.05, x, 1.5, 0.6)), tyre(0.25, 0.14, x, -0.85));
  g.push(tyre(0.25, 0.14, 0, 1.12));
  return { g, w: 0.9, l: 2.9, y: 0.8 };
}

function scooter(paint: string, helmet: string) {
  const g = [
    part(paint, box(0.34, 0.34, 0.8, 0, 0.62, -0.42)), part(paint, box(0.4, 0.62, 0.1, 0, 0.66, 0.4, { rx: -0.25 })), part("#222222", box(0.3, 0.08, 0.5, 0, 0.36, 0.08)), part("#1a1a1a", box(0.32, 0.1, 0.72, 0, 0.83, -0.4)),
    part("#222222", box(0.62, 0.05, 0.05, 0, 1.05, 0.34)), part("#3f6f9a", box(0.4, 0.56, 0.28, 0, 1.18, -0.28, { rx: 0.08 })), part("#2a2c34", box(0.42, 0.18, 0.55, 0, 0.92, -0.06)), part("#2a2c34", box(0.4, 0.5, 0.16, 0, 0.62, 0.18)),
    part("#c98a5a", box(0.52, 0.1, 0.55, 0, 1.24, 0.06, { rx: 0.2 })), part(helmet, new THREE.SphereGeometry(0.17, 10, 8).translate(0, 1.62, -0.24)),
  ];
  g.push(tyre(0.24, 0.11, 0, 0.66), tyre(0.24, 0.11, 0, -0.62));
  return { g, w: 0.3, l: 1.7, y: 0.85 };
}

/** Traffic that belongs to a city. */
export function buildRideView(ride: Ride, place: CityId, id: number, style: StyleDef): CarView {
  if (ride === "saloon" || ride === "van") return buildNpcView(ride, NPC_PAINTS[id % NPC_PAINTS.length], style);
  if (ride === "cab" || ride === "boxcab") {
    const paints = CABS[place] ?? ["#e8c81e"];
    const v = buildNpcView("saloon", paints[id % paints.length], style);
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd27a").multiplyScalar(style.id === "neon" ? 2 : 1.1) });
    const m = new THREE.Mesh(box(0.46, 0.17, 0.16, 0, 1.52, -0.1), lamp);
    v.body.add(m);
    const free = v.dispose;
    v.dispose = () => {
      free();
      lamp.dispose();
      m.geometry.dispose();
    };
    return v;
  }
  const kind = ride === "scooter" ? id % 5 : 0;
  const key = `${ride}/${place}/${kind}`;
  const made = ride === "bus" ? bus(place) : ride === "tram" ? tram() : ride === "rickshaw" ? rickshaw() : scooter(["#d8402c", "#e8e4da", "#2f8ac0", "#3a3a3e", "#f0b81c"][kind], ["#f0ece0", "#14161a", "#d8402c", "#f0c020", "#2f6fb8"][kind]);
  let c = cache.get(key);
  if (!c) {
    const x = made.w * 0.36;
    const wide = made.w * 0.18;
    const lamps = (z: number) => merge(made.w < 0.5 ? [box(0.16, 0.14, 0.05, 0, made.y, z)] : [box(wide, 0.17, 0.05, x, made.y, z), box(wide, 0.17, 0.05, -x, made.y, z)]);
    c = { body: merge(made.g), head: lamps(made.l / 2 + 0.03), tail: lamps(-made.l / 2 - 0.03) };
    for (const g of [c.head, c.tail]) paintGeometry(g, "#ffffff");
    cache.set(key, c);
  }
  return simpleView(c.body, c.head, c.tail, [made.l / 2, made.w / 2], style);
}
