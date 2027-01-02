import {
  BODIES,
  bodyInfo,
  FINISHES,
  GLOWS,
  MAX_PART_LEVEL,
  PARTS,
  SPOILERS,
  STOCK_BUILD,
  STRIPES,
  WHEELS,
  type BodyId,
  type CarBuild,
  type PartId,
} from "../content/cars";
import { clamp } from "../sim/math";

export const SAVE_KEY = "kerbline.save";
export const SAVE_VERSION = 2;
export const START_CASH = 2500;

export interface Records {
  wins: number;
  races: number;
  topHeat: number;
  escapes: number;
  bestPursuit: number;
}

/** Best times on one track in one direction. 0 is none yet. */
export interface TrackTimes {
  lap: number;
  /** Three-lap race. */
  race: number;
}

/** What the player has done in one open city. */
export interface CityLog {
  cards: number[];
  sights: string[];
  /** Best speed past each camera, km/h. */
  cameras: number[];
  jobs: number;
  /** Where the car was left. */
  spot: { x: number; z: number; heading: number } | null;
}

export interface SaveGame {
  version: number;
  cash: number;
  current: BodyId;
  /** One saved build per body. */
  garage: Record<BodyId, CarBuild>;
  /** Highest level bought for each part, per body. */
  owned: Record<BodyId, Record<PartId, number>>;
  /** Cars the player owns. */
  cars: BodyId[];
  records: Records;
  /** Best times, by track key such as "harbour" or "harbour-r". */
  times: Record<string, TrackTimes>;
  /** Career events won, by id. */
  career: string[];
  /** Open cities, by id. Left out of saves made before there were any. */
  cities: Record<string, CityLog>;
}

const zeroParts = (): Record<PartId, number> => ({ engine: 0, gearbox: 0, tyres: 0, brakes: 0, nitro: 0 });

/** Every car is open from the start. Set to false to bring back buying and winning them. */
const ALL_CARS_UNLOCKED = true;
const isFree = (b: { price: number }) => ALL_CARS_UNLOCKED || b.price === 0;

export function newSave(): SaveGame {
  const garage = {} as SaveGame["garage"];
  const owned = {} as SaveGame["owned"];
  for (const b of BODIES) {
    garage[b.id] = { ...STOCK_BUILD, ...b.look, body: b.id, parts: zeroParts() };
    owned[b.id] = zeroParts();
  }
  return {
    version: SAVE_VERSION,
    cash: START_CASH,
    current: "skua",
    garage,
    owned,
    cars: BODIES.filter(isFree).map((b) => b.id),
    times: {},
    career: [],
    cities: {},
    records: { wins: 0, races: 0, topHeat: 0, escapes: 0, bestPursuit: 0 },
  };
}

type Loose = Record<string, unknown>;
const isObj = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number, lo = 0, hi = 1e9) =>
  typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
const hex = (v: unknown, fallback: string) =>
  typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
const oneOf = <T extends string>(v: unknown, list: readonly { id: T }[], fallback: T): T =>
  list.find((x) => x.id === v)?.id ?? fallback;

/**
 * One step for each old version, applied in turn, so any older save can be
 * brought up to date. Never edit a step once a version has been released.
 */
const MIGRATE: Record<number, (d: Loose) => Loose> = {
  // Version 1 had one track, one record and four cars that everyone owned.
  1: (d) => {
    const old = isObj(d.records) ? d.records : {};
    return {
      ...d,
      version: 2,
      cars: ["wrasse", "skua", "thresher", "needle"],
      times: { harbour: { lap: old.bestLap, race: old.bestRace } },
      career: [],
    };
  },
};

/** Accept anything, return a save that is safe to play. */
export function readSave(raw: string | null): SaveGame {
  const base = newSave();
  if (!raw) return base;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return base;
  }
  if (!isObj(data)) return base;
  while (isObj(data) && typeof data.version === "number" && MIGRATE[data.version]) data = MIGRATE[data.version](data);
  if (!isObj(data) || data.version !== SAVE_VERSION) return base;
  const cars = Array.isArray(data.cars) ? data.cars : [];
  base.cars = BODIES.filter((b) => isFree(b) || cars.includes(b.id)).map((b) => b.id);
  if (Array.isArray(data.career)) base.career = [...new Set(data.career.filter((e): e is string => typeof e === "string" && e.length < 40))].slice(0, 200);
  if (isObj(data.times)) {
    for (const [key, t] of Object.entries(data.times).slice(0, 40)) {
      if (!/^[a-z]+(-r)?$/.test(key) || !isObj(t)) continue;
      const row = { lap: num(t.lap, 0), race: num(t.race, 0) };
      if (row.lap || row.race) base.times[key] = row;
    }
  }
  if (isObj(data.cities)) {
    for (const [id, c] of Object.entries(data.cities).slice(0, 20)) {
      if (!/^[a-z]{2,12}$/.test(id) || !isObj(c)) continue;
      const spot = isObj(c.spot) ? c.spot : null;
      const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 40) : []);
      base.cities[id] = {
        cards: [...new Set(list(c.cards).filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 40))],
        sights: [...new Set(list(c.sights).filter((n): n is string => typeof n === "string" && n.length < 20))],
        cameras: list(c.cameras).map((v) => Math.round(num(v, 0, 0, 600))),
        jobs: Math.round(num(c.jobs, 0)),
        spot: spot && [spot.x, spot.z, spot.heading].every((v) => typeof v === "number" && Number.isFinite(v)) ? { x: num(spot.x, 0, -2000), z: num(spot.z, 0, -2000), heading: num(spot.heading, 0, -7, 7) } : null,
      };
    }
  }
  base.cash = Math.floor(num(data.cash, base.cash));
  base.current = oneOf(data.current, BODIES.filter((b) => base.cars.includes(b.id)), base.current);
  const garage = isObj(data.garage) ? data.garage : {};
  const owned = isObj(data.owned) ? data.owned : {};
  for (const { id } of BODIES) {
    const own = isObj(owned[id]) ? (owned[id] as Loose) : {};
    for (const p of PARTS) base.owned[id][p.id] = Math.round(num(own[p.id], 0, 0, MAX_PART_LEVEL));
    const g = garage[id];
    if (!isObj(g)) continue;
    const d = base.garage[id];
    const parts = isObj(g.parts) ? g.parts : {};
    base.garage[id] = {
      body: id,
      spoiler: oneOf(g.spoiler, SPOILERS, d.spoiler),
      wheels: oneOf(g.wheels, WHEELS, d.wheels),
      finish: oneOf(g.finish, FINISHES, d.finish),
      stripe: oneOf(g.stripe, STRIPES, d.stripe),
      rimColor: hex(g.rimColor, d.rimColor),
      paint: hex(g.paint, d.paint),
      stripeColor: hex(g.stripeColor, d.stripeColor),
      underglow: GLOWS.includes(g.underglow as string) ? (g.underglow as string) : hex(g.underglow, "off"),
      tint: num(g.tint, d.tint, 0, 1),
      ...(g.six === true && id === "walrus" ? { six: true } : null),
      parts: Object.fromEntries(
        PARTS.map((p) => [p.id, Math.round(num(parts[p.id], 0, 0, base.owned[id][p.id]))]),
      ) as Record<PartId, number>,
    };
  }
  if (isObj(data.records)) {
    for (const k of Object.keys(base.records) as (keyof Records)[]) {
      base.records[k] = num(data.records[k], 0);
    }
  }
  return base;
}

const NEW_LOG: CityLog = { cards: [], sights: [], cameras: [], jobs: 0, spot: null };
export const cityLog = (save: Pick<SaveGame, "cities">, id: string): CityLog => save.cities[id] ?? NEW_LOG;

export const timesOn = (save: Pick<SaveGame, "times">, key: string): TrackTimes => save.times[key] ?? { lap: 0, race: 0 };

/** Buy a car with in-game cash. Null if it is owned, has to be won, or costs too much. */
export function buyCar(save: SaveGame, id: BodyId): SaveGame | null {
  const b = bodyInfo(id);
  if (save.cars.includes(id) || b.chapter > 0 || b.price > save.cash) return null;
  return { ...save, cash: save.cash - b.price, cars: [...save.cars, id], current: id };
}

/** Buy or fit a part level. Returns a new save, or null if it cannot be paid for. */
export function setPart(save: SaveGame, body: BodyId, part: PartId, level: number): SaveGame | null {
  const info = PARTS.find((p) => p.id === part);
  if (!info || level < 0 || level > MAX_PART_LEVEL) return null;
  const have = save.owned[body][part];
  const cost = partCost(save, body, part, level);
  if (cost > save.cash) return null;
  return {
    ...save,
    cash: save.cash - cost,
    owned: { ...save.owned, [body]: { ...save.owned[body], [part]: Math.max(have, level) } },
    garage: {
      ...save.garage,
      [body]: { ...save.garage[body], parts: { ...save.garage[body].parts, [part]: level } },
    },
  };
}

/** Price to reach a level, counting only levels not yet bought. */
export function partCost(save: SaveGame, body: BodyId, part: PartId, level: number) {
  const info = PARTS.find((p) => p.id === part)!;
  let cost = 0;
  for (let l = save.owned[body][part] + 1; l <= level; l++) cost += info.prices[l - 1];
  return cost;
}
