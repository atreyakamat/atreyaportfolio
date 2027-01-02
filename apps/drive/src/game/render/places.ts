import type { CityId } from "../sim/city";
import type { TrackId } from "../sim/track";
import { STYLES, type StyleDef, type StyleId } from "./styles";

type Look = Partial<Omit<StyleDef, "id" | "name" | "blurb" | "flat">>;

/** How each city changes the three styles: its weather, light and air. */
const LOOKS: Record<CityId, Partial<Record<StyleId, Look>>> = {
  london: {
    realistic: {
      zenith: "#7c93a6", mid: "#b3c0c7", horizon: "#e2dccf", sun: { color: "#fff0d8", dir: [-0.6, 0.55, 0.5], size: 0.9995, glow: 0.35 },
      fog: "#c6cbcb", fogNear: 110, fogFar: 820, hemiSky: "#c6d3dc", hemiGround: "#6c6862", hemi: 1.5, key: "#fff0dc", keyIntensity: 2.5, wet: 0.6, ground: "#77736b", water: "#4c5a55",
    },
    neon: { horizon: "#3a3550", fog: "#1a1a2e", fogFar: 700, lampColor: "#ffc27a", water: "#111c28" },
    retro: { zenith: "#5f86b8", mid: "#9cb8cc", horizon: "#f1e3c0", fog: "#c3cfd2", fogFar: 560, ground: "#a89f8c", water: "#4f7f86" },
  },
  singapore: {
    realistic: {
      zenith: "#2f7cc8", mid: "#8cc0e2", horizon: "#e8eef0", sun: { color: "#fff6e2", dir: [-0.42, 0.78, 0.46], size: 0.9994, glow: 0.5 },
      fog: "#cfdfe6", fogNear: 150, fogFar: 900, hemiSky: "#c2dcf0", hemiGround: "#7d8068", hemi: 1.35, key: "#fff4de", keyIntensity: 3.7, wet: 0.22, ground: "#8b8a7e", water: "#3b7f86",
    },
    neon: { zenith: "#070616", mid: "#1c1240", horizon: "#7a2f66", fog: "#241640", fogFar: 760, lampColor: "#ffd2a0", streetGlow: "#ff7ab0", streetGlowPower: 0.4, windows: 1.5, rain: false, wet: 0.7, water: "#0d2036" },
    retro: { zenith: "#1f6fe0", mid: "#4fb4f4", horizon: "#e2f6ff", fog: "#b8e2f2", fogFar: 600, water: "#2fb0b8", ground: "#9aa884" },
  },
  tokyo: {
    realistic: {
      zenith: "#5a6fa6", mid: "#c3a9b8", horizon: "#ffc9a4", sun: { color: "#ffcfa0", dir: [-0.8, 0.36, 0.3], size: 0.9994, glow: 0.8 },
      fog: "#d8bdb4", fogNear: 100, fogFar: 760, hemiSky: "#c9c2dc", hemiGround: "#6a625e", hemi: 1.25, key: "#ffcba0", keyIntensity: 3.3, wet: 0.35, signs: 2, ground: "#74706c", water: "#4a5f72",
    },
    neon: { zenith: "#05040f", mid: "#120c30", horizon: "#5c1f5a", fog: "#1c1238", fogFar: 640, signs: 3.1, windows: 1.35, lampColor: "#e6e0ff", streetGlow: "#ff5aa8", streetGlowPower: 0.55 },
    retro: { zenith: "#5a56c8", mid: "#c08ad8", horizon: "#ffd0b0", fog: "#d8b8d8", fogFar: 520, ground: "#9a93a0" },
  },
  goa: {
    realistic: {
      zenith: "#3f86c4", mid: "#a4cbdc", horizon: "#ffe2b0", sun: { color: "#ffe6b4", dir: [-0.78, 0.44, 0.28], size: 0.9994, glow: 0.7 },
      fog: "#e0d6bc", fogNear: 150, fogFar: 900, hemiSky: "#c4dcea", hemiGround: "#7c7a4c", hemi: 1.25, key: "#ffe0a8", keyIntensity: 3.8, wet: 0.05, asphalt: "#66625e", ground: "#8d6f50", water: "#2f8a94",
    },
    neon: { zenith: "#050a1c", mid: "#0f2140", horizon: "#4a3a5a", stars: 1, fog: "#141d34", fogFar: 700, rain: false, wet: 0.35, lamps: 2, hemi: 1.05, lampColor: "#ffc27a", streetGlow: "#ffa050", streetGlowPower: 0.3, water: "#0a2434" },
    retro: { zenith: "#1f78dc", mid: "#5ac0ee", horizon: "#fff0a8", fog: "#c0e6e0", fogFar: 600, asphalt: "#7a7470", ground: "#b88a58", water: "#28b4c0" },
  },
  bali: {
    realistic: {
      zenith: "#4d8ab8", mid: "#b0ccd2", horizon: "#f4e6c8", sun: { color: "#fff0c8", dir: [-0.55, 0.56, 0.6], size: 0.9994, glow: 0.6 },
      fog: "#cfdcd0", fogNear: 130, fogFar: 880, hemiSky: "#c6dce0", hemiGround: "#5f7044", hemi: 1.35, key: "#ffefc8", keyIntensity: 3.4, wet: 0.2, asphalt: "#5e5c58", ground: "#7a6a50", water: "#2b7f8c",
    },
    neon: { zenith: "#040a18", mid: "#0c1e36", horizon: "#2f4450", stars: 1, fog: "#101f2c", fogFar: 680, rain: false, wet: 0.45, lamps: 1.9, hemi: 1.1, lampColor: "#ffb469", streetGlow: "#ff9a4a", streetGlowPower: 0.26, water: "#08222e" },
    retro: { zenith: "#2a80d0", mid: "#6cc4e0", horizon: "#f8f4c0", fog: "#bfe4d2", fogFar: 580, ground: "#8f7f52", water: "#22a8b0" },
  },
  lisbon: {
    realistic: {
      zenith: "#2f78c4", mid: "#94c2e0", horizon: "#ffe6c0", sun: { color: "#ffeabc", dir: [-0.62, 0.5, 0.6], size: 0.9994, glow: 0.6 },
      fog: "#dcdccc", fogNear: 170, fogFar: 960, hemiSky: "#c4dcf0", hemiGround: "#8a7c66", hemi: 1.25, key: "#ffe6b6", keyIntensity: 3.8, wet: 0.08, asphalt: "#6a6764", ground: "#9a8f7c", water: "#3a7a9a",
    },
    neon: { zenith: "#050818", mid: "#101c3c", horizon: "#54365a", stars: 0.8, fog: "#171a34", fogFar: 740, rain: false, wet: 0.5, lampColor: "#ffc070", water: "#0b2038" },
    retro: { zenith: "#1c6ce0", mid: "#54b0f4", horizon: "#ffeab0", fog: "#cbe2ea", fogFar: 620, ground: "#c0b090", water: "#2f8ed8" },
  },
};

const made = new Map<string, StyleDef>();
/** A style as it looks in one place. The same object every time. */
export function styleFor(id: StyleId, place?: TrackId): StyleDef {
  const look = place && LOOKS[place as CityId]?.[id];
  if (!look) return STYLES[id];
  const key = `${id}/${place}`;
  let s = made.get(key);
  if (!s) {
    s = { ...STYLES[id], ...look, place: place! };
    made.set(key, s);
  }
  return s;
}
