import { bodyInfo, BODIES, type BodyId, type CarBuild, type CarClass } from "./content/cars";
import { CHAPTERS, chapterOf, eventInfo, WINS_FOR_DUEL, type CareerEvent } from "./content/career";
import type { Difficulty, World, WorldOptions } from "./sim/world";
import type { SaveGame } from "./state/save";

const has = (save: Pick<SaveGame, "career">, id: string) => save.career.includes(id);
const duelOf = (n: number) => CHAPTERS[n - 1].events.find((e) => e.kind === "duel")!;

/** Beating a rival opens the next chapter. */
export const chapterOpen = (save: Pick<SaveGame, "career">, n: number) => n === 1 || has(save, duelOf(n - 1).id);
export const winsIn = (save: Pick<SaveGame, "career">, n: number) => CHAPTERS[n - 1].events.filter((e) => e.kind !== "duel" && has(save, e.id)).length;
export function eventOpen(save: Pick<SaveGame, "career">, e: CareerEvent) {
  const { n } = chapterOf(e.id);
  return chapterOpen(save, n) && (e.kind !== "duel" || has(save, e.id) || winsIn(save, n) >= WINS_FOR_DUEL);
}
/** The chapter to show first: the newest one that is open. */
export const currentChapter = (save: Pick<SaveGame, "career">) => CHAPTERS.filter((c) => chapterOpen(save, c.n)).at(-1)!.n;

const STRICT: Record<Difficulty, number> = { easy: 1.06, normal: 1, hard: 0.965 };
export const targetFor = (e: CareerEvent, d: Difficulty) => (e.target ?? 0) * STRICT[d];

/** Cars that may enter: owned ones of the class, plus the loan car. */
export function carsFor(save: SaveGame, cls: CarClass, loan: BodyId): { id: BodyId; loan: boolean }[] {
  const own = BODIES.filter((b) => b.cls === cls && save.cars.includes(b.id)).map((b) => ({ id: b.id, loan: false }));
  return own.some((c) => c.id === loan) ? own : [...own, { id: loan, loan: true }];
}

/** The car as it will race. A loan car comes with a first set of parts. */
export function careerBuild(save: SaveGame, eventId: string, pick: BodyId | null): CarBuild {
  const c = chapterOf(eventId);
  const list = carsFor(save, c.cls, c.loan);
  const car = list.find((x) => x.id === pick) ?? list.find((x) => x.id === save.current) ?? list[0];
  const build = save.garage[car.id];
  if (!car.loan) return build;
  const lvl = (have: number) => Math.max(1, have);
  const p = build.parts;
  return { ...build, parts: { engine: lvl(p.engine), gearbox: lvl(p.gearbox), tyres: lvl(p.tyres), brakes: lvl(p.brakes), nitro: lvl(p.nitro) } };
}

export function careerWorld(e: CareerEvent): Pick<WorldOptions, "mode" | "track" | "reverse" | "laps" | "rival" | "heat" | "hold"> {
  const rival = e.kind === "duel" ? chapterOf(e.id).rival : undefined;
  return { mode: e.kind === "duel" ? "race" : e.kind, track: e.track, reverse: e.reverse, laps: e.laps, rival, heat: e.heat, hold: e.hold };
}

export function goalText(e: CareerEvent, d: Difficulty, clock: (t: number) => string) {
  if (e.kind === "duel") return `Finish ahead of ${chapterOf(e.id).rival.name}`;
  if (e.kind === "trial") return `Lap in ${clock(targetFor(e, d))} or less`;
  if (e.kind === "pursuit") return `Stay free for ${e.hold} seconds, starting at heat ${e.heat}`;
  return e.place === 1 ? "Win" : `Finish in the top ${e.place}`;
}

export function didWin(w: World, e: CareerEvent) {
  const p = w.player!;
  if (e.kind === "pursuit") return w.pursuit?.state === "escaped";
  if (e.kind === "trial") return p.bestLap > 0 && p.bestLap <= targetFor(e, w.difficulty);
  if (!p.finishTime) return false;
  if (e.kind === "race") return p.place <= (e.place ?? 1);
  const rival = w.racers.find((r) => r.name === chapterOf(e.id).rival.name);
  return !!rival && p.place < rival.place;
}

export interface Reward {
  save: SaveGame;
  cash: number;
  /** What was won, in words. */
  lines: string[];
}

/** Pay out a win. A second win of the same event pays 40% and no prizes. */
export function award(save: SaveGame, id: string): Reward {
  const e = eventInfo(id);
  if (!e) return { save, cash: 0, lines: [] };
  if (has(save, id)) return { save, cash: Math.round(e.cash * 0.4), lines: [] };
  const chapter = chapterOf(id);
  const lines: string[] = [];
  let next: SaveGame = { ...save, career: [...save.career, id] };
  if (e.part) {
    const { id: part, level } = e.part;
    const owned = { ...next.owned };
    const garage = { ...next.garage };
    for (const b of BODIES) {
      if (b.cls !== chapter.cls || owned[b.id][part] >= level) continue;
      owned[b.id] = { ...owned[b.id], [part]: level };
      garage[b.id] = { ...garage[b.id], parts: { ...garage[b.id].parts, [part]: level } };
    }
    next = { ...next, owned, garage };
    const name = { engine: "Engine", gearbox: "Gearbox", tyres: "Tyres", brakes: "Brakes", nitro: "Nitro" }[part];
    lines.push(`${name} level ${level} on every class ${chapter.cls} car`);
  }
  if (e.kind === "duel") {
    const car = chapter.rival.car;
    if (!next.cars.includes(car)) next = { ...next, cars: [...next.cars, car] };
    lines.push(`${chapter.rival.name}'s ${bodyInfo(car).name}`);
    lines.push(chapter.n < CHAPTERS.length ? `Chapter ${chapter.n + 1}: ${CHAPTERS[chapter.n].title}` : "Your name on the start line");
  } else if (winsIn(next, chapter.n) === WINS_FOR_DUEL) lines.push(`${chapter.rival.name} will race you now`);
  return { save: next, cash: e.cash, lines };
}
