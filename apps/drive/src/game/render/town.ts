import * as THREE from "three";
import { SEA, soften, VIADUCT, walk, type City, type CityId, type House, type Pt } from "../sim/city";
import { makeRng } from "../sim/math";
import type { DetailId, Details } from "./bake";
import { FACADE_BAYS, FACADE_FLOORS, FACADES } from "./facade";
import { Tris, box, merge, paintGeometry, type V2, type V3 } from "./geo";
import { buildLandmarks, type Mover } from "./landmarks";
import { Mass } from "./mass";
import type { Tier } from "./quality";
import type { GlowLight } from "./road";
import { pose, Scatter, type Item } from "./scatter";
import { landMaterial, surface, waterMaterial, wobble, type Land } from "./shaders";
import { AWNINGS, SHOPS } from "./signs";
import type { StyleDef } from "./styles";
import { blobTexture, concreteTexture, facadeTextures, shopTextures, signTexture, slabTexture, tarmacTexture, tileTexture } from "./textures";

const BAY = 3.3;
const FLOOR = 3.4;
const SHOP_H = 4.4;
const CHUNK = 256;

interface Palette {
  grass: string;
  dry: string;
  yard: string;
  walk: string;
  sand: string;
  wall: string;
  paving?: Land["paving"];
}
const GROUND: Record<CityId, Palette> = {
  london: { grass: "#5b7a3c", dry: "#7c8450", yard: "#8d877c", walk: "#a9a59c", sand: "#a89a7c", wall: "#a8a294" },
  singapore: { grass: "#4a7538", dry: "#6b8748", yard: "#a39d90", walk: "#b8b2a6", sand: "#cdbd94", wall: "#c9c5bb" },
  tokyo: { grass: "#5f8244", dry: "#7f8c52", yard: "#8b8a88", walk: "#a4a2a0", sand: "#a89a7c", wall: "#b4b4b2" },
  goa: { grass: "#66863a", dry: "#a08a4c", yard: "#9c7650", walk: "#a8623c", sand: "#e2c998", wall: "#e8e2d2", paving: "verge" },
  bali: { grass: "#4a6f33", dry: "#74803f", yard: "#7d6a4e", walk: "#7f7258", sand: "#cdb88c", wall: "#6d665c", paving: "verge" },
  lisbon: { grass: "#718244", dry: "#a59a58", yard: "#b0a58e", walk: "#d8d2c2", sand: "#d8c498", wall: "#e4dcc8", paving: "wave" },
};

interface Chunk {
  walls: Mass[];
  shops: Mass;
  tiles: Mass;
  trim: Mass;
  signs: Mass;
}

/** Everything that stands still in an open city, and what decides how much of it is drawn. */
export class Town {
  readonly group = new THREE.Group();
  /** Lamps and signs close to the camera. */
  readonly lights: GlowLight[] = [];
  private readonly all = new Map<number, GlowLight[]>();
  private readonly blocks: { x: number; z: number; r: number; o: THREE.Object3D }[] = [];
  private readonly scatters: Scatter[] = [];
  private readonly props: Scatter;
  private readonly movers: Mover[] = [];
  private readonly lit = new THREE.Vector2(1e9, 0);
  private tick = 0;
  tier: Tier | null = null;

  constructor(
    readonly city: City,
    private readonly style: StyleDef,
    details: Details,
  ) {
    this.ground(details);
    this.edges(details);
    this.streets();
    const walls = this.houses(details);
    this.lamps();
    this.trees();
    this.props = this.kit();
    const marks = buildLandmarks(city, style, details, walls);
    this.group.add(marks.group);
    this.movers.push(...marks.movers);
    marks.lights.forEach((l) => this.light(l));
    if (city.def.rail) this.railway(city.def.rail, details);
    if (city.def.id === "bali") this.volcano();
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !o.userData.moves) o.matrixAutoUpdate = false;
    });
  }

  private add(g: THREE.BufferGeometry, m: THREE.Material, cast = false, receive = false, to: THREE.Object3D = this.group) {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    to.add(mesh);
    return mesh;
  }
  private light(l: GlowLight) {
    const k = lightKey(l.x, l.z);
    const list = this.all.get(k);
    if (list) list.push(l);
    else this.all.set(k, [l]);
  }

  // --- Ground --------------------------------------------------------------------
  private ground(details: Details) {
    const { city, style } = this;
    const { def, cells, reach, road, shut, main } = city;
    const half = THREE.DataUtils.toHalfFloat;
    const data = new Uint16Array(cells * cells * 4);
    const wet = def.beach ? 5 : 0;
    for (let r = 0, i = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++, i++) {
        const x = c * 2 - reach;
        const z = r * 2 - reach;
        const out = Math.max(Math.abs(x), Math.abs(z)) > def.size - 1;
        data[i * 4] = half(road[i]);
        data[i * 4 + 1] = half(out ? Math.min(def.water(x, z) - wet, road[i] - 1.4) : shut[i]);
        data[i * 4 + 2] = main[i] ? 15360 : 0;
        data[i * 4 + 3] = half(def.green(x, z));
      }
    }
    const field = new THREE.DataTexture(data, cells, cells, THREE.RGBAFormat, THREE.HalfFloatType);
    field.minFilter = field.magFilter = THREE.LinearFilter;
    field.needsUpdate = true;
    const pal = GROUND[def.id];
    const night = style.id === "neon" ? 0.42 : 1;
    const tone = (hex: string) => `#${new THREE.Color(hex).multiplyScalar(night).getHexString()}`;
    const bright = (hex: string) => {
      if (!style.flat) return tone(hex);
      const c = new THREE.Color(hex);
      const h = c.getHSL({ h: 0, s: 0, l: 0 });
      return `#${c.setHSL(h.h, Math.min(1, h.s * 1.35), Math.min(0.85, h.l * 1.16)).getHexString()}`;
    };
    const mat = landMaterial(
      style,
      tarmacTexture(style),
      {
        field, pave: slabTexture(style), reach, cells, quay: !def.beach,
        grass: bright(pal.grass), dry: bright(pal.dry), yard: bright(pal.yard), walk: bright(pal.walk), sand: bright(pal.sand),
        paving: pal.paving ?? "slab", terraces: def.id === "bali",
      },
      details,
    );
    const span = city.heightSpan;
    if (city.flat) {
      const g = new THREE.PlaneGeometry(span * 2, span * 2).rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      const uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 12, p.getZ(i) / 12);
      this.add(g, mat, false, true);
    } else {
      const step = city.heightCell;
      const n = 32;
      const tiles = Math.ceil((city.heightCells - 1) / n);
      for (let tr = 0; tr < tiles; tr++) {
        for (let tc = 0; tc < tiles; tc++) {
          const w = Math.min(n, city.heightCells - 1 - tc * n);
          const h = Math.min(n, city.heightCells - 1 - tr * n);
          const pos: number[] = [];
          const nor: number[] = [];
          const uv: number[] = [];
          const idx: number[] = [];
          for (let r = 0; r <= h; r++) {
            for (let c = 0; c <= w; c++) {
              // A hair inside the last cell, so the edge still reads its own height.
              const x = (tc * n + c) * step - span;
              const z = (tr * n + r) * step - span;
              pos.push(x, city.heightAt(x, z), z);
              const gx = city.heightAt(x + step, z) - city.heightAt(x - step, z);
              const gz = city.heightAt(x, z + step) - city.heightAt(x, z - step);
              const l = Math.hypot(gx, step * 2, gz);
              nor.push(-gx / l, (step * 2) / l, -gz / l);
              uv.push(x / 12, z / 12);
              if (r === h || c === w) continue;
              const a = r * (w + 1) + c;
              const d = a + w + 1;
              // The same diagonal the simulation uses.
              idx.push(a, d, a + 1, a + 1, d, d + 1);
            }
          }
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
          g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
          g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
          g.setIndex(idx);
          const mesh = this.add(g, mat, false, true);
          this.blocks.push({ x: (tc * n + w / 2) * step - span, z: (tr * n + h / 2) * step - span, r: 182, o: mesh });
        }
      }
    }
    this.add(new THREE.PlaneGeometry(span * 2 + 1600, span * 2 + 1600).rotateX(-Math.PI / 2).translate(0, SEA, 0), waterMaterial(style));
  }

  /** Walls along the water, on bridges and round the edge of the map, traced from the same field cars collide with. */
  private edges(details: Details) {
    const { city, style } = this;
    const { cells, shut, reach, def } = city;
    const next = new Map<number, number>();
    const spot = (e: number): Pt => {
      const i = e >> 1;
      const c = i % cells;
      const r = (i - c) / cells;
      const j = e & 1 ? i + cells : i + 1;
      const t = shut[i] / (shut[i] - shut[j]);
      return e & 1 ? [c * 2 - reach, (r + t) * 2 - reach] : [(c + t) * 2 - reach, r * 2 - reach];
    };
    for (let r = 0; r < cells - 1; r++) {
      for (let c = 0; c < cells - 1; c++) {
        const i = r * cells + c;
        const k = (shut[i] > 0 ? 1 : 0) | (shut[i + 1] > 0 ? 2 : 0) | (shut[i + cells + 1] > 0 ? 4 : 0) | (shut[i + cells] > 0 ? 8 : 0);
        if (k === 0 || k === 15) continue;
        const [T, R, B, L] = [i * 2, (i + 1) * 2 + 1, (i + cells) * 2, i * 2 + 1];
        const pairs: number[][] = [[], [L, T], [T, R], [L, R], [R, B], [L, T, R, B], [T, B], [L, B], [B, L], [B, T], [T, R, B, L], [B, R], [R, L], [R, T], [T, L]];
        const s = pairs[k];
        for (let j = 0; j < s.length; j += 2) next.set(s[j], s[j + 1]);
      }
    }
    const masses = new Map<string, Mass>();
    const stone = new THREE.Color(GROUND[def.id].wall);
    const dark = stone.clone().multiplyScalar(0.62);
    const starts = new Set(next.keys());
    for (const v of next.values()) starts.delete(v);
    const run = (from: number) => {
      const line: Pt[] = [spot(from)];
      for (let e = next.get(from); e !== undefined; e = next.get(e)) {
        next.delete(from);
        from = e;
        line.push(spot(e));
        if (line.length > 9000) break;
      }
      next.delete(from);
      this.parapet(thin(line, city.flat ? 60 : 8), masses, stone, dark);
    };
    for (const s of starts) run(s);
    while (next.size) run(next.keys().next().value!);
    // Piers under bridges.
    if (!def.beach) {
      for (const c of city.net.chains) {
        for (let s = 14; s < c.length; s += 30) {
          const p = c.at(s);
          if (def.water(p.x, p.z) < 7) continue;
          const at = frame(p.x, 0, p.z, p.heading);
          massAt(masses, p.x, p.z).block(at, -c.hw * 0.8, c.hw * 0.8, SEA - 2, -1.1, -1.2, 1.2, dark);
        }
      }
    }
    const m = surface(style, { map: concreteTexture(style, "#e8e4da", 2), vertexColors: true, roughness: 0.9, relief: { id: "concrete", details, reach: 60 } });
    this.chunked(masses, m, true);
  }

  private parapet(line: Pt[], masses: Map<string, Mass>, stone: THREE.Color, dark: THREE.Color) {
    const { city } = this;
    const { def } = city;
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1];
      const [bx, bz] = line[i];
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const border = Math.max(Math.abs(mx), Math.abs(mz)) > def.size - 3;
      const bridge = city.kerbAt(mx, mz) < 2.6 && def.water(mx, mz) > -3;
      if (def.beach && !bridge && !border) continue;
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      // Outward, over the water.
      const nx = ((bz - az) / len) * 0.32;
      const nz = (-(bx - ax) / len) * 0.32;
      const ha = city.heightAt(ax, az);
      const hb = city.heightAt(bx, bz);
      const top = border ? 1.25 : 0.95;
      const drop = border ? 0.4 : bridge && !def.beach ? 1.5 : 6;
      const m = massAt(masses, mx, mz);
      const u = len / 4;
      const P = (x: number, y: number, z: number): V3 => [x, y, z];
      m.quad(P(bx, hb - 0.1, bz), P(ax, ha - 0.1, az), P(ax, ha + top, az), P(bx, hb + top, bz), stone, [[0, 0], [u, 0], [u, 0.25], [0, 0.25]]);
      m.quad(P(bx, hb + top, bz), P(ax, ha + top, az), P(ax + nx, ha + top, az + nz), P(bx + nx, hb + top, bz + nz), stone, [[0, 0], [u, 0], [u, 0.08], [0, 0.08]]);
      m.quad(P(ax + nx, ha - drop, az + nz), P(bx + nx, hb - drop, bz + nz), P(bx + nx, hb + top, bz + nz), P(ax + nx, ha + top, az + nz), dark, [[0, 0], [u, 0], [u, 1], [0, 1]]);
    }
  }

  /** One mesh per area, hidden when it is out of range. */
  private chunked(masses: Map<string, Mass>, m: THREE.Material, cast = false, receive = true) {
    for (const [k, mass] of masses) {
      if (mass.empty) continue;
      const mesh = this.add(mass.build(), m, cast, receive);
      this.blocks.push({ ...middle(k), o: mesh });
    }
  }

  // --- Paint on the road -----------------------------------------------------------
  private streets() {
    const { city, style } = this;
    const masses = new Map<string, Mass>();
    const white = new THREE.Color(style.flat ? "#ffffff" : style.id === "neon" ? "#a5a59c" : "#d2cfc4");
    const { nodes } = city.net;
    const lift = 0.035;
    const strip = (x: number, z: number, heading: number, w: number, l: number, lat = 0, along = 0) => {
      const s = Math.sin(heading);
      const c = Math.cos(heading);
      const at = (u: number, v: number): V3 => {
        const px = x + s * v - c * u;
        const pz = z + c * v + s * u;
        return [px, city.heightAt(px, pz) + lift, pz];
      };
      massAt(masses, x, z).quad(at(lat + w / 2, along - l / 2), at(lat - w / 2, along - l / 2), at(lat - w / 2, along + l / 2), at(lat + w / 2, along + l / 2), white);
    };
    for (const c of city.net.chains) {
      const ends = [c.a, c.b].map((n) => {
        const others = nodes[n].chains.filter((k) => k !== c.id).map((k) => city.net.chains[k]);
        return others.length > 1 ? Math.max(...others.map((o) => o.hw)) : 0;
      });
      const from = ends[0] + 7;
      const to = c.length - ends[1] - 7;
      if (c.hw > 4.9) {
        for (let s = Math.max(4, from); s < to; s += 9) {
          const p = c.at(s);
          strip(p.x, p.z, p.heading, 0.16, 3.2);
          if (c.hw > 7.5) for (const side of [-1, 1]) strip(p.x, p.z, p.heading, 0.13, 2, side * c.hw * 0.52);
        }
      }
      // Stripes to walk across at the ends of busier streets.
      if (c.rank > 1 && c.hw < 5) continue;
      for (const e of [0, 1]) {
        if (!ends[e] || c.length < ends[0] + ends[1] + 40) continue;
        const p = c.at(e ? c.length - ends[1] - 3.6 : ends[0] + 3.6);
        for (let u = -c.hw + 0.9; u < c.hw - 0.4; u += 1.25) strip(p.x, p.z, p.heading, 0.62, 3, u);
      }
    }
    const scramble = city.def.landmarks.find((l) => l.id === "crossing");
    if (scramble) for (const h of [Math.PI / 4, -Math.PI / 4]) for (let u = -13; u <= 13; u += 1.3) strip(scramble.x + Math.sin(h) * u, scramble.z + Math.cos(h) * u, h, 3.6, 0.65);
    const m = style.flat ? new THREE.MeshLambertMaterial({ vertexColors: true }) : surface(style, { vertexColors: true, roughness: 0.75 });
    m.polygonOffset = true;
    m.polygonOffsetFactor = -3;
    m.polygonOffsetUnits = -3;
    this.chunked(masses, m);
  }

  // --- Buildings ---------------------------------------------------------------------
  private houses(details: Details) {
    const { city, style } = this;
    const chunks = new Map<string, Chunk>();
    const chunkAt = (x: number, z: number) => {
      const k = keyOf(x, z);
      let c = chunks.get(k);
      if (!c) chunks.set(k, (c = { walls: Array.from({ length: FACADES }, () => new Mass()), shops: new Mass(), tiles: new Mass(), trim: new Mass(), signs: new Mass() }));
      return c;
    };
    const rnd = makeRng(city.def.seed + 9);
    for (const h of city.houses) addHouse(h, chunkAt(h.x, h.z), rnd, city.def.id);
    const list = city.def.signs;
    const black = new THREE.Color("#1b1d20");
    const plain = new THREE.Color("#ffffff");
    for (const s of city.signs) {
      const c = chunkAt(s.x, s.z);
      const at = frame(s.x, s.y, s.z, s.angle);
      const u = (s.id % 4) / 4;
      const v = 1 - (Math.floor(s.id / 4) + 1) / 4;
      const e = 0.004;
      const uv: [V2, V2, V2, V2] = [[u + e, v + e], [u + 0.25 - e, v + e], [u + 0.25 - e, v + 0.25 - e], [u + e, v + 0.25 - e]];
      const [x, y] = [s.w / 2, s.h / 2];
      c.signs.quad(at(-x, -y, 0.13), at(x, -y, 0.13), at(x, y, 0.13), at(-x, y, 0.13), plain, uv);
      c.signs.quad(at(x, -y, -0.13), at(-x, -y, -0.13), at(-x, y, -0.13), at(x, y, -0.13), plain, uv);
      c.trim.block(at, -x - 0.07, x + 0.07, -y - 0.07, y + 0.07, -0.11, 0.11, black);
      this.light({ x: s.x, y: s.y, z: s.z, color: new THREE.Color(list[s.id].color).multiplyScalar(1.15) });
    }
    const facade = Array.from({ length: FACADES }, (_, i) => {
      const t = facadeTextures(i, style, true);
      return surface(style, {
        map: t.map, vertexColors: true, emissive: "#ffffff", emissiveMap: t.glow, emissiveIntensity: style.windows,
        roughness: i === 2 ? 0.28 : 0.85, metalness: i === 2 ? 0.35 : 0, grime: "foot",
        relief: { id: `facade${i}` as DetailId, details, reach: 130 },
      });
    });
    const shopTex = shopTextures(style);
    const shop = surface(style, { map: shopTex.map, emissive: "#ffffff", emissiveMap: shopTex.glow, emissiveIntensity: style.windows * 1.15, roughness: 0.6, grime: "foot", relief: { id: "shops", details, reach: 80 } });
    const tile = surface(style, { map: tileTexture(style), vertexColors: true, roughness: 0.9 });
    const trim = surface(style, { map: concreteTexture(style, "#e2ddd2", 31), vertexColors: true, roughness: 0.92 });
    const glow = new THREE.MeshBasicMaterial({ map: signTexture(style, list), color: new THREE.Color(1, 1, 1).multiplyScalar(style.signs) });
    const sign = style.flat ? wobble(glow) : glow;
    for (const [k, c] of chunks) {
      const g = new THREE.Group();
      c.walls.forEach((w, i) => w.empty || this.add(w.build(), facade[i], true, true, g));
      if (!c.shops.empty) this.add(c.shops.build(), shop, true, true, g);
      if (!c.tiles.empty) this.add(c.tiles.build(), tile, true, true, g);
      if (!c.trim.empty) this.add(c.trim.build(), trim, true, true, g);
      if (!c.signs.empty) this.add(c.signs.build(), sign, false, false, g);
      this.group.add(g);
      this.blocks.push({ ...middle(k), o: g });
    }
    return facade;
  }

  // --- Lamps, trees and street things -------------------------------------------------
  private lamps() {
    const { city, style } = this;
    const items: Item[] = [];
    let side = 1;
    const color = new THREE.Color(style.lampColor).multiplyScalar(0.95);
    for (const c of city.net.chains) {
      const gap = c.hw > 6 ? 33 : 40;
      for (let s = c.hw + 11; s < c.length - 10; s += gap) {
        side = -side;
        const p = c.at(s);
        const [cs, sn] = [Math.cos(p.heading), Math.sin(p.heading)];
        const off = c.hw + 0.95;
        const x = p.x - cs * side * off;
        const z = p.z + sn * side * off;
        if (city.kerbAt(x, z) < 0.6) continue;
        items.push({ x, y: city.heightAt(x, z), z, turn: p.heading + (side * Math.PI) / 2, h: 1 });
        const ux = p.x - cs * side * (c.hw - 2);
        const uz = p.z + sn * side * (c.hw - 2);
        this.light({ x: ux, y: city.heightAt(ux, uz) + 7.9, z: uz, color, lamp: true });
      }
    }
    const pole = merge([new THREE.CylinderGeometry(0.07, 0.12, 8, 6).translate(0, 4, 0), box(0.1, 0.1, 3, 0, 7.95, 1.4, { rx: -0.05 }), box(0.34, 0.12, 0.9, 0, 8.05, 2.8)]);
    const scatter = new Scatter(items, [
      { geometry: pole, material: surface(style, { color: style.flat ? "#58606e" : "#3a3e42", roughness: 0.6, metalness: 0.4 }), cast: true },
      { geometry: box(0.28, 0.05, 0.78, 0, 7.97, 2.8), material: new THREE.MeshBasicMaterial({ color: new THREE.Color(style.lampColor).multiplyScalar(style.flat ? 1.55 : 1.9 + style.lamps) }) },
    ]);
    this.scatters.push(scatter);
    this.group.add(scatter.group);
    if (style.id !== "neon") return;
    const pools = new Scatter(items, [
      {
        geometry: new THREE.PlaneGeometry(22, 24).rotateX(-Math.PI / 2).translate(0, 0.09, 4),
        material: new THREE.MeshBasicMaterial({ map: blobTexture(), color: new THREE.Color(style.lampColor).multiplyScalar(0.34), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
        pose: (it, m) => {
          // Lie along the slope of the street.
          const pitch = -Math.atan(city.slopeAt(it.x, it.z, it.turn));
          const roll = Math.atan(city.slopeAt(it.x, it.z, it.turn + Math.PI / 2));
          m.makeRotationFromEuler(tilt.set(pitch, it.turn, roll)).setPosition(it.x, it.y, it.z);
        },
      },
    ]);
    this.scatters.push(pools);
    this.group.add(pools.group);
  }

  private trees() {
    const { city, style } = this;
    const night = style.id === "neon";
    const pick = (real: string, neon: string, flat: string) => (style.flat ? flat : night ? neon : real);
    const bark = surface(style, { color: pick("#6d5a45", "#4c4238", "#a8794b"), roughness: 1 });
    const leaf = (c: string) => surface(style, { color: c, roughness: 0.9, side: THREE.DoubleSide, scatter: "leaf" });
    const of = (kind: string): Item[] => city.trees.filter((t) => t.kind === kind);
    const add = (items: Item[], trunk: THREE.BufferGeometry, crown: THREE.BufferGeometry, color: string, tall: boolean) => {
      if (!items.length) return;
      const s = new Scatter(
        items,
        [
          { geometry: trunk, material: bark, cast: true, pose: tall ? (it, m) => void pose(m, it.x, it.y, it.z, it.turn, 1, it.h) : undefined },
          { geometry: crown, material: leaf(color), cast: true, receive: true, pose: tall ? (it, m) => void pose(m, it.x, it.y + it.h, it.z, it.turn, 1, 1) : undefined },
        ],
        1.7,
      );
      this.scatters.push(s);
      this.group.add(s.group);
    };
    const [trunk, crown] = palm();
    add(of("palm"), trunk, crown, pick("#5f7f36", "#2f5a3c", "#3f9a4c"), true);
    const stem = () => new THREE.CylinderGeometry(0.032, 0.055, 0.56, 7).translate(0, 0.25, 0);
    const round = leafy([[0.27, 0, 0.62, 0], [0.2, 0.17, 0.52, 0.06], [0.19, -0.15, 0.54, -0.1], [0.17, 0.02, 0.83, 0.03], [0.16, -0.04, 0.5, 0.17]], style.flat);
    add(of("tree"), stem(), round, pick("#4f6d34", "#24452f", "#4a9a44"), false);
    add(of("blossom"), stem(), round.clone(), pick("#e6a8b8", "#8a4f6c", "#ff9ec0"), false);
    add(
      of("pine"),
      new THREE.CylinderGeometry(0.014, 0.028, 0.75, 5).translate(0, 0.34, 0),
      merge([new THREE.IcosahedronGeometry(0.3, 0).scale(1, 0.42, 1).translate(0.04, 0.78, 0), new THREE.IcosahedronGeometry(0.2, 0).scale(1, 0.5, 1).translate(-0.06, 0.95, 0.05)]),
      pick("#4c6636", "#1d3a2c", "#3d8a4a"), false,
    );
  }

  /** Small things on the pavement that fall over when hit. */
  private kit() {
    const { city, style } = this;
    const rnd = makeRng(city.def.seed + 77);
    const items: Item[] = [];
    for (const c of city.net.chains) {
      for (let s = c.hw + 16 + rnd() * 30; s < c.length - 14; s += 46 + rnd() * 60) {
        const side = rnd() < 0.5 ? 1 : -1;
        const p = c.at(s);
        const x = p.x - Math.cos(p.heading) * side * (c.hw + 1.9);
        const z = p.z + Math.sin(p.heading) * side * (c.hw + 1.9);
        if (city.kerbAt(x, z) < 1.4 || city.shutAt(x, z) > -1.2) continue;
        items.push({ x, y: city.heightAt(x, z), z, turn: p.heading + (side * Math.PI) / 2, h: 1 });
      }
    }
    const out = new Scatter(items, [{ geometry: merge(STREET[city.def.id]()), material: surface(style, { vertexColors: true, roughness: 0.6 }), cast: true, receive: true }], 0.9, 260);
    this.scatters.push(out);
    this.group.add(out.group);
    return out;
  }

  private railway(rail: Pt[], details: Details) {
    const { city, style } = this;
    const line = walk(soften(rail), 6);
    const masses = new Map<string, Mass>();
    const c = new THREE.Color("#b9b6ae");
    const steel = new THREE.Color("#5d6a66");
    const top = VIADUCT;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const at = (p: (typeof line)[0], lat: number, y: number): V3 => [p.x - Math.cos(p.heading) * lat, y, p.z + Math.sin(p.heading) * lat];
      const m = massAt(masses, a.x, a.z);
      const prof: [number, number, THREE.Color][] = [[-4.6, top + 1, c], [-4.6, top - 1.3, c], [4.6, top - 1.3, c], [4.6, top + 1, c], [4.3, top + 1, c], [4.3, top, steel], [-4.3, top, steel], [-4.3, top + 1, c]];
      for (let k = 0; k < prof.length; k++) {
        const [l0, y0, col] = prof[k];
        const [l1, y1] = prof[(k + 1) % prof.length];
        m.quad(at(a, l0, y0), at(a, l1, y1), at(b, l1, y1), at(b, l0, y0), col);
      }
    }
    for (const p of city.viaduct()) massAt(masses, p.x, p.z).block(frame(p.x, 0, p.z, p.heading), -1, 1, -0.2, top - 1, -1, 1, c);
    const concrete = surface(style, { map: concreteTexture(style, "#e2ddd2", 8), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, relief: { id: "concrete", details, reach: 60 } });
    this.chunked(masses, concrete, true);
    // Two trains, one each way.
    const carriage = merge([
      paintGeometry(box(2.8, 2.7, 17, 0, 1.95, 0), "#d9dcdc"),
      paintGeometry(box(2.86, 0.5, 17.05, 0, 1.25, 0), "#4a9a4f"),
      paintGeometry(box(2.5, 0.5, 16, 0, 0.45, 0), "#2a2c2e"),
    ]);
    const panes = box(2.88, 0.85, 15.4, 0, 2.4, 0);
    const body = surface(style, { vertexColors: true, roughness: 0.35, metalness: 0.3 });
    const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffe9b8").multiplyScalar(style.id === "neon" ? 1.9 : 0.5) });
    const cars = 10;
    const meshes = [new THREE.InstancedMesh(carriage, body, cars), new THREE.InstancedMesh(panes, lit, cars)];
    for (const m of meshes) {
      m.frustumCulled = false;
      m.userData.moves = true;
      this.group.add(m);
    }
    meshes[0].castShadow = true;
    const total = (line.length - 2) * 6;
    this.movers.push((time) => {
      for (let i = 0; i < cars; i++) {
        const way = i < cars / 2 ? 1 : -1;
        const d = (((time * 19 * way - (i % 5) * 17.8 * way + (way < 0 ? total * 0.6 : 0)) % total) + total) % total;
        const p = line[Math.floor(d / 6)];
        const n = line[Math.floor(d / 6) + 1];
        const t = (d % 6) / 6;
        const lat = way * 2;
        pose(mat4, p.x + (n.x - p.x) * t - Math.cos(p.heading) * lat, top, p.z + (n.z - p.z) * t + Math.sin(p.heading) * lat, p.heading, 1, 1);
        for (const m of meshes) m.setMatrixAt(i, mat4);
      }
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    });
  }

  /** Far beyond the fog, in the colour of the air. */
  private volcano() {
    const { style } = this;
    const g = new THREE.CylinderGeometry(90, 1500, 760, 40, 6, true);
    const p = g.attributes.position;
    const rnd = makeRng(4);
    const ridge = Array.from({ length: 41 }, () => rnd());
    ridge[40] = ridge[0];
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + 380) / 760;
      const r = 1 - 0.3 * Math.sin(t * Math.PI) + (ridge[i % 41] - 0.5) * 0.12;
      p.setX(i, p.getX(i) * r);
      p.setZ(i, p.getZ(i) * r);
    }
    const top = new THREE.Color(style.mid).lerp(new THREE.Color(style.id === "neon" ? "#0c1420" : "#4a6478"), 0.55);
    const foot = new THREE.Color(style.fog);
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) c.copy(foot).lerp(top, Math.min(1, ((p.getY(i) + 380) / 760) * 1.6)).toArray(col, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = this.add(g.translate(-260, 300, -2900).scale(0.52, 0.52, 0.52), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    m.frustumCulled = false;
    m.renderOrder = -5;
  }

  // --- Every frame ----------------------------------------------------------------------
  update(cam: THREE.PerspectiveCamera, time: number, dt: number) {
    const { x, z } = cam.position;
    const t = this.tier;
    if (!t) return;
    for (const f of this.movers) f(time);
    this.props.tumble(dt, (a, b) => this.city.heightAt(a, b));
    if (this.tick++ % 4 === 0) {
      const f = cam.getWorldDirection(forward);
      const l = Math.hypot(f.x, f.z) || 1;
      for (const s of this.scatters) s.update(cam.position, f.x / l, f.z / l, t.props);
      for (const b of this.blocks) b.o.visible = Math.hypot(b.x - x, b.z - z) < t.view + b.r;
    }
    if (Math.hypot(this.lit.x - x, this.lit.y - z) > 14) {
      this.lit.set(x, z);
      this.lights.length = 0;
      const [c, r] = [Math.floor(x / LIGHTS), Math.floor(z / LIGHTS)];
      for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) for (const o of this.all.get(cellKey(c + i, r + k)) ?? []) this.lights.push(o);
    }
  }

  /** Street things in the way of a car. */
  knock(x: number, z: number, vx: number, vz: number) {
    return this.props.knock(x, z, 1.5, vx, vz);
  }
  reset() {
    this.props.reset();
    this.tick = 0;
    this.lit.set(1e9, 0);
  }
}

const forward = new THREE.Vector3();
const mat4 = new THREE.Matrix4();
const tilt = new THREE.Euler(0, 0, 0, "YXZ");
const LIGHTS = 90;
const cellKey = (c: number, r: number) => (c + 100) * 200 + r + 100;
const lightKey = (x: number, z: number) => cellKey(Math.floor(x / LIGHTS), Math.floor(z / LIGHTS));
const keyOf = (x: number, z: number) => `${Math.floor(x / CHUNK)}/${Math.floor(z / CHUNK)}`;
function middle(k: string) {
  const [c, r] = k.split("/").map(Number);
  return { x: (c + 0.5) * CHUNK, z: (r + 0.5) * CHUNK, r: CHUNK * 0.75 };
}
function massAt(masses: Map<string, Mass>, x: number, z: number) {
  const k = keyOf(x, z);
  let m = masses.get(k);
  if (!m) masses.set(k, (m = new Mass()));
  return m;
}
/** Local to world for something turned to `angle`, facing its own +z. */
export function frame(x: number, y: number, z: number, angle: number) {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  return (lx: number, ly: number, lz: number): V3 => [x + c * lx + s * lz, y + ly, z - s * lx + c * lz];
}

/** Drop points that a straight line would pass close to. */
function thin(line: Pt[], most: number): Pt[] {
  const out = [line[0]];
  let from = 0;
  while (from < line.length - 1) {
    let to = from + 1;
    while (to + 1 < line.length) {
      const [ax, az] = line[from];
      const [bx, bz] = line[to + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len > most || len < 1e-6) break;
      let ok = true;
      for (let i = from + 1; i <= to && ok; i++) ok = Math.abs((line[i][0] - ax) * (bz - az) - (line[i][1] - az) * (bx - ax)) / len < 0.14;
      if (!ok) break;
      to++;
    }
    out.push(line[to]);
    from = to;
  }
  return out;
}

const color = new THREE.Color();
const shade = new THREE.Color();
const cloth = new THREE.Color();

function addHouse(b: House, c: Chunk, rnd: () => number, id: CityId) {
  const at = frame(b.x, b.y, b.z, b.angle);
  const x = b.w / 2;
  const z = b.d / 2;
  const tint = color.set(b.tint);
  const base = b.shops ? SHOP_H : -0.5;
  const floors = Math.max(1, Math.round((b.h - Math.max(base, 0)) / FLOOR));
  const u0 = (b.seed % FACADE_BAYS) / FACADE_BAYS;
  const v0 = Math.floor(b.seed / FACADE_BAYS) / FACADE_FLOORS;
  const tiers: [number, number, number][] = floors > 14 && b.seed % 3 ? [[1, base, base + (b.h - base) * 0.34], [0.78, base + (b.h - base) * 0.34, b.h]] : [[1, base, b.h]];
  const sides = (xx: number, zz: number): [V2, V2, number, number][] => [
    [[-xx, zz], [xx, zz], xx * 2, 0], [[xx, zz], [xx, -zz], zz * 2, 3], [[xx, -zz], [-xx, -zz], xx * 2, 5], [[-xx, -zz], [-xx, zz], zz * 2, 2],
  ];
  const flat = b.roof === "flat";
  const stone = shade.copy(tint).multiplyScalar(0.72);
  for (const [scale, y0, y1] of tiers) {
    const xx = x * scale;
    const zz = z * scale;
    const v1 = v0 + Math.max(1, Math.round((y1 - y0) / FLOOR)) / FACADE_FLOORS;
    for (const [p, q, len, shift] of sides(xx, zz)) {
      const n = Math.max(1, Math.round(len / BAY)) / FACADE_BAYS;
      const u = u0 + shift / FACADE_BAYS;
      c.walls[b.kind].quad(at(p[0], y0, p[1]), at(q[0], y0, q[1]), at(q[0], y1, q[1]), at(p[0], y1, p[1]), tint, [[u, v0], [u + n, v0], [u + n, v1], [u, v1]]);
    }
    if (!flat) continue;
    c.trim.quad(at(-xx, y1, zz), at(xx, y1, zz), at(xx, y1, -zz), at(-xx, y1, -zz), stone, [[0, 0], [xx / 3, 0], [xx / 3, zz / 3], [0, zz / 3]]);
    for (const [p, q, len] of sides(xx * 1.02, zz * 1.02)) {
      c.trim.quad(at(p[0], y1 - 0.25, p[1]), at(q[0], y1 - 0.25, q[1]), at(q[0], y1 + 0.7, q[1]), at(p[0], y1 + 0.7, p[1]), stone, [[0, 0], [len / 6, 0], [len / 6, 0.2], [0, 0.2]]);
      // The inside of the parapet, for anyone looking down from a hill.
      c.trim.quad(at(q[0] * 0.98, y1, q[1] * 0.98), at(p[0] * 0.98, y1, p[1] * 0.98), at(p[0] * 0.98, y1 + 0.7, p[1] * 0.98), at(q[0] * 0.98, y1 + 0.7, q[1] * 0.98), stone);
    }
  }
  if (b.foot < b.y - 0.05) {
    const low = b.foot - b.y - 1.2;
    const top = b.shops ? -0.3 : 0;
    // Stands a little proud of the wall. In the same plane the two flicker in stripes.
    for (const [p, q, len] of sides(x + 0.04, z + 0.04)) c.trim.quad(at(p[0], low, p[1]), at(q[0], low, q[1]), at(q[0], top, q[1]), at(p[0], top, p[1]), stone, [[0, 0], [len / 5, 0], [len / 5, (top - low) / 5], [0, (top - low) / 5]]);
  }
  if (!flat) pitched(b, c, at, x, z);
  if (b.shops) {
    const strip = ([p, q, len]: [V2, V2, number, number], shift: number) => {
      const n = Math.max(1, Math.round(len / 7));
      const u = ((b.seed + shift) % SHOPS) / SHOPS;
      c.shops.quad(at(p[0], -0.35, p[1]), at(q[0], -0.35, q[1]), at(q[0], SHOP_H, q[1]), at(p[0], SHOP_H, p[1]), tint, [[u, 0], [u + n / SHOPS, 0], [u + n / SHOPS, 1], [u, 1]]);
    };
    const s = sides(x, z);
    strip(s[0], 0);
    strip(s[1], 3);
    strip(s[2], 1);
    strip(s[3], 5);
    const n = Math.max(1, Math.round(b.w / 7));
    for (let i = 0; i < n; i++) {
      const k = (b.seed + i) % SHOPS;
      if (!AWNINGS[k]) continue;
      cloth.set(AWNINGS[k]);
      const wide = b.w / n;
      const l = -x + i * wide + wide * 0.05;
      const r = l + wide * 0.9;
      c.trim.quad(at(l, 2.95, z + 1.3), at(r, 2.95, z + 1.3), at(r, 3.75, z + 0.04), at(l, 3.75, z + 0.04), cloth);
      c.trim.quad(at(l, 2.7, z + 1.31), at(r, 2.7, z + 1.31), at(r, 2.95, z + 1.3), at(l, 2.95, z + 1.3), cloth);
      c.trim.quad(at(l, 3.75, z + 0.03), at(r, 3.75, z + 0.03), at(r, 2.7, z + 1.3), at(l, 2.7, z + 1.3), shade.copy(cloth).multiplyScalar(0.5));
    }
    shade.copy(tint).multiplyScalar(0.72);
    c.trim.block(at, -x - 0.12, x + 0.12, SHOP_H - 0.14, SHOP_H + 0.14, z - 0.1, z + 0.34, stone);
  }
  const grey = cloth.set("#7a7872");
  if (flat) {
    const k = tiers.length > 1 ? 0.7 : 1;
    if (rnd() < 0.7) {
      const [w, d] = [2 + rnd() * 3, 2 + rnd() * 2];
      const [ox, oz] = [(rnd() - 0.5) * b.w * 0.5 * k, (rnd() - 0.5) * b.d * 0.5 * k];
      c.trim.block(at, ox - w / 2, ox + w / 2, b.h, b.h + 1.6 + rnd(), oz - d / 2, oz + d / 2, grey);
    }
    if (b.h > 70) c.trim.block(at, -0.12, 0.12, b.h, b.h + 11, -0.12, 0.12, grey);
  } else if (id === "london" && b.roof === "gable") {
    // Chimney stacks on the party walls.
    cloth.set("#8a5a44");
    c.trim.block(at, x - 1.3, x - 0.3, b.h - 0.5, b.h + b.d * 0.34 + 1.4, -1.1, 1.1, cloth);
  }
}

function pitched(b: House, c: Chunk, at: ReturnType<typeof frame>, x: number, z: number) {
  const tile = shade.set(b.roofTint);
  const thatch = b.roof === "thatch";
  const out = thatch ? 1.1 : b.roof === "hip" ? 0.6 : 0.35;
  const [ex, ez] = [x + (b.roof === "gable" ? 0.05 : out), z + out];
  const rise = thatch ? Math.min(x, z) * 1.15 : b.roof === "hip" ? Math.min(x, z) * 0.62 : z * 0.72;
  const y0 = b.h - (out * rise) / z;
  const top = b.h + rise;
  // The ridge runs along the longer side for hipped roofs, and along the street for gables.
  const long = ex >= ez;
  const rx = b.roof === "gable" ? ex : long ? Math.max(0.1, ex - ez * 0.95) : 0.1;
  const rz = b.roof === "gable" ? 0 : long ? 0 : Math.max(0, ez - ex * 0.95);
  const face = (p: V3, q: V3, r: V3, s: V3, w: number) => {
    const slope = Math.hypot(rise, ez);
    c.tiles.quad(p, q, r, s, tile, [[0, 0], [w / 3, 0], [w / 3, slope / 3], [0, slope / 3]]);
  };
  face(at(-ex, y0, ez), at(ex, y0, ez), at(rx, top, rz), at(-rx, top, rz), ex * 2);
  face(at(ex, y0, -ez), at(-ex, y0, -ez), at(-rx, top, -rz), at(rx, top, -rz), ex * 2);
  if (b.roof === "gable") {
    cloth.set(b.tint).multiplyScalar(0.92);
    c.trim.tri(at(x, b.h - 0.05, z), at(x, b.h - 0.05, -z), at(x, top - 0.05, 0), cloth);
    c.trim.tri(at(-x, b.h - 0.05, -z), at(-x, b.h - 0.05, z), at(-x, top - 0.05, 0), cloth);
    return;
  }
  face(at(ex, y0, ez), at(ex, y0, -ez), at(rx, top, -rz), at(rx, top, rz), ez * 2);
  face(at(-ex, y0, -ez), at(-ex, y0, ez), at(-rx, top, rz), at(-rx, top, -rz), ez * 2);
  // Underside of the eaves.
  cloth.set(b.tint).multiplyScalar(0.55);
  c.trim.quad(at(-ex, y0, -ez), at(ex, y0, -ez), at(ex, y0, ez), at(-ex, y0, ez), cloth);
}

/** Clouds of leaves: a dark core with loose leaf shapes standing off it, all lit as if round. */
function leafy(blobs: [r: number, x: number, y: number, z: number][], flat: boolean) {
  const core = merge(blobs.map(([r, x, y, z]) => new THREE.IcosahedronGeometry(flat ? r : r * 0.92, flat ? 1 : 2).scale(1, 0.86, 1).translate(x, y, z)));
  if (flat) return core;
  const rnd = makeRng(31);
  const pos: number[] = [];
  const nor: number[] = [];
  const d = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (const [r, x, y, z] of blobs) {
    for (let i = 0; i < 26; i++) {
      // Even spread over a ball.
      const h = 1 - (2 * (i + 0.5)) / 26;
      const a = i * 2.39996;
      const w = Math.sqrt(1 - h * h);
      d.set(Math.cos(a) * w, h, Math.sin(a) * w);
      const c = [x + d.x * r * 0.86, y + d.y * r * 0.74, z + d.z * r * 0.86];
      u.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(d).normalize();
      v.copy(u).cross(d).addScaledVector(d, (rnd() - 0.4) * 0.9).normalize();
      const s = r * (0.22 + rnd() * 0.1);
      const at = (m: number, n: number) => pos.push(c[0] + (u.x * m + v.x * n) * s, c[1] + (u.y * m + v.y * n) * s, c[2] + (u.z * m + v.z * n) * s);
      at(-0.6, 0); at(0, -1); at(0.6, 0);
      at(-0.6, 0); at(0.6, 0); at(0, 1);
      for (let k = 0; k < 6; k++) nor.push(d.x, d.y, d.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  const out = merge([core, g]);
  core.dispose();
  return out;
}

/** Unit-height trunk with a slight lean, and a crown of folded fronds. */
function palm() {
  const trunk = new THREE.CylinderGeometry(0.13, 0.22, 1, 5, 4);
  const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5;
    p.setY(i, t);
    p.setX(i, p.getX(i) + t * t * 0.7);
  }
  trunk.computeVertexNormals();
  const crown = new Tris();
  for (let f = 0; f < 10; f++) {
    const a = (f / 10) * Math.PI * 2 + (f % 2) * 0.2;
    const rise = f % 2 ? 0.75 : 0.25;
    const len = f % 2 ? 2.4 : 3.1;
    const s = Math.sin(a);
    const c = Math.cos(a);
    const at = (r: number, w: number, dy: number): V3 => [0.7 + c * r - s * w, rise * r - 0.34 * r * r + dy, s * r + c * w];
    const widths = [0.08, 0.44, 0.38, 0.04];
    for (let k = 0; k < 3; k++) {
      const [r0, r1] = [(k / 3) * len, ((k + 1) / 3) * len];
      for (const side of [1, -1]) crown.quad(at(r0, 0, 0), at(r1, 0, 0), at(r1, widths[k + 1] * side, -0.16), at(r0, widths[k] * side, -0.16));
    }
  }
  return [trunk, crown.build(0.4)];
}

const part = (c: string, g: THREE.BufferGeometry) => paintGeometry(g, c);
const STREET: Record<CityId, () => THREE.BufferGeometry[]> = {
  london: () => [
    part("#b3201c", box(1, 2.5, 1, 0, 1.25, 0)), part("#20262a", box(1.03, 1.5, 0.7, 0, 1.4, 0)), part("#20262a", box(0.7, 1.5, 1.03, 0, 1.4, 0)),
    part("#e9e2cf", box(0.8, 0.16, 1.05, 0, 2.3, 0)), part("#b3201c", box(0.9, 0.2, 0.9, 0, 2.6, 0, { topW: 0.6, topD: 0.6 })),
  ],
  singapore: () => [part("#c9c4b8", box(2.4, 0.6, 1, 0, 0.3, 0)), part("#4a8a3c", new THREE.IcosahedronGeometry(0.55, 1).translate(-0.55, 0.85, 0)), part("#c2417a", new THREE.IcosahedronGeometry(0.5, 1).translate(0.5, 0.85, 0))],
  tokyo: () => [part("#e8eaea", box(1.1, 1.9, 0.8, -0.6, 0.95, 0)), part("#c0282c", box(1.1, 1.9, 0.8, 0.6, 0.95, 0)), part("#9fd4e8", box(0.9, 0.8, 0.04, -0.6, 1.4, 0.42)), part("#f4e6c4", box(0.9, 0.8, 0.04, 0.6, 1.4, 0.42))],
  goa: () => [
    part("#2f6fae", box(1.9, 0.75, 1, 0, 0.75, 0)), part("#6b8f3a", new THREE.IcosahedronGeometry(0.28, 0).translate(-0.4, 1.3, 0)), part("#7a9a40", new THREE.IcosahedronGeometry(0.28, 0).translate(0.15, 1.3, 0.1)),
    part("#d8b03a", new THREE.ConeGeometry(1.5, 0.7, 8).translate(0, 2.6, 0)), part("#6d5a45", box(0.07, 2, 0.07, 0, 1.4, 0)), part("#222222", box(0.12, 0.6, 0.6, 0.75, 0.3, 0)), part("#222222", box(0.12, 0.6, 0.6, -0.75, 0.3, 0)),
  ],
  bali: () => {
    // A tall bent bamboo pole with a hanging ornament.
    const out: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const t = i / 9;
      const y = 7.6 * Math.sin(t * 1.75);
      const z = 3 * t ** 3;
      const [y1, z1] = [7.6 * Math.sin((t + 1 / 9) * 1.75), 3 * (t + 1 / 9) ** 3];
      const len = Math.hypot(y1 - y, z1 - z);
      out.push(part(i % 2 ? "#e2c86a" : "#c9ae52", box(0.09, len + 0.03, 0.09, 0, (y + y1) / 2, (z + z1) / 2, { rx: Math.atan2(z1 - z, y1 - y) })));
      if (i > 2) out.push(part("#f0e2a0", box(0.5, 0.35, 0.03, 0, y - 0.25, z)));
    }
    out.push(part("#f0e2a0", box(0.34, 1.1, 0.34, 0, 6.6, 3, { topW: 0.2, topD: 0.2 })), part("#8a7350", box(0.5, 0.5, 0.4, 0, 1.4, 0.2)));
    return out;
  },
  lisbon: () => [
    part("#2f6b4a", new THREE.CylinderGeometry(1, 1, 2.2, 8).translate(0, 1.1, 0)), part("#e8c84a", new THREE.CylinderGeometry(1.04, 1.04, 0.5, 8).translate(0, 1.5, 0)),
    part("#2f6b4a", new THREE.ConeGeometry(1.5, 0.8, 8).translate(0, 2.6, 0)), part("#e8c84a", new THREE.SphereGeometry(0.16, 6, 4).translate(0, 3.05, 0)),
  ],
};
