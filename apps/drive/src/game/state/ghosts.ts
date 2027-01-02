import { BODIES, bodyInfo, type BodyId } from "../content/cars";
import type { GhostLap } from "../sim/ghost";

/** Kept apart from the save, so a full or broken ghost store never costs progress. */
export const GHOST_KEY = "kerbline.ghosts";
const VERSION = 1;
/** Longest lap kept: five minutes. */
const MAX_BYTES = 8 * 3 * 300;

interface Packed {
  time: number;
  body: BodyId;
  paint: string;
  from: number;
  data: string;
}
export type GhostStore = Record<string, Packed>;

/** One ghost for each track, direction and class. */
export const ghostKey = (trackKey: string, body: BodyId) => `${trackKey}/${bodyInfo(body).cls}`;

export function readGhosts(raw: string | null): GhostStore {
  const out: GhostStore = {};
  if (!raw) return out;
  try {
    const d = JSON.parse(raw);
    if (d?.version !== VERSION || typeof d.laps !== "object" || !d.laps) return out;
    for (const [key, v] of Object.entries(d.laps as Record<string, Partial<Packed> | null>).slice(0, 60)) {
      if (!/^[a-z]+(-r)?\/[DCBAS]$/.test(key) || !v) continue;
      const { time, body, paint, from, data } = v;
      if (typeof time !== "number" || !(time > 0) || typeof from !== "number" || !Number.isFinite(from)) continue;
      if (typeof data !== "string" || data.length > (MAX_BYTES * 4) / 3 + 4 || !/^[A-Za-z0-9+/]+=*$/.test(data)) continue;
      if (!BODIES.some((b) => b.id === body) || typeof paint !== "string" || !/^#[0-9a-f]{6}$/i.test(paint)) continue;
      out[key] = { time, body: body!, paint, from, data };
    }
  } catch {
    // Unreadable: start again with none.
  }
  return out;
}

export const packStore = (laps: GhostStore) => ({ version: VERSION, laps });

export function pack(g: GhostLap): Packed {
  let s = "";
  for (const b of g.data) s += String.fromCharCode(b & 255);
  return { time: Math.round(g.time * 1000) / 1000, body: g.body, paint: g.paint, from: Math.round(g.from * 100) / 100, data: btoa(s) };
}

export function unpack(p: Packed): GhostLap | null {
  try {
    return { ...p, data: Int8Array.from(atob(p.data), (c) => c.charCodeAt(0)) };
  } catch {
    return null;
  }
}

/** The store with this lap in it, or null if the one there is as fast. */
export function keepGhost(laps: GhostStore, key: string, g: GhostLap): GhostStore | null {
  if (g.data.length > MAX_BYTES || (laps[key] && laps[key].time <= g.time)) return null;
  return { ...laps, [key]: pack(g) };
}
