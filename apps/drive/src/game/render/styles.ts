import type { V3 } from "./geo";

export type StyleId = "realistic" | "neon" | "retro";

export interface StyleDef {
  id: StyleId;
  name: string;
  blurb: string;
  /** City whose weather this is. Empty for Port Sarelle. */
  place: string;
  /** Sky from top to bottom. */
  zenith: string;
  mid: string;
  horizon: string;
  below: string;
  sun: { color: string; dir: V3; size: number; glow: number };
  stars: number;
  /** Hard colour bands in the sky, 0 for a smooth blend. */
  bands: number;
  fog: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  key: string;
  keyIntensity: number;
  env: number;
  shadows: boolean;
  exposure: number;
  bloom: number;
  bloomThreshold: number;
  vignette: number;
  /** 0 dry, 1 soaked. */
  wet: number;
  rain: boolean;
  /** Brightness of street lamps, signs and windows. */
  lamps: number;
  signs: number;
  windows: number;
  streetGlow: string;
  streetGlowPower: number;
  lampColor: string;
  headlights: number;
  flat: boolean;
  /** Vertical resolution to render at, 0 for native. */
  pixelHeight: number;
  asphalt: string;
  ground: string;
  water: string;
}

export const STYLES: Record<StyleId, StyleDef> = {
  realistic: {
    id: "realistic",
    name: "Realistic",
    blurb: "Low evening sun on a damp harbour road.",
    place: "",
    zenith: "#3f6f9e",
    mid: "#9db4c0",
    horizon: "#f3c795",
    below: "#8d8278",
    sun: { color: "#ffe0ae", dir: [-0.72, 0.4, 0.5], size: 0.9994, glow: 0.7 },
    stars: 0,
    bands: 0,
    fog: "#d3bfa8",
    fogNear: 130,
    fogFar: 760,
    hemiSky: "#b9cfe2",
    hemiGround: "#6d6157",
    hemi: 1.15,
    key: "#ffd6a1",
    keyIntensity: 3.6,
    env: 0.75,
    shadows: true,
    exposure: 1.12,
    bloom: 0.35,
    bloomThreshold: 2,
    vignette: 0.42,
    wet: 0.35,
    rain: false,
    lamps: 0.5,
    signs: 1.7,
    windows: 0.4,
    streetGlow: "#000000",
    streetGlowPower: 0,
    lampColor: "#ffd9a0",
    headlights: 0.4,
    flat: false,
    pixelHeight: 0,
    asphalt: "#5a5a5c",
    ground: "#6b665f",
    water: "#41606e",
  },
  neon: {
    id: "neon",
    name: "Neon night",
    blurb: "Midnight rain, sodium lamps and shop signs in the puddles.",
    place: "",
    zenith: "#04060f",
    mid: "#0d1430",
    horizon: "#4a2a4e",
    below: "#0a0b14",
    sun: { color: "#b8c8ff", dir: [0.45, 0.62, -0.62], size: 0.9996, glow: 0.12 },
    stars: 0.6,
    bands: 0,
    fog: "#171430",
    fogNear: 60,
    fogFar: 620,
    hemiSky: "#5563b8",
    hemiGround: "#33203c",
    hemi: 0.95,
    key: "#8fa6ff",
    keyIntensity: 0.55,
    env: 0.9,
    shadows: true,
    exposure: 1.16,
    bloom: 0.95,
    bloomThreshold: 2,
    vignette: 0.6,
    wet: 1,
    rain: true,
    lamps: 2.4,
    signs: 2.7,
    windows: 1.25,
    streetGlow: "#ff9a4a",
    streetGlowPower: 0.5,
    lampColor: "#ffb469",
    headlights: 1,
    flat: false,
    pixelHeight: 0,
    asphalt: "#3a3b42",
    ground: "#25242c",
    water: "#0c1a2c",
  },
  retro: {
    id: "retro",
    name: "Retro low-poly",
    blurb: "Chunky pixels, flat shading and wobbly corners.",
    place: "",
    zenith: "#2b5fd0",
    mid: "#57a8ee",
    horizon: "#ffe08a",
    below: "#74b2a8",
    sun: { color: "#fff3b0", dir: [-0.55, 0.62, 0.45], size: 0.993, glow: 0 },
    stars: 0,
    bands: 9,
    fog: "#a9d2e8",
    fogNear: 110,
    fogFar: 480,
    hemiSky: "#ffffff",
    hemiGround: "#b59a78",
    hemi: 2.1,
    key: "#fff0c4",
    keyIntensity: 2.3,
    env: 0,
    shadows: false,
    exposure: 1,
    bloom: 0,
    bloomThreshold: 1,
    vignette: 0,
    wet: 0,
    rain: false,
    lamps: 1,
    signs: 1,
    windows: 0.55,
    streetGlow: "#000000",
    streetGlowPower: 0,
    lampColor: "#ffe9a8",
    headlights: 0,
    flat: true,
    pixelHeight: 270,
    asphalt: "#6b6e7a",
    ground: "#87a56b",
    water: "#2f86c8",
  },
};

export const STYLE_LIST = [STYLES.realistic, STYLES.neon, STYLES.retro];
