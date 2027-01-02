import * as THREE from "three";
import { Noise } from "../noise";
import { makeRng } from "../sim/math";
import { FACADE_BAYS, FACADE_FLOORS, WINDOWS } from "./facade";
import { SHOPS, SIGNS } from "./signs";
import type { StyleDef } from "./styles";

type Ctx = CanvasRenderingContext2D;

const FONT = `"Arial Narrow", "Helvetica Neue Condensed", "Roboto Condensed", Impact, Arial, sans-serif`;

function canvas(w: number, h: number, draw: (g: Ctx, w: number, h: number) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: false });
  if (!g) throw new Error("2D canvas is not available");
  draw(g, w, h);
  return c;
}

function texture(c: HTMLCanvasElement, style: StyleDef, opts: { srgb?: boolean; repeat?: boolean } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (style.flat) {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestMipmapLinearFilter;
  } else {
    t.anisotropy = 8;
  }
  return t;
}

interface Grain {
  seed: number;
  /** Cells across the texture. Whole numbers, so it tiles. */
  scale: number;
  /** How far the colour swings, 0 to 1. */
  fine: number;
  /** Large soft blotches. */
  broad?: number;
  /** Pebbles, one per cell. */
  stones?: number;
  /** Warm the light parts and cool the dark ones a little. */
  tint?: number;
}

/** Brightness swings are the same in every style, so work them out once. */
const grains = new Map<string, Float32Array>();
function grainField(w: number, h: number, o: Grain) {
  const key = JSON.stringify([w, h, o]);
  let f = grains.get(key);
  if (!f) {
    const n = new Noise(o.seed);
    f = new Float32Array(w * h);
    const k = o.scale / w;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let v = (n.value(x * k, y * k, o.scale) + n.value(x * k * 2, y * k * 2, o.scale * 2) - 1) * o.fine;
        if (o.broad) v += (n.fractal((x / w) * 4, (y / w) * 4, 4, 4) - 0.5) * 2 * o.broad;
        if (o.stones) v += (n.cell(x * k * 0.5, y * k * 0.5, o.scale / 2).id - 0.5) * 2 * o.stones;
        f[y * w + x] = v;
      }
    }
    grains.set(key, f);
  }
  return f;
}

/** Grain everything painted so far. */
function grain(g: Ctx, w: number, h: number, o: Grain) {
  const f = grainField(w, h, o);
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const t = o.tint ?? 0;
  for (let i = 0; i < f.length; i++) {
    const v = f[i];
    d[i * 4] *= 1 + v * (1 + t);
    d[i * 4 + 1] *= 1 + v;
    d[i * 4 + 2] *= 1 + v * (1 - t);
  }
  g.putImageData(img, 0, 0);
}

/** Plain tarmac with no lines, 12 m square. */
export function tarmacTexture(style: StyleDef) {
  const size = style.flat ? 64 : 512;
  return texture(
    canvas(size, size, (g, w, h) => {
      g.fillStyle = style.asphalt;
      g.fillRect(0, 0, w, h);
      if (style.flat) return;
      grain(g, w, h, { seed: 5, scale: 256, fine: 0.13, broad: 0.14, stones: 0.09, tint: 0.2 });
    }),
    style,
  );
}

/** 20 m across, 24 m along. */
export function roadTexture(style: StyleDef) {
  const size = style.flat ? 256 : 1024;
  return texture(
    canvas(size, size, (g, w, h) => {
      const rnd = makeRng(3);
      g.fillStyle = style.asphalt;
      g.fillRect(0, 0, w, h);
      const px = w / 20;
      if (!style.flat) {
        grain(g, w, h, { seed: 5, scale: 512, fine: 0.13, broad: 0.16, stones: 0.09, tint: 0.2 });
        for (let i = 0; i < 9; i++) {
          g.fillStyle = `rgba(${rnd() > 0.5 ? "0,0,0" : "255,255,255"},${0.03 + rnd() * 0.05})`;
          g.fillRect(rnd() * w, rnd() * h, (1 + rnd() * 4) * px, (2 + rnd() * 6) * px);
        }
        // Worn wheel tracks.
        for (const lane of [2.9, 7.6, 12.4, 17.1]) {
          for (const off of [-0.85, 0.85]) {
            const x = (lane + off) * px;
            const grad = g.createLinearGradient(x - px * 0.5, 0, x + px * 0.5, 0);
            grad.addColorStop(0, "rgba(0,0,0,0)");
            grad.addColorStop(0.5, "rgba(0,0,0,.2)");
            grad.addColorStop(1, "rgba(0,0,0,0)");
            g.fillStyle = grad;
            g.fillRect(x - px * 0.5, 0, px, h);
          }
        }
        g.strokeStyle = "rgba(10,10,12,.5)";
        g.lineWidth = 1.6;
        for (let i = 0; i < 7; i++) {
          let x = rnd() * w;
          let y = rnd() * h;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 9; k++) {
            x += (rnd() - 0.5) * 34;
            y += rnd() * 26;
            g.lineTo(x, y);
          }
          g.stroke();
        }
      }
      const line = (x: number, wide: number, color: string, dash: boolean) => {
        g.fillStyle = color;
        const len = h / 24;
        if (!dash) g.fillRect((x - wide / 2) * px, 0, wide * px, h);
        else for (let k = 0; k < 3; k++) g.fillRect((x - wide / 2) * px, (k * 8 + 1) * len, wide * px, 3 * len);
      };
      const wide = style.flat ? 0.3 : 0.16;
      line(0.75, wide, "#e8c14a", false);
      line(19.25, wide, "#e6e4dc", false);
      for (const x of [5.25, 10, 14.75]) line(x, wide, "#dedcd4", true);
      if (!style.flat) {
        // Rub the paint away in places.
        const wear = new Noise(9);
        g.fillStyle = "rgba(60,60,62,.55)";
        for (const x of [0.75, 5.25, 10, 14.75, 19.25]) {
          for (let y = 0; y < h; y += 2) {
            for (let k = -2; k <= 2; k++) {
              if (wear.fractal(x * 3 + k * 0.4, (y / h) * 64, 2, 64) > 0.58) g.fillRect(x * px + k * 2, y, 2, 2);
            }
          }
        }
      }
    }),
    style,
  );
}

interface Facade {
  map: THREE.Texture;
  glow: THREE.Texture;
}

/** Eight bays by eight floors of windows. Day colour plus a lit-window map. */
/** `pale` gives light walls, for tinting each house its own colour. */
export function facadeTextures(kind: number, style: StyleDef, pale = false): Facade {
  const cell = style.flat ? 16 : kind === 0 ? 128 : 64;
  const W = cell * FACADE_BAYS;
  const H = cell * FACADE_FLOORS;
  const wall = [
    ["#8d6a58", "#7b5a4b"],
    ["#a39d92", "#8f897e"],
    ["#5d6f7c", "#465560"],
    ["#c2b59b", "#a99c82"],
    ["#6d7f78", "#586a63"],
  ][kind];
  if (pale) wall.splice(0, 2, kind === 2 ? "#8fa6b4" : "#efebe2", kind === 2 ? "#465560" : "#d6d0c4");
  const retroWall = pale ? (kind === 2 ? "#9cc4dc" : "#fbf6ea") : ["#c8694a", "#d9c49a", "#4f7fa8", "#e8d9a0", "#63a08a"][kind];
  const rnd = makeRng(100 + kind);
  const lit: { x: number; y: number; w: number; h: number; c: string; a: number }[] = [];
  const day = canvas(W, H, (g) => {
    g.fillStyle = style.flat ? retroWall : wall[0];
    g.fillRect(0, 0, W, H);
    if (!style.flat) {
      grain(g, W, H, { seed: 20 + kind, scale: 128, fine: 0.07, broad: 0.13, tint: 0.3 });
      if (kind === 0) {
        // Mortar lines, matching the relief in bake.ts.
        g.fillStyle = "rgba(205,190,170,.16)";
        const row = H / (FACADE_FLOORS * 44);
        const brick = W / (FACADE_BAYS * 15);
        for (let r = 0; r < FACADE_FLOORS * 44; r++) {
          g.fillRect(0, H - r * row, W, 1);
          for (let b = 0; b < FACADE_BAYS * 15; b++) g.fillRect((b + (r % 2) * 0.5) * brick, H - (r + 1) * row, 1, row);
        }
      }
    }
    for (let f = 0; f < FACADE_FLOORS; f++) {
      for (let b = 0; b < FACADE_BAYS; b++) {
        const x = b * cell;
        const y = f * cell;
        const [wx, wy, ww, wh] = WINDOWS[kind];
        const px = x + wx * cell;
        const py = y + wy * cell;
        const pw = ww * cell;
        const ph = wh * cell;
        if (kind === 3 && !style.flat) {
          g.fillStyle = wall[1];
          g.fillRect(x, y, cell * 0.14, cell);
        }
        if (!style.flat) {
          g.fillStyle = "rgba(0,0,0,.35)";
          g.fillRect(px - 2, py - 2, pw + 4, ph + 4);
          g.fillStyle = "rgba(255,255,255,.2)";
          g.fillRect(px - 3, py + ph + 1, pw + 6, 3);
        }
        const grad = g.createLinearGradient(0, py, 0, py + ph);
        // Glass towers mirror a pale sky by day, so their panes are bluer and closer in tone.
        const dark = 26 + rnd() * 30;
        const sky = 74 + rnd() * 34;
        const mirror = kind === 2 && style.id !== "neon";
        grad.addColorStop(0, mirror ? `rgb(${sky + 26},${sky + 62},${sky + 88})` : `rgb(${dark + 42},${dark + 58},${dark + 74})`);
        grad.addColorStop(1, mirror ? `rgb(${sky - 18},${sky + 12},${sky + 34})` : `rgb(${dark},${dark + 8},${dark + 16})`);
        g.fillStyle = style.flat ? (kind === 2 ? "#a7d3ea" : "#2f4a66") : grad;
        g.fillRect(px, py, pw, ph);
        if (!style.flat && kind !== 2) {
          g.fillStyle = "rgba(20,20,22,.75)";
          g.fillRect(px + pw / 2 - 1, py, 2, ph);
          if (rnd() > 0.6) {
            g.fillStyle = `rgba(225,215,195,${0.25 + rnd() * 0.4})`;
            g.fillRect(px, py, pw, ph * (0.2 + rnd() * 0.5));
          }
        }
        const chance = kind === 2 && style.id !== "neon" ? 0.07 : [0.36, 0.42, 0.3, 0.4, 0.26][kind];
        if (rnd() < chance) {
          const c = ["#ffcf8a", "#ffe2b8", "#ffb866", "#cfe4ff", "#ffd9a0"][Math.floor(rnd() * 5)];
          lit.push({ x: px, y: py, w: pw, h: ph, c, a: 0.35 + rnd() * 0.65 });
        }
      }
    }
  });
  const night = canvas(W, H, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    for (const l of lit) {
      g.globalAlpha = l.a;
      g.fillStyle = l.c;
      g.fillRect(l.x, l.y, l.w, l.h);
      if (!style.flat) {
        g.globalAlpha = 0.5;
        g.fillStyle = "#000";
        g.fillRect(l.x + l.w / 2 - 1, l.y, 2, l.h);
        g.fillRect(l.x + l.w * 0.1, l.y + l.h * 0.62, l.w * 0.3, l.h * 0.38);
      }
    }
    g.globalAlpha = 1;
  });
  return { map: texture(day, style), glow: texture(night, style) };
}

/** A strip of eight shopfronts, each 8 m wide and 4.4 m tall. */
export function shopTextures(style: StyleDef) {
  const cw = style.flat ? 32 : 192;
  const H = style.flat ? 32 : 128;
  const W = cw * SHOPS;
  const awnings = ["#a83232", "#2f6f66", "#c98a1f", "#38507a", "#7a3b5c", "#5a6b34", "#2b2d33", "#b5542c"];
  const inside = ["#ffdf9e", "#bfefff", "#ffc06a", "#ffe9c9", "#ff9ad0", "#d8ffd0", "#ffffff", "#ffb84d"];
  const rnd = makeRng(44);
  const night = document.createElement("canvas");
  night.width = W;
  night.height = H;
  const n = night.getContext("2d")!;
  n.fillStyle = "#000";
  n.fillRect(0, 0, W, H);
  const day = canvas(W, H, (g) => {
    g.fillStyle = "#4b4844";
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < SHOPS; i++) {
      const x = i * cw;
      g.fillStyle = ["#59534c", "#6a5648", "#474c52"][i % 3];
      g.fillRect(x, 0, cw, H);
      const closed = i === 6;
      const gx = x + cw * 0.08;
      const gw = cw * 0.84;
      const gy = H * 0.34;
      const gh = H * 0.56;
      if (closed) {
        g.fillStyle = "#777c80";
        g.fillRect(gx, gy, gw, gh);
        g.fillStyle = "rgba(0,0,0,.3)";
        for (let y = gy; y < gy + gh; y += 5) g.fillRect(gx, y, gw, 1.5);
      } else {
        g.fillStyle = "#26303a";
        g.fillRect(gx, gy, gw, gh);
        const grad = n.createLinearGradient(0, gy, 0, gy + gh);
        grad.addColorStop(0, inside[i]);
        grad.addColorStop(1, "#30241a");
        n.fillStyle = grad;
        n.globalAlpha = 0.9;
        n.fillRect(gx, gy, gw, gh);
        n.globalAlpha = 1;
        for (let k = 0; k < 9; k++) {
          const bx = gx + rnd() * gw * 0.9;
          const bh = gh * (0.15 + rnd() * 0.35);
          n.fillStyle = "rgba(0,0,0,.65)";
          n.fillRect(bx, gy + gh - bh, cw * 0.05 + rnd() * cw * 0.05, bh);
          g.fillStyle = "rgba(150,140,120,.35)";
          g.fillRect(bx, gy + gh - bh, cw * 0.06, bh);
        }
        for (const m of [0.33, 0.66]) {
          g.fillStyle = "#1a1b1e";
          g.fillRect(gx + gw * m, gy, 3, gh);
          n.fillStyle = "#000";
          n.fillRect(gx + gw * m, gy, 3, gh);
        }
      }
      g.fillStyle = awnings[i];
      g.fillRect(x + cw * 0.05, H * 0.2, cw * 0.9, H * 0.15);
      if (i % 2 === 0) {
        g.fillStyle = "rgba(255,255,255,.55)";
        for (let k = 0; k < 6; k++) g.fillRect(x + cw * (0.05 + k * 0.15), H * 0.2, cw * 0.075, H * 0.15);
      }
    }
  });
  return { map: texture(day, style), glow: texture(night, style) };
}

/** 4 x 4 atlas of glowing signs. */
export function signTexture(style: StyleDef, list: readonly { text: string; sub?: string; color: string; tall?: boolean }[] = SIGNS) {
  const C = style.flat ? 96 : 320;
  return texture(
    canvas(C * 4, C * 4, (g) => {
      g.fillStyle = "#07080b";
      g.fillRect(0, 0, C * 4, C * 4);
      list.forEach((s, i) => {
        const x = (i % 4) * C;
        const y = Math.floor(i / 4) * C;
        g.save();
        g.beginPath();
        g.rect(x, y, C, C);
        g.clip();
        g.translate(x + C / 2, y + C / 2);
        // Tall signs use a 1:2 face, wide signs a 2:1 face; both fill the cell.
        g.scale(s.tall ? 1.7 : 1, s.tall ? 0.85 : 1.7);
        const wBox = s.tall ? C * 0.5 : C * 0.9;
        const hBox = s.tall ? C * 1.04 : C * 0.5;
        g.strokeStyle = s.color;
        g.lineWidth = C * 0.014;
        if (!style.flat) {
          g.shadowColor = s.color;
          g.shadowBlur = C * 0.05;
        }
        g.strokeRect(-wBox / 2, -hBox / 2, wBox, hBox);
        g.fillStyle = s.color;
        g.textAlign = "center";
        g.textBaseline = "middle";
        if (s.tall) {
          const letters = s.text.replace(" ", "").split("");
          const step = (hBox * 0.9) / letters.length;
          g.font = `700 ${Math.min(step * 1.05, wBox * 0.7)}px ${FONT}`;
          letters.forEach((l, k) => g.fillText(l, 0, -hBox * 0.45 + step * (k + 0.55)));
        } else {
          g.font = `italic 700 ${C * 0.2}px ${FONT}`;
          g.fillText(s.text, 0, s.sub ? -C * 0.05 : C * 0.01, wBox * 0.88);
          if (s.sub) {
            g.fillStyle = "#fff";
            g.font = `400 ${C * 0.09}px ${FONT}`;
            g.fillText(s.sub, 0, C * 0.13, wBox * 0.8);
          }
        }
        g.restore();
      });
    }),
    style,
    { repeat: false },
  );
}

export function chevronTexture(style: StyleDef) {
  return texture(
    canvas(128, 64, (g, w, h) => {
      g.fillStyle = "#f3f1ea";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#d8302a";
      for (const x of [0, 64]) {
        g.beginPath();
        g.moveTo(x + 8, 0);
        g.lineTo(x + 34, 0);
        g.lineTo(x + 60, h / 2);
        g.lineTo(x + 34, h);
        g.lineTo(x + 8, h);
        g.lineTo(x + 34, h / 2);
        g.fill();
      }
    }),
    style,
  );
}

export function kerbTexture(style: StyleDef) {
  return texture(
    canvas(16, 64, (g, w, h) => {
      g.fillStyle = "#ece8de";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#cf2f28";
      g.fillRect(0, 0, w, h / 2);
    }),
    style,
  );
}

export function concreteTexture(style: StyleDef, tone = "#9a968e", seed = 1) {
  const s = style.flat ? 32 : 256;
  return texture(
    canvas(s, s, (g, w, h) => {
      g.fillStyle = tone;
      g.fillRect(0, 0, w, h);
      if (style.flat) return;
      grain(g, w, h, { seed, scale: 128, fine: 0.1, broad: 0.2, tint: 0.2 });
      g.fillStyle = "rgba(0,0,0,.22)";
      g.fillRect(0, 0, 2, h);
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "rgba(0,0,0,.05)");
      grad.addColorStop(1, "rgba(30,24,18,.3)");
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }),
    style,
  );
}

/** Paving slabs, 5 m square. Light, so each city can tint its own. */
export function slabTexture(style: StyleDef) {
  const s = style.flat ? 32 : 512;
  return texture(
    canvas(s, s, (g, w, h) => {
      g.fillStyle = "#e6e2d9";
      g.fillRect(0, 0, w, h);
      if (style.flat) return;
      const n = 6;
      const k = w / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          g.fillStyle = `rgba(40,34,28,${(((r * 5 + c * 11) % 7) / 7) * 0.13})`;
          g.fillRect(c * k, r * k, k, k);
        }
      }
      grain(g, w, h, { seed: 17, scale: 128, fine: 0.09, broad: 0.1, tint: 0.15 });
      g.fillStyle = "rgba(30,26,22,.34)";
      for (let i = 0; i < n; i++) {
        g.fillRect(0, i * k, w, 2);
        for (let c = 0; c < n; c++) g.fillRect((c + (i % 2) / 2) * k, i * k, 2, k);
      }
    }),
    style,
  );
}

/** Rows of roof tiles, 3 m square. Light, so each roof can have its own colour. */
export function tileTexture(style: StyleDef) {
  const s = style.flat ? 32 : 256;
  return texture(
    canvas(s, s, (g, w, h) => {
      g.fillStyle = "#efece6";
      g.fillRect(0, 0, w, h);
      const rows = style.flat ? 4 : 10;
      const row = h / rows;
      for (let r = 0; r < rows; r++) {
        g.fillStyle = "rgba(0,0,0,.34)";
        g.fillRect(0, r * row, w, Math.max(1, row * 0.16));
        if (style.flat) continue;
        const cols = 12;
        for (let c = 0; c < cols; c++) {
          g.fillStyle = `rgba(0,0,0,${(((r * 7 + c * 13) % 9) / 9) * 0.16})`;
          g.fillRect((c + (r % 2) / 2) * (w / cols), r * row, w / cols, row);
          g.fillStyle = "rgba(0,0,0,.2)";
          g.fillRect((c + (r % 2) / 2) * (w / cols), r * row, 1.5, row);
        }
      }
      if (!style.flat) grain(g, w, h, { seed: 12, scale: 64, fine: 0.08, broad: 0.14, tint: 0.2 });
    }),
    style,
  );
}

let blob: THREE.Texture | null = null;
/** Soft round blob used for light pools and smoke. One copy for everything. */
export function blobTexture() {
  if (blob) return blob;
  const t = new THREE.CanvasTexture(
    canvas(64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, "rgba(255,255,255,1)");
      r.addColorStop(0.4, "rgba(255,255,255,.5)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    }),
  );
  blob = t;
  return t;
}

/** The start gantry banner. */
export function bannerTexture(style: StyleDef) {
  return texture(
    canvas(1024, 96, (g, w, h) => {
      g.fillStyle = "#15181c";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? "#f3f1ea" : "#e5322d";
        for (const base of [0, w - 200]) {
          g.beginPath();
          g.moveTo(base + i * 25, h);
          g.lineTo(base + i * 25 + 25, h);
          g.lineTo(base + i * 25 + 50, 0);
          g.lineTo(base + i * 25 + 25, 0);
          g.fill();
        }
      }
      g.fillStyle = "#15181c";
      g.fillRect(222, 0, w - 444, h);
      g.fillStyle = "#f3f1ea";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `italic 700 70px ${FONT}`;
      g.fillText("PORT SARELLE LOOP", w / 2, h / 2 + 4, 540);
    }),
    style,
    { repeat: false },
  );
}

let under: THREE.Texture | null = null;
/** Soft box shadow that sits under a car, darkest across the whole floor. */
export function underShadowTexture() {
  under ??= new THREE.CanvasTexture(
    canvas(64, 128, (g, w, h) => {
      const img = g.createImageData(w, h);
      const edge = (t: number) => {
        const k = Math.min(1, Math.max(0, (1 - Math.abs(t * 2 - 1)) / 0.42));
        return k * k * (3 - 2 * k);
      };
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
          img.data[i + 3] = 255 * edge((x + 0.5) / w) * edge((y + 0.5) / h);
        }
      }
      g.putImageData(img, 0, 0);
    }),
  );
  return under;
}

let puff: THREE.CanvasTexture | undefined;
/** One ragged ball of smoke: lumpy outline in alpha, light and shade in colour. */
export function puffTexture() {
  if (puff) return puff;
  const lumps = Array.from({ length: 34 }, (_, i) => {
    const a = i * 2.39996;
    const r = 0.29 * Math.sqrt((i + 0.5) / 34);
    return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.07 + 0.075 * ((i * 0.618) % 1)];
  });
  puff = new THREE.CanvasTexture(
    canvas(128, 128, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const u = (x + 0.5) / w;
          const v = (y + 0.5) / h;
          let thick = 0;
          let light = 0;
          for (const [cx, cy, r] of lumps) {
            const d = ((u - cx) ** 2 + (v - cy) ** 2) / (r * r);
            const k = Math.exp(-d * 1.3);
            thick += k;
            light += k * (0.5 - (v - cy) / r * 0.35);
          }
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = 255 * Math.min(1, Math.max(0, light / Math.max(thick, 0.001)));
          img.data[i + 3] = 255 * (1 - Math.exp(-thick * 0.55));
        }
      }
      g.putImageData(img, 0, 0);
    }),
  );
  return puff;
}
