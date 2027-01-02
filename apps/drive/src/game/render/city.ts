import * as THREE from "three";
import { makeRng } from "../sim/math";
import type { Track } from "../sim/track";
import type { DetailId, Details } from "./bake";
import { FACADE_BAYS, FACADE_FLOORS, FACADES } from "./facade";
import { Tris, box, merge, paintGeometry, type V2, type V3 } from "./geo";
import { planCity, QUAY_Z, WATER_Y, type Building, type Plant } from "./layout";
import { Terrain } from "./terrain";
import type { GlowLight } from "./road";
import { surface, waterMaterial, wobble } from "./shaders";
import { AWNINGS, SHOPS, SIGNS } from "./signs";
import type { StyleDef } from "./styles";
import { concreteTexture, facadeTextures, shopTextures, signTexture } from "./textures";

const BAY = 3.3;
const FLOOR = 3.4;
const SHOP_H = 4.4;

interface Chunk {
  walls: Tris[];
  shops: Tris;
  roofs: Tris;
  /** Cloth in each awning colour, then white. */
  cloth: Tris[];
}

/** Four walls and a roof with window-aligned texture coordinates. */
function addBuilding(b: Building, c: Chunk, extras: THREE.BufferGeometry[], rnd: () => number) {
  const s = Math.sin(b.angle);
  const k = Math.cos(b.angle);
  const at = (lx: number, y: number, lz: number): V3 => [b.x + k * lx + s * lz, b.y + y, b.z - s * lx + k * lz];
  const x = b.w / 2;
  const z = b.d / 2;
  const base = b.shops ? SHOP_H : -0.5;
  const floors = Math.max(1, Math.round((b.h - Math.max(base, 0)) / FLOOR));
  const u0 = (b.seed % FACADE_BAYS) / FACADE_BAYS;
  const v0 = Math.floor(b.seed / FACADE_BAYS) / FACADE_FLOORS;
  // Setback towers: a wide base with a narrower shaft.
  const tiers: [number, number, number][] = floors > 14 ? [[1, base, base + (b.h - base) * 0.34], [0.78, base + (b.h - base) * 0.34, b.h]] : [[1, base, b.h]];
  for (const [scale, y0, y1] of tiers) {
    const xx = x * scale;
    const zz = z * scale;
    const v1 = v0 + Math.max(1, Math.round((y1 - y0) / FLOOR)) / FACADE_FLOORS;
    const wall = (p: V2, q: V2, len: number, shift: number) => {
      const n = Math.max(1, Math.round(len / BAY)) / FACADE_BAYS;
      const u = u0 + shift / FACADE_BAYS;
      c.walls[b.kind].quad(at(p[0], y0, p[1]), at(q[0], y0, q[1]), at(q[0], y1, q[1]), at(p[0], y1, p[1]), [
        [u, v0],
        [u + n, v0],
        [u + n, v1],
        [u, v1],
      ]);
    };
    wall([-xx, zz], [xx, zz], b.w * scale, 0);
    wall([xx, zz], [xx, -zz], b.d * scale, 3);
    wall([xx, -zz], [-xx, -zz], b.w * scale, 5);
    wall([-xx, -zz], [-xx, zz], b.d * scale, 2);
    c.roofs.quad(at(-xx, y1, zz), at(xx, y1, zz), at(xx, y1, -zz), at(-xx, y1, -zz));
    // Parapet.
    const rim = 0.7;
    for (const [p, q] of [
      [[-xx, zz], [xx, zz]],
      [[xx, zz], [xx, -zz]],
      [[xx, -zz], [-xx, -zz]],
      [[-xx, -zz], [-xx, zz]],
    ] as [V2, V2][]) {
      c.roofs.quad(at(p[0] * 1.02, y1 - 0.25, p[1] * 1.02), at(q[0] * 1.02, y1 - 0.25, q[1] * 1.02), at(q[0] * 1.02, y1 + rim, q[1] * 1.02), at(p[0] * 1.02, y1 + rim, p[1] * 1.02));
    }
  }
  if (b.foot < b.y) {
    // Foundations down to the lowest corner on a slope.
    const low = b.foot - b.y - 1.2;
    const top = b.shops ? -0.3 : 0;
    for (const [p, q] of [[[-x, z], [x, z]], [[x, z], [x, -z]], [[x, -z], [-x, -z]], [[-x, -z], [-x, z]]] as [V2, V2][]) {
      c.roofs.quad(at(p[0], low, p[1]), at(q[0], low, q[1]), at(q[0], top, q[1]), at(p[0], top, p[1]));
    }
  }
  if (b.shops) {
    const strip = (p: V2, q: V2, len: number, shift: number) => {
      const n = Math.max(1, Math.round(len / 7));
      const u = ((b.seed + shift) % SHOPS) / SHOPS;
      c.shops.quad(at(p[0], -0.35, p[1]), at(q[0], -0.35, q[1]), at(q[0], SHOP_H, q[1]), at(p[0], SHOP_H, p[1]), [
        [u, 0],
        [u + n / SHOPS, 0],
        [u + n / SHOPS, 1],
        [u, 1],
      ]);
    };
    strip([-x, z], [x, z], b.w, 0);
    // Sloping cloth over the street-side shops, in stripes for every other one.
    const n = Math.max(1, Math.round(b.w / 7));
    for (let i = 0; i < n; i++) {
      const id = (b.seed + i) % SHOPS;
      if (!AWNINGS[id]) continue;
      const wide = b.w / n;
      const from = -x + i * wide + wide * 0.05;
      const step = (wide * 0.9) / 12;
      for (let k = 0; k < 12; k++) {
        const t = c.cloth[id % 2 === 0 && k % 2 ? SHOPS : id];
        const l = from + k * step;
        const r = l + step;
        t.quad(at(l, 2.95, z + 1.35), at(r, 2.95, z + 1.35), at(r, 3.75, z + 0.04), at(l, 3.75, z + 0.04));
        t.quad(at(l, 2.7, z + 1.36), at(r, 2.7, z + 1.36), at(r, 2.95, z + 1.35), at(l, 2.95, z + 1.35));
      }
    }
    strip([x, z], [x, -z], b.d, 3);
    strip([x, -z], [-x, -z], b.w, 1);
    strip([-x, -z], [-x, z], b.d, 5);
    extras.push(box(b.w + 0.3, 0.28, 0.5, 0, SHOP_H, z + 0.1).rotateY(b.angle).translate(b.x, b.y, b.z));
  }
  // Roof clutter.
  const top = tiers.length > 1 ? 0.7 : 1;
  if (rnd() < 0.7) {
    extras.push(
      box(2 + rnd() * 3, 1.6 + rnd(), 2 + rnd() * 2, (rnd() - 0.5) * b.w * 0.5 * top, b.h + 0.8, (rnd() - 0.5) * b.d * 0.5 * top)
        .rotateY(b.angle)
        .translate(b.x, b.y, b.z),
    );
  }
  if (rnd() < 0.22 && b.h < 45) {
    const tank = merge([
      new THREE.CylinderGeometry(1.3, 1.3, 2.4, 10).translate(0, 3.4, 0),
      new THREE.ConeGeometry(1.5, 0.9, 10).translate(0, 5, 0),
      ...[[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]].map(([px, pz]) => box(0.14, 2.3, 0.14, px, 1.1, pz)),
    ]);
    extras.push(tank.rotateY(b.angle).translate(b.x + (rnd() - 0.5) * 5, b.y + b.h, b.z + (rnd() - 0.5) * 5));
  } else if (rnd() < 0.2 || b.h > 80) {
    extras.push(box(0.16, 9, 0.16, 0, b.h + 4.5, 0).translate(b.x, b.y, b.z));
  }
}

export interface CityBuild {
  group: THREE.Group;
  lights: GlowLight[];
}

export function buildCity(track: Track, style: StyleDef, details: Details): CityBuild {
  const group = new THREE.Group();
  const lights: GlowLight[] = [];
  const plan = planCity(track);
  const rnd = makeRng(77);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, cast = false, receive = false) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    return mesh;
  };

  // --- Buildings, merged into six areas so off-screen ones are skipped ---
  const chunks = new Map<string, Chunk>();
  const clutter = new Map<string, THREE.BufferGeometry[]>();
  for (const b of plan.buildings) {
    const key = `${Math.floor((b.x + 220) / 440)}/${Math.floor((b.z - 60) / 400)}`;
    let c = chunks.get(key);
    if (!c) {
      c = { walls: Array.from({ length: FACADES }, () => new Tris()), shops: new Tris(), roofs: new Tris(), cloth: Array.from({ length: SHOPS + 1 }, () => new Tris()) };
      chunks.set(key, c);
      clutter.set(key, []);
    }
    addBuilding(b, c, clutter.get(key)!, rnd);
  }
  const facade = Array.from({ length: FACADES }, (_, i) => {
    const t = facadeTextures(i, style);
    return surface(style, {
      map: t.map,
      emissive: "#ffffff",
      emissiveMap: t.glow,
      emissiveIntensity: style.windows,
      roughness: i === 2 ? 0.28 : 0.85,
      metalness: i === 2 ? 0.35 : 0,
      grime: "foot",
      relief: { id: `facade${i}` as DetailId, details, reach: 150 },
    });
  });
  const shopTex = shopTextures(style);
  const shopMat = surface(style, {
    map: shopTex.map,
    emissive: "#ffffff",
    emissiveMap: shopTex.glow,
    emissiveIntensity: style.windows * 1.15,
    roughness: 0.6,
    grime: "foot",
    relief: { id: "shops", details, reach: 90 },
  });
  const roofMat = surface(style, { map: concreteTexture(style, style.flat ? "#a89f92" : "#6f6a63", 31), roughness: 0.95 });
  const trimMat = surface(style, { color: style.flat ? "#8f897c" : "#57534e", roughness: 0.9 });
  const clothMat = surface(style, { vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, scatter: "cloth" });
  for (const [key, c] of chunks) {
    const cloth = c.cloth.flatMap((t, i) => (t.empty ? [] : [paintGeometry(t.build(0.1), AWNINGS[i] ?? "#d9d4c8")]));
    if (cloth.length) add(merge(cloth), clothMat, true, true);
    c.walls.forEach((t, i) => t.empty || add(t.build(0.1), facade[i], true, true));
    if (!c.shops.empty) add(c.shops.build(0.1), shopMat, true, true);
    add(c.roofs.build(0.1), roofMat, false, true);
    const extra = clutter.get(key)!;
    if (extra.length) add(merge(extra), trimMat, true);
  }

  // --- Signs ---
  const signs = new Tris();
  const frames: THREE.BufferGeometry[] = [];
  for (const s of plan.signs) {
    const sin = Math.sin(s.angle);
    const cos = Math.cos(s.angle);
    const at = (lx: number, ly: number, lz: number): V3 => [s.x + cos * lx + sin * lz, s.y + ly, s.z - sin * lx + cos * lz];
    const u = (s.id % 4) / 4;
    const v = 1 - (Math.floor(s.id / 4) + 1) / 4;
    const e = 0.004;
    const uv: [V2, V2, V2, V2] = [[u + e, v + e], [u + 0.25 - e, v + e], [u + 0.25 - e, v + 0.25 - e], [u + e, v + 0.25 - e]];
    const x = s.w / 2;
    const y = s.h / 2;
    signs.quad(at(-x, -y, 0.13), at(x, -y, 0.13), at(x, y, 0.13), at(-x, y, 0.13), uv);
    signs.quad(at(x, -y, -0.13), at(-x, -y, -0.13), at(-x, y, -0.13), at(x, y, -0.13), uv);
    frames.push(box(s.w + 0.14, s.h + 0.14, 0.22, 0, 0, 0).rotateY(s.angle).translate(s.x, s.y, s.z));
    lights.push({ x: s.x, y: s.y, z: s.z, color: new THREE.Color(SIGNS[s.id].color).multiplyScalar(1.15) });
  }
  if (!signs.empty) {
    const m = new THREE.MeshBasicMaterial({ map: signTexture(style), color: new THREE.Color(1, 1, 1).multiplyScalar(style.signs) });
    add(signs.build(0.1), style.flat ? wobble(m) : m);
    add(merge(frames), surface(style, { color: "#1b1d20", roughness: 0.6 }), true);
  }

  buildPalms(plan.palms, style, group);
  if (plan.pines.length) buildPines(plan.pines, style, group);
  if (!plan.terrain.flat) add(hillside(plan.terrain, style), surface(style, { vertexColors: true, roughness: 1, relief: { id: "concrete", details, reach: 60, strength: 0.8 } }), false, true);
  buildHarbour(style, add, details);
  return { group, lights };
}

/** Grass where it is gentle, bare rock where it is steep. */
function hillside(t: Terrain, style: StyleDef) {
  const [grass, dry, rock] = (style.flat ? ["#7fae5a", "#a9b565", "#a58f6d"] : style.id === "neon" ? ["#1f2f26", "#2a3328", "#2b2c30"] : ["#59694a", "#7d7a50", "#7a6f60"]).map((c) => new THREE.Color(c));
  const n = t.cols * t.rows;
  const pos = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const col = new Float32Array(n * 3);
  const c = new THREE.Color();
  const h = (a: number, b: number) => t.height[Math.min(t.rows - 1, Math.max(0, b)) * t.cols + Math.min(t.cols - 1, Math.max(0, a))];
  for (let r = 0; r < t.rows; r++) {
    for (let k = 0; k < t.cols; k++) {
      const i = r * t.cols + k;
      const x = t.x0 + k * Terrain.CELL;
      const z = t.z0 + r * Terrain.CELL;
      pos.set([x, t.height[i], z], i * 3);
      uv.set([x / 6, z / 6], i * 2);
      const steep = Math.hypot(h(k + 1, r) - h(k - 1, r), h(k, r + 1) - h(k, r - 1)) / (2 * Terrain.CELL);
      const patch = Math.sin(x * 0.031) * Math.cos(z * 0.027) * 0.5 + 0.5;
      c.copy(grass).lerp(dry, patch * 0.8).lerp(rock, Math.min(1, Math.max(0, (steep - 0.22) / 0.25)));
      c.toArray(col, i * 3);
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < t.rows - 1; r++) {
    for (let k = 0; k < t.cols - 1; k++) {
      const a = r * t.cols + k;
      idx.push(a, a + t.cols, a + 1, a + 1, a + t.cols, a + t.cols + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Wind-bent umbrella pines: a bare trunk under two flat clouds of needles. */
function buildPines(spots: Plant[], style: StyleDef, group: THREE.Group) {
  const trunk = new THREE.CylinderGeometry(0.014, 0.028, 0.75, 5).translate(0, 0.34, 0);
  const crown = merge([
    new THREE.IcosahedronGeometry(0.3, 0).scale(1, 0.42, 1).translate(0.04, 0.78, 0),
    new THREE.IcosahedronGeometry(0.2, 0).scale(1, 0.5, 1).translate(-0.06, 0.95, 0.05),
  ]);
  const trunks = new THREE.InstancedMesh(trunk, surface(style, { color: style.flat ? "#8d6a48" : "#4d4034", roughness: 1 }), spots.length);
  const crowns = new THREE.InstancedMesh(crown, surface(style, { color: style.flat ? "#3d8a4a" : style.id === "neon" ? "#1d3a2c" : "#3f5532", roughness: 0.95 }), spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  spots.forEach((s, i) => {
    m.compose(new THREE.Vector3(s.x, s.y - 0.3, s.z), q.setFromAxisAngle(up, s.turn), new THREE.Vector3(s.h, s.h, s.h));
    trunks.setMatrixAt(i, m);
    crowns.setMatrixAt(i, m);
  });
  for (const mesh of [trunks, crowns]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
}

function buildPalms(spots: Plant[], style: StyleDef, group: THREE.Group) {
  // Unit-height trunk with a slight lean, and a crown of folded fronds.
  const trunk = new THREE.CylinderGeometry(0.13, 0.22, 1, 6, 5);
  const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5;
    p.setY(i, t);
    p.setX(i, p.getX(i) + t * t * 0.7);
  }
  trunk.computeVertexNormals();
  const crown = new Tris();
  for (let f = 0; f < 11; f++) {
    const a = (f / 11) * Math.PI * 2 + (f % 2) * 0.2;
    const rise = f % 2 ? 0.75 : 0.25;
    const len = f % 2 ? 2.3 : 2.9;
    const s = Math.sin(a);
    const c = Math.cos(a);
    const at = (r: number, w: number, dy: number): V3 => {
      const y = rise * r - 0.34 * r * r + dy;
      return [0.7 + c * r - s * w, y, s * r + c * w];
    };
    const widths = [0.08, 0.42, 0.36, 0.04];
    for (let k = 0; k < 3; k++) {
      const r0 = (k / 3) * len;
      const r1 = ((k + 1) / 3) * len;
      for (const side of [1, -1]) {
        const q: V3[] = [at(r0, 0, 0), at(r1, 0, 0), at(r1, widths[k + 1] * side, -0.16), at(r0, widths[k] * side, -0.16)];
        crown.quad(q[0], q[1], q[2], q[3]);
      }
    }
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const trunks = new THREE.InstancedMesh(trunk, surface(style, { color: style.flat ? "#a8794b" : "#6d5a45", roughness: 1 }), spots.length);
  const crowns = new THREE.InstancedMesh(
    crown.build(0.4),
    surface(style, { color: style.flat ? "#3f9a4c" : style.id === "neon" ? "#2f5a3c" : "#566f3a", roughness: 0.85, side: THREE.DoubleSide, scatter: "leaf" }),
    spots.length,
  );
  spots.forEach((s, i) => {
    q.setFromAxisAngle(up, s.turn);
    m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(1, s.h, 1));
    trunks.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(s.x, s.y + s.h, s.z), q, new THREE.Vector3(1, 1, 1));
    crowns.setMatrixAt(i, m);
  });
  for (const mesh of [trunks, crowns]) {
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = mesh === crowns;
    group.add(mesh);
  }
}

type Add = (g: THREE.BufferGeometry, m: THREE.Material, cast?: boolean, receive?: boolean) => THREE.Mesh;

function buildHarbour(style: StyleDef, add: Add, details: Details) {
  add(new THREE.PlaneGeometry(2600, 900, 1, 1).rotateX(-Math.PI / 2).translate(0, WATER_Y, QUAY_Z - 450), waterMaterial(style));
  const stone = surface(style, { map: concreteTexture(style, style.flat ? "#a49a86" : "#77716a", 41), roughness: 0.95, caustics: true, relief: { id: "concrete", details, repeat: [2, 1] } });
  add(box(2600, 5, 1.6, 0, -2.2, QUAY_Z), stone);
  add(box(640, 5.4, 84, 40, -2.4, -470), stone);

  const rnd = makeRng(5);
  // Stacked containers on the far pier.
  const colors = ["#a83a2c", "#2f6d86", "#c8902a", "#49705a", "#7b7f83", "#b0572c"];
  const boxes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const x = -250 + i * 22;
    const rows = 1 + Math.floor(rnd() * 4);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < 3; k++) {
        if (rnd() < 0.2) continue;
        boxes.push(paintGeometry(box(12.2, 2.5, 2.4, x, 1.6 + r * 2.6, -445 - k * 3), colors[Math.floor(rnd() * colors.length)]));
      }
    }
  }
  add(merge(boxes), surface(style, { vertexColors: true, roughness: 0.7 }));

  // Ship-to-shore cranes.
  const crane: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  for (const cx of [-170, -40, 110, 250]) {
    for (const [px, pz] of [[-9, -8], [9, -8], [-9, 8], [9, 8]]) crane.push(box(1.4, 44, 1.4, cx + px, 22, -470 + pz));
    crane.push(box(20, 1.6, 1.6, cx, 30, -462), box(20, 1.6, 1.6, cx, 30, -478), box(2.4, 2.2, 82, cx, 44, -452));
    crane.push(box(1.2, 20, 1.2, cx, 54, -470), box(0.4, 0.4, 44, cx, 54, -450, { rx: 0.42 }));
    crane.push(box(5, 4, 6, cx, 41, -462));
    glow.push(box(1.2, 1.2, 1.2, cx, 64.5, -470), box(1, 1, 1, cx, 45.6, -412));
  }
  add(merge(crane), surface(style, { color: style.flat ? "#e0572f" : "#a8452c", roughness: 0.7 }));
  add(merge(glow), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff3a2a").multiplyScalar(1 + style.lamps) }));
}
