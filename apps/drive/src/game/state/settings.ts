import { DEFAULT_KEYS, type Action, type KeyMap } from "../input/input";
import type { StyleId } from "../render/styles";
import type { DamageMode, Difficulty } from "../sim/world";
import { clamp } from "../sim/math";
import { TRACKS, type TrackId } from "../sim/track";

export const SETTINGS_KEY = "kerbline.settings";
export type Quality = "auto" | "minimum" | "low" | "medium" | "high";

export interface Settings {
  style: StyleId;
  quality: Quality;
  master: number;
  music: number;
  effects: number;
  units: "kmh" | "mph";
  shake: number;
  difficulty: Difficulty;
  laps: number;
  track: TrackId;
  /** Race the track the other way round. */
  reverse: boolean;
  traffic: boolean;
  showFps: boolean;
  damage: DamageMode;
  /** Race your best lap in time trials. */
  ghost: boolean;
  /** Costly effects a player may turn off, whatever the quality. */
  reflections: boolean;
  fog: boolean;
  occlusion: boolean;
  shadows: boolean;
  keys: KeyMap;
}

export const DEFAULT_SETTINGS: Settings = {
  style: "neon",
  quality: "auto",
  master: 0.8,
  music: 0.5,
  effects: 0.9,
  units: "kmh",
  shake: 1,
  difficulty: "normal",
  laps: 2,
  track: "harbour",
  reverse: false,
  traffic: true,
  showFps: false,
  damage: "looks",
  ghost: true,
  reflections: true,
  fog: true,
  occlusion: true,
  shadows: true,
  keys: DEFAULT_KEYS,
};

export function readSettings(raw: string | null): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } };
  if (!raw) return s;
  let d: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return s;
    d = parsed as Record<string, unknown>;
  } catch {
    return s;
  }
  const pick = <T,>(v: unknown, list: readonly T[], fallback: T) => (list.includes(v as T) ? (v as T) : fallback);
  const unit = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? clamp(v, 0, 1) : fallback;
  s.style = pick(d.style, ["realistic", "neon", "retro"] as const, s.style);
  s.quality = pick(d.quality, ["auto", "minimum", "low", "medium", "high"] as const, s.quality);
  s.units = pick(d.units, ["kmh", "mph"] as const, s.units);
  s.difficulty = pick(d.difficulty, ["easy", "normal", "hard"] as const, s.difficulty);
  s.track = pick(d.track, TRACKS.map((t) => t.id), s.track);
  s.damage = pick(d.damage, ["off", "looks", "full"] as const, s.damage);
  s.laps = pick(d.laps, [1, 2, 3, 5], s.laps);
  s.master = unit(d.master, s.master);
  s.music = unit(d.music, s.music);
  s.effects = unit(d.effects, s.effects);
  s.shake = unit(d.shake, s.shake);
  for (const k of ["traffic", "reverse", "showFps", "ghost", "reflections", "fog", "occlusion", "shadows"] as const) {
    const v = d[k];
    if (typeof v === "boolean") s[k] = v;
  }
  if (typeof d.keys === "object" && d.keys !== null) {
    for (const a of Object.keys(DEFAULT_KEYS) as Action[]) {
      const v = (d.keys as Record<string, unknown>)[a];
      if (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "string")) s.keys[a] = v as string[];
    }
  }
  return s;
}

/** Put a key on an action and take it off any other. */
export function rebind(keys: KeyMap, action: Action, slot: number, code: string): KeyMap {
  const out = {} as KeyMap;
  for (const a of Object.keys(keys) as Action[]) {
    out[a] = keys[a].map((k) => (k === code ? "" : k));
  }
  out[action] = out[action].map((k, i) => (i === slot ? code : k));
  return out;
}
