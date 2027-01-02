import * as THREE from "three";
import { Noise } from "../noise";
import { FACADE_BAYS, FACADE_FLOORS, WINDOWS } from "./facade";

/**
 * Surface relief worked out from height fields. Each recipe describes height
 * in metres, roughness and metalness. From that come two textures: a normal
 * map, and one that packs occlusion, roughness and metalness into R, G and B
 * so a material only spends one slot on all three.
 */
interface Point {
  /** Metres above the surface. */
  h: number;
  rough: number;
  metal?: number;
  /** Extra darkness for corners the height does not show, 0 to 1. */
  shade?: number;
}
interface Recipe {
  w: number;
  h: number;
  /** Size of the tile in metres. */
  metres: [number, number];
  at: (u: number, v: number) => Point;
  /** How far occlusion looks, in texels. */
  reach?: number;
}
interface Pixels {
  w: number;
  h: number;
  normal: Uint8Array;
  orm: Uint8Array;
}

/** v runs up, the way texture coordinates do. */
export function bakePixels(r: Recipe): Pixels {
  const { w, h } = r;
  const n = w * h;
  const height = new Float32Array(n);
  const orm = new Uint8Array(n * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const p = r.at((x + 0.5) / w, (y + 0.5) / h);
      height[i] = p.h;
      orm[i * 4] = 255 * (1 - (p.shade ?? 0));
      orm[i * 4 + 1] = 255 * Math.min(1, Math.max(0.03, p.rough));
      orm[i * 4 + 2] = 255 * (p.metal ?? 0);
      orm[i * 4 + 3] = 255;
    }
  }
  const mx = r.metres[0] / w;
  const my = r.metres[1] / h;
  const normal = new Uint8Array(n * 4);
  const reach = r.reach ?? 3;
  for (let y = 0; y < h; y++) {
    const up = ((y + 1) % h) * w;
    const dn = ((y + h - 1) % h) * w;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const nx = (height[y * w + ((x + w - 1) % w)] - height[y * w + ((x + 1) % w)]) / (2 * mx);
      const ny = (height[dn + x] - height[up + x]) / (2 * my);
      const l = 127.5 / Math.hypot(nx, ny, 1);
      normal[i * 4] = 127.5 + nx * l;
      normal[i * 4 + 1] = 127.5 + ny * l;
      normal[i * 4 + 2] = 127.5 + l;
      normal[i * 4 + 3] = 255;
      // Lower than what is around it means less light gets in.
      let around = 0;
      for (const [dx, dy] of RING) {
        around += Math.max(0, height[((y + dy * reach + h) % h) * w + ((x + dx * reach + w) % w)] - height[i]);
      }
      orm[i * 4] *= 1 / (1 + (around / RING.length / (reach * Math.min(mx, my))) * 1.6);
    }
  }
  return { w, h, normal, orm };
}
const RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 1 inside a rectangle, soft at the edge. */
const inside = (u: number, v: number, x: number, y: number, w: number, h: number, soft: number) =>
  smooth(x - soft, x + soft, u) * smooth(x + w + soft, x + w - soft, u) * smooth(y - soft, y + soft, v) * smooth(y + h + soft, y + h - soft, v);

const RECIPES = {
  asphalt(): Recipe {
    const n = new Noise(41);
    return {
      w: 512, h: 512, metres: [2.5, 2.5], reach: 2,
      at(u, v) {
        const c = n.cell(u * 150, v * 150, 150);
        const stone = Math.max(0, 0.62 - c.f1) * (0.5 + c.id * 0.5);
        const wave = n.fractal(u * 5, v * 5, 4, 5);
        return { h: stone * 0.0085 + wave * 0.01, rough: 0.94 - stone * 0.32 };
      },
    };
  },
  concrete(): Recipe {
    const n = new Noise(52);
    return {
      w: 512, h: 512, metres: [2.6, 4],
      at(u, v) {
        const c = n.cell(u * 34, v * 52, 0);
        const pit = c.id > 0.8 ? smooth(0.28, 0.1, c.f1) : 0;
        const rough = n.fractal(u * 24, v * 32, 4, 8);
        // Joint between cast blocks, one per tile.
        const joint = smooth(0.012, 0.004, Math.min(v, 1 - v));
        const dust = n.fractal(u * 4, v * 4, 4, 4);
        return { h: rough * 0.007 - pit * 0.007 - joint * 0.02, rough: 0.78 + dust * 0.24, shade: joint * 0.4 };
      },
    };
  },
  kerb(): Recipe {
    const n = new Noise(63);
    return {
      w: 128, h: 256, metres: [0.67, 2.4],
      at(u, v) {
        const k = (v * 4) % 1;
        const gap = smooth(0.05, 0.015, Math.min(k, 1 - k));
        const bevel = smooth(0, 0.12, Math.min(u, 1 - u));
        const worn = n.fractal(u * 6, v * 24, 3, 6);
        return { h: bevel * 0.03 - gap * 0.02 + worn * 0.006, rough: 0.42 + worn * 0.5, shade: gap * 0.5 };
      },
    };
  },
  /** Rows of worn paving stones. */
  setts(): Recipe {
    const n = new Noise(85);
    return {
      w: 256, h: 256, metres: [2, 2],
      at(u, v) {
        const row = Math.floor(v * 12);
        const x = u * 8 + (row % 2) * 0.5;
        const col = Math.floor(x) % 8;
        const [a, b] = [x % 1, (v * 12) % 1];
        const edge = Math.min(Math.min(a, 1 - a) * 0.25, Math.min(b, 1 - b) * 0.167);
        const dome = smooth(0.004, 0.05, edge);
        const lift = n.value(col + 0.5, row + 0.5, 0);
        return { h: dome * (0.018 + lift * 0.01), rough: 0.92 - dome * 0.34 + lift * 0.1, shade: (1 - dome) * 0.55 };
      },
    };
  },
  tyre(): Recipe {
    const n = new Noise(74);
    return {
      w: 1024, h: 128, metres: [2.05, 0.42], reach: 2,
      at(u, v) {
        // The tread band is the middle fifth of the profile, sidewalls either side.
        const t = (v - 0.4) / 0.2;
        const grit = n.value(u * 256, v * 64, 0) * 0.0006;
        if (t > 0 && t < 1) {
          const groove = [0.22, 0.5, 0.78].some((g) => Math.abs(t - g) < 0.045);
          const side = Math.abs(t - 0.5);
          const sipe = ((u * 72 + side * 1.6) % 1) < 0.16 && side > 0.12;
          return { h: (groove ? -0.007 : sipe ? -0.005 : 0) + grit, rough: groove || sipe ? 1 : 0.82, shade: groove || sipe ? 0.45 : 0 };
        }
        const s = v < 0.4 ? v / 0.4 : (1 - v) / 0.4;
        const ring = Math.abs(((s * 5) % 1) - 0.5) < 0.12 && s > 0.45 ? 0.0012 : 0;
        // Raised blocks that read as lettering without spelling anything.
        const word = s > 0.58 && s < 0.8 && (u * 4) % 1 < 0.42 && n.value(u * 90, 3.3, 90) > 0.42 ? 0.0016 : 0;
        return { h: ring + word + grit, rough: 0.72 - word * 90 };
      },
    };
  },
  /** Shopfront strip: glass set back behind frames under an awning. */
  shops(): Recipe {
    const n = new Noise(85);
    return {
      w: 1024, h: 128, metres: [64, 4.4],
      at(u, v) {
        const i = Math.floor(u * 8);
        const x = (u * 8) % 1;
        const glass = inside(x, v, 0.08, 0.1, 0.84, 0.56, 0.008);
        const shut = i === 6;
        const slat = shut ? Math.sin(v * 200) * 0.02 : 0;
        const mull = [0.36, 0.64].some((m) => Math.abs(x - m) < 0.01) ? 0.06 : 0;
        return {
          h: -0.12 * glass + (glass > 0.5 ? slat + (shut ? 0 : mull) : 0),
          rough: glass > 0.5 && !shut ? 0.07 : 0.62 + n.fractal(u * 64, v * 4, 3, 0) * 0.35,
          metal: shut && glass > 0.5 ? 0.4 : 0,
          shade: glass * 0.2 * smooth(0.45, 0.66, v),
        };
      },
    };
  },
  facade0: () => facade(0),
  facade1: () => facade(1),
  facade2: () => facade(2),
  facade3: () => facade(3),
  facade4: () => facade(4),
} satisfies Record<string, () => Recipe>;

export type DetailId = keyof typeof RECIPES;

function facade(kind: number): Recipe {
  const n = new Noise(96 + kind);
  const cell = kind === 0 ? 128 : 64;
  const [wx, wy, ww, wh] = WINDOWS[kind];
  return {
    w: cell * FACADE_BAYS, h: cell * FACADE_FLOORS, metres: [3.3 * FACADE_BAYS, 3.4 * FACADE_FLOORS], reach: 3,
    at(u, v) {
      const x = (u * FACADE_BAYS) % 1;
      // Windows are laid out from the top of each floor.
      const y = 1 - ((v * FACADE_FLOORS) % 1);
      const hole = inside(x, y, wx, wy, ww, wh, 0.012);
      const sill = inside(x, y, wx - 0.05, wy + wh, ww + 0.1, 0.05, 0.01);
      const bar = kind !== 2 && Math.abs(x - wx - ww / 2) < 0.014 ? 0.05 : 0;
      const grit = n.fractal(u * 128, v * 128, 3, 128);
      let h = grit * 0.012;
      let rough = 0.76 + grit * 0.22;
      if (kind === 0) {
        // Brick courses: 7.5 cm high, 22 cm long, every other row shifted.
        const row = v * FACADE_FLOORS * 44;
        const along = u * FACADE_BAYS * 15 + (Math.floor(row) % 2) * 0.5;
        const mortar = Math.min(row % 1, 1 - (row % 1)) < 0.16 || Math.min(along % 1, 1 - (along % 1)) < 0.055;
        h += mortar ? -0.012 : n.value(Math.floor(along) * 0.7, Math.floor(row) * 0.7) * 0.006;
        if (mortar) rough = 0.98;
      }
      if (kind === 1) h += Math.abs(((y * 2) % 1) - 0.5) < 0.03 ? -0.025 : 0;
      if (kind === 3 && x < 0.14) h += 0.08;
      if (kind === 4) h += y > 0.94 ? 0.07 : 0;
      if (hole > 0.5) rough = 0.06;
      return {
        h: h * (1 - hole) - 0.14 * hole + sill * 0.07 + hole * bar,
        rough,
        metal: hole > 0.5 ? (kind === 2 ? 0.75 : 0.25) : 0,
        shade: hole * 0.35 * smooth(wy + 0.18, wy, y),
      };
    },
  };
}

/** Working a recipe out is slow, so its pixels are kept. Textures are not. */
const pixels = new Map<DetailId, Pixels>();

export interface DetailTextures {
  normal: THREE.Texture;
  orm: THREE.Texture;
}

/** One set of relief textures per stage. Nothing is uploaded until asked for. */
export class Details {
  private readonly made = new Map<string, DetailTextures>();

  get(id: DetailId, repeat: [number, number] = [1, 1]): DetailTextures {
    const key = `${id}/${repeat}`;
    let t = this.made.get(key);
    if (!t) {
      let p = pixels.get(id);
      if (!p) {
        p = bakePixels(RECIPES[id]());
        pixels.set(id, p);
      }
      const make = (data: Uint8Array) => {
        const tex = new THREE.DataTexture(data, p.w, p.h, THREE.RGBAFormat);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = true;
        tex.anisotropy = 8;
        tex.repeat.set(...repeat);
        tex.needsUpdate = true;
        return tex;
      };
      t = { normal: make(p.normal), orm: make(p.orm) };
      this.made.set(key, t);
    }
    return t;
  }

  dispose() {
    for (const t of this.made.values()) {
      t.normal.dispose();
      t.orm.dispose();
    }
    this.made.clear();
  }
}
