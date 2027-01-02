import * as THREE from "three";
import type { Track } from "../sim/track";
import type { Details } from "./bake";
import { Tris, box, merge, type V2, type V3 } from "./geo";
import { roadMaterial, surface } from "./shaders";
import type { StyleDef } from "./styles";
import { bannerTexture, blobTexture, chevronTexture, concreteTexture, kerbTexture, roadTexture } from "./textures";

export interface GlowLight {
  x: number;
  y: number;
  z: number;
  color: THREE.Color;
  /** Shines down in a cone, unlike a sign. */
  lamp?: boolean;
}

/** Sweep a cross-section of [lateral, height] points along part of the loop. */
export function ribbon(
  track: Track,
  profile: (i: number) => V2[],
  opts: { from?: number; to?: number; vScale?: number; stride?: number; keep?: (i: number) => boolean } = {},
) {
  const { from = 0, to = track.count, stride = 1, keep } = opts;
  const vScale = opts.vScale ?? 1 / 6;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let cols = 0;
  const rows: boolean[] = [];
  for (let i = from; i <= to; i += stride) {
    const j = i % track.count;
    const prof = profile(j);
    cols = prof.length;
    const h = track.heading[j];
    const c = Math.cos(h);
    const s = Math.sin(h);
    prof.forEach(([lat, y], k) => {
      const [px, pz] = [track.x[j] - c * lat, track.z[j] + s * lat];
      pos.push(px, (track.land ? track.land.heightAt(px, pz) : track.y[j]) + y, pz);
      uv.push(k / (cols - 1), i * track.step * vScale);
    });
    rows.push(!keep || keep(j));
  }
  for (let r = 0; r < rows.length - 1; r++) {
    if (!rows[r] || !rows[r + 1]) continue;
    for (let k = 0; k < cols - 1; k++) {
      const a = r * cols + k;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export const inTunnel = (track: Track, i: number, margin = 0) => track.inTunnel(i * track.step, margin);

export interface RoadBuild {
  group: THREE.Group;
  lights: GlowLight[];
}

export function buildRoad(track: Track, style: StyleDef, details: Details): RoadBuild {
  const group = new THREE.Group();
  const lights: GlowLight[] = [];
  const hw = track.halfWidth;
  const add = (g: THREE.BufferGeometry, m: THREE.Material, cast = false, receive = true) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    return mesh;
  };

  // Asphalt. The texture repeats a whole number of times round the loop.
  const tiles = Math.round(track.length / 24);
  // City streets are part of the ground there.
  const own = !track.land;
  if (own) add(
    ribbon(track, () => [[-hw - 0.2, 0], [-hw / 2, 0.03], [0, 0.04], [hw / 2, 0.03], [hw + 0.2, 0]], {
      vScale: tiles / (track.count * track.step),
    }),
    roadMaterial(style, roadTexture(style), details),
  );

  if (track.cobbles.length) {
    const setts = surface(style, { map: concreteTexture(style, style.flat ? "#9c8f7d" : "#5f574e", 8), roughness: 0.8, relief: { id: "setts", details, repeat: [9, 3], strength: 1.3 } });
    const edge = hw - 0.7;
    add(ribbon(track, () => [[-edge, 0.035], [-hw / 2, 0.055], [0, 0.065], [hw / 2, 0.055], [edge, 0.035]], { keep: (i) => track.onCobbles(i * track.step), vScale: 1 / 6 }), setts);
  }

  // Red and white kerbs through the corners.
  const bend = (i: number) => {
    let m = 0;
    for (let k = -14; k <= 14; k += 7) {
      const c = track.curvature[(i + k + track.count) % track.count];
      if (Math.abs(c) > Math.abs(m)) m = c;
    }
    return m;
  };
  const bends = Float32Array.from({ length: track.count }, (_, i) => bend(i));
  const kerbMat = surface(style, { map: kerbTexture(style), roughness: 0.6, relief: { id: "kerb", details } });
  for (const side of [1, -1]) {
    const inner = side * (hw - 0.62);
    const outer = side * (hw + 0.05);
    add(
      ribbon(track, () => (side > 0 ? [[inner, 0.045], [outer, 0.09]] : [[outer, 0.09], [inner, 0.045]]), {
        vScale: 1 / 2.4,
        keep: (i) => Math.abs(bends[i]) > 0.0075,
      }),
      kerbMat,
    );
  }

  // Concrete barrier both sides.
  const concrete = surface(style, { map: concreteTexture(style, style.flat ? "#b9b4a6" : "#a7a39a", 2), roughness: 0.9, grime: "foot", relief: { id: "concrete", details } });
  // Same concrete, for the parts that stand over the harbour.
  const seaward = surface(style, { map: concreteTexture(style, style.flat ? "#b9b4a6" : "#a7a39a", 2), roughness: 0.9, grime: "foot", relief: { id: "concrete", details }, caustics: true });
  const wall: V2[] = [[hw + 0.06, 0], [hw + 0.16, 0.28], [hw + 0.28, 0.86], [hw + 0.46, 0.86], [hw + 0.56, -0.1]];
  const left = wall.map(([x, y]): V2 => [-x, y]).reverse();
  for (const p of [wall, left]) add(ribbon(track, () => p, { vScale: 1 / 4 }), concrete, true);

  // Pavement at street level, deck edges and undersides where the road is up.
  const paving = surface(style, { map: concreteTexture(style, style.flat ? "#cfc6ae" : "#8a857c", 6), roughness: 0.95, grime: "pavement", relief: { id: "concrete", details } });
  const low = (i: number) => !track.raised(i) && !inTunnel(track, i, 4);
  if (own) for (const side of [1, -1]) {
    const prof: V2[] = side > 0 ? [[hw + 0.5, 0.1], [hw + 5.5, 0.14], [hw + 5.5, -0.3]] : [[-hw - 5.5, -0.3], [-hw - 5.5, 0.14], [-hw - 0.5, 0.1]];
    add(ribbon(track, () => prof, { keep: low, stride: 2 }), paving);
  }
  if (own) buildDeck(track, add, seaward);
  buildBoards(track, style, add);
  if (own) {
    buildTunnel(track, style, add, lights, details);
    buildLamps(track, style, group, lights);
  }
  buildGantry(track, style, add);
  return { group, lights };
}

/** Slab edges and pillars where the road stands above the ground. */
function buildDeck(track: Track, add: Add, seaward: THREE.Material) {
  const hw = track.halfWidth;
  const thick = (i: number) => (track.y[i] > 4 ? 1.15 : track.y[i] + 0.4);
  add(
    ribbon(
      track,
      (i) => {
        const t = thick(i);
        return [[hw + 0.55, 0.3], [hw + 0.75, 0.3], [hw + 0.75, -t * 0.6], [hw - 1.5, -t], [-hw + 1.5, -t], [-hw - 0.75, -t * 0.6], [-hw - 0.75, 0.3], [-hw - 0.55, 0.3]];
      },
      { keep: (i) => track.raised(i, 0.12), stride: 2, vScale: 1 / 8 },
    ),
    seaward,
    true,
  );

  // Pillars under the flyover and causeway.
  const pillars: THREE.BufferGeometry[] = [];
  for (let s = 0; s < track.length; s += 26) {
    const p = track.pointAt(s);
    if (track.hill || p.y < 4.2) continue;
    for (const lat of [-6.2, 6.2]) {
      const q = track.pointAt(s, lat);
      let blocked = false;
      for (let i = 0; i < track.count; i += 2) {
        if (track.y[i] < 2 && Math.hypot(track.x[i] - q.x, track.z[i] - q.z) < hw + 2.4) blocked = true;
      }
      if (blocked) continue;
      const foot = q.z < -282 ? -7 : -0.5;
      const h = q.y - 1 - foot;
      pillars.push(box(1.7, h, 1.7, q.x, foot + h / 2, q.z, { ry: p.heading }));
    }
  }
  if (pillars.length) add(merge(pillars), seaward, true);

}

function buildBoards(track: Track, style: StyleDef, add: Add) {
  const hw = track.halfWidth;
  // Arrow boards on the outside of tight corners.
  const boards = new Tris();
  let run = 0;
  for (let i = 0; i < track.count; i++) {
    const k = track.curvature[i];
    if (Math.abs(k) < 0.0085) {
      run = 0;
      continue;
    }
    if (run++ % 5 !== 0) continue;
    const side = Math.sign(k); // left bend: board on the right
    const s = i * track.step;
    const a = track.pointAt(s - 2.1, side * (hw + 0.62));
    const b = track.pointAt(s + 2.1, side * (hw + 0.62));
    const y0 = 1.05;
    const y1 = 2.25;
    // Seen from the road, arrows point into the turn.
    const l = side > 0 ? a : b;
    const r = side > 0 ? b : a;
    const uv: [V2, V2, V2, V2] = side > 0 ? [[1, 0], [0, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
    const quad: V3[] = [[r.x, r.y + y0, r.z], [l.x, l.y + y0, l.z], [l.x, l.y + y1, l.z], [r.x, r.y + y1, r.z]];
    boards.quad(quad[0], quad[1], quad[2], quad[3], uv);
  }
  const chev = chevronTexture(style);
  add(
    boards.build(),
    surface(style, { map: chev, emissive: "#ffffff", emissiveMap: chev, emissiveIntensity: style.id === "neon" ? 0.55 : 0.12, side: THREE.DoubleSide }),
  );
}

type Add = (g: THREE.BufferGeometry, m: THREE.Material, cast?: boolean, receive?: boolean) => THREE.Mesh;

function buildTunnel(track: Track, style: StyleDef, add: Add, lights: GlowLight[], details: Details) {
  const hw = track.halfWidth;
  const from = Math.round(track.tunnel.from / track.step);
  const to = Math.round(track.tunnel.to / track.step);
  const span = { from, to };
  const inner: V2[] = [[-hw - 0.5, 0], [-hw - 0.5, 4.2], [-hw + 2.2, 6.3], [hw - 2.2, 6.3], [hw + 0.5, 4.2], [hw + 0.5, 0]];
  const lining = surface(style, { map: concreteTexture(style, style.flat ? "#d9cfae" : "#8c867a", 11), roughness: 0.55, relief: { id: "concrete", details, repeat: [4, 1] } });
  const lined = [...inner].reverse();
  add(ribbon(track, () => lined, { ...span, vScale: 1 / 6 }), lining);
  const mound = surface(style, { color: style.flat ? "#7fa35c" : style.id === "neon" ? "#1f2a24" : "#59694a", roughness: 1 });
  const outline: V2[] = [[-hw - 26, -0.5], [-hw - 13, 7.5], [-hw - 3, 10], [hw + 3, 10], [hw + 13, 7.5], [hw + 26, -0.5]];
  add(ribbon(track, () => outline, { ...span, stride: 2 }), mound, true);
  // Portals.
  const faces = new Tris();
  for (const [i, dir] of [[from, -1], [to, 1]] as const) {
    const p = (lat: number, y: number): V3 => {
      const q = track.pointAt(i * track.step, lat);
      return [q.x, q.y + y, q.z];
    };
    for (let k = 0; k < 5; k++) {
      const a = p(...outline[k]);
      const b = p(...outline[k + 1]);
      const c = p(...inner[k + 1]);
      const d = p(...inner[k]);
      if (dir < 0) faces.quad(a, b, c, d);
      else faces.quad(d, c, b, a);
    }
  }
  add(faces.build(), surface(style, { map: concreteTexture(style, "#8d877c", 14), side: THREE.DoubleSide }), true);

  // Light strips, broken into tubes.
  const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(style.id === "neon" ? "#ffb25e" : "#fff1d2").multiplyScalar(style.flat ? 1 : 2.4) });
  for (const lat of [-5.6, 5.6]) {
    add(
      ribbon(track, () => [[lat + 0.18, 6.26], [lat - 0.18, 6.26]], { ...span, keep: (i) => i % 5 < 3 }),
      strip,
      false,
      false,
    );
    for (let s = track.tunnel.from + 6; s < track.tunnel.to; s += 20) {
      const q = track.pointAt(s, lat);
      lights.push({ x: q.x, y: q.y + 6, z: q.z, color: new THREE.Color("#ffb25e").multiplyScalar(0.7), lamp: true });
    }
  }
  if (style.id === "neon") {
    const edge = new THREE.MeshBasicMaterial({ color: new THREE.Color("#2ac7ff").multiplyScalar(1.7) });
    for (const side of [1, -1]) {
      const a: V2 = [side * (hw + 0.44), 1.05];
      const b: V2 = [side * (hw + 0.44), 1.15];
      add(ribbon(track, () => (side > 0 ? [a, b] : [b, a]), span), edge, false, false);
    }
  }
}

function buildLamps(track: Track, style: StyleDef, group: THREE.Group, lights: GlowLight[]) {
  const hw = track.halfWidth;
  const spots: { p: ReturnType<Track["pointAt"]>; side: number; s: number }[] = [];
  let side = 1;
  for (let s = 10; s < track.length - 10; s += 34) {
    side = -side;
    if (track.inTunnel(s, 8)) continue;
    // Leave the lower street clear where the flyover crosses.
    const p = track.pointAt(s);
    let under = false;
    if (p.y < 2) {
      for (let i = 0; i < track.count; i += 3) {
        if (track.raised(i, 5) && Math.hypot(track.x[i] - p.x, track.z[i] - p.z) < 24) under = true;
      }
    }
    if (!under) spots.push({ p, side, s });
  }
  const pole = merge([
    new THREE.CylinderGeometry(0.07, 0.12, 8, 6).translate(0, 4, 0),
    box(0.1, 0.1, 3, 0, 7.95, 1.4, { rx: -0.05 }),
    box(0.34, 0.12, 0.9, 0, 8.05, 2.8),
  ]);
  const poles = new THREE.InstancedMesh(
    pole,
    surface(style, { color: style.flat ? "#58606e" : "#3a3e42", roughness: 0.6, metalness: 0.4 }),
    spots.length,
  );
  const heads = new THREE.InstancedMesh(
    box(0.28, 0.05, 0.78, 0, 7.97, 2.8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(style.lampColor).multiplyScalar(style.flat ? 1.55 : 1.9 + style.lamps) }),
    spots.length,
  );
  const poolMat = new THREE.MeshBasicMaterial({
    map: blobTexture(),
    color: new THREE.Color(style.lampColor).multiplyScalar(style.id === "neon" ? 0.34 : 0),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(24, 27).rotateX(-Math.PI / 2), poolMat, spots.length);
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  spots.forEach(({ side: sd, s }, i) => {
    const foot = track.pointAt(s, sd * (hw + 0.9));
    // The arm reaches back over the road.
    const facing = foot.heading + (sd > 0 ? Math.PI / 2 : -Math.PI / 2);
    m.compose(new THREE.Vector3(foot.x, foot.y, foot.z), q.setFromEuler(e.set(0, facing, 0)), one);
    poles.setMatrixAt(i, m);
    heads.setMatrixAt(i, m);
    const under = track.pointAt(s, sd * (hw - 2.4));
    const pitch = -Math.atan(track.slopeAt(s));
    e.set(pitch, foot.heading, 0, "YXZ");
    m.compose(new THREE.Vector3(under.x, under.y + 0.09, under.z), q.setFromEuler(e), one);
    e.order = "XYZ";
    pools.setMatrixAt(i, m);
    lights.push({ x: under.x, y: under.y + 7.9, z: under.z, color: new THREE.Color(style.lampColor).multiplyScalar(0.95), lamp: true });
  });
  for (const mesh of [poles, heads]) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  poles.castShadow = true;
  if (style.id === "neon") {
    pools.frustumCulled = false;
    pools.renderOrder = 1;
    group.add(pools);
  }
}

function buildGantry(track: Track, style: StyleDef, add: Add) {
  const hw = track.halfWidth;
  const p = track.pointAt(track.startS);
  const m = new THREE.Matrix4().makeRotationY(p.heading).setPosition(p.x, p.y, p.z);
  const legs: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    legs.push(box(0.5, 7.4, 0.5, s * (hw + 1), 3.7, -0.5), box(0.5, 7.4, 0.5, s * (hw + 1), 3.7, 0.5));
    for (let y = 0.8; y < 7; y += 1.2) legs.push(box(0.12, 0.12, 1.2, s * (hw + 1), y, 0, { rx: 0.6 }));
  }
  legs.push(box(hw * 2 + 2.5, 0.25, 0.25, 0, 7.3, 0.5), box(hw * 2 + 2.5, 0.25, 0.25, 0, 5.4, 0.5));
  add(merge(legs).applyMatrix4(m), surface(style, { color: "#d8302a", roughness: 0.5, metalness: 0.2 }), true);
  const face = new Tris();
  const w = hw + 0.4;
  face.quad([w, 5.45, -0.35], [-w, 5.45, -0.35], [-w, 7.3, -0.35], [w, 7.3, -0.35]);
  face.quad([-w, 5.45, 0.72], [w, 5.45, 0.72], [w, 7.3, 0.72], [-w, 7.3, 0.72]);
  const tex = bannerTexture(style);
  add(
    face.build().applyMatrix4(m),
    surface(style, { map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: style.id === "neon" ? 0.8 : 0.15 }),
  );
  // Chequered line.
  const line = new Tris();
  const n = 20;
  for (let r = 0; r < 2; r++) {
    for (let k = 0; k < n; k++) {
      if ((k + r) % 2) continue;
      const x0 = -hw + (k / n) * hw * 2;
      const x1 = x0 + (hw * 2) / n;
      line.quad([x0, 0.055, r - 1], [x0, 0.055, r], [x1, 0.055, r], [x1, 0.055, r - 1]);
    }
  }
  add(line.build().applyMatrix4(m), surface(style, { color: "#f3f1ea", roughness: 0.7 }));
}
