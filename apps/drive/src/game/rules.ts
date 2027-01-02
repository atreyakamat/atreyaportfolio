import { award, didWin } from "./career";
import { chapterOf, eventInfo } from "./content/career";
import { bodyInfo, type CarClass } from "./content/cars";
import type { World } from "./sim/world";
import { timesOn, type Records, type SaveGame, type TrackTimes } from "./state/save";
import type { Result } from "./state/store";
import { cash, clock, ordinal } from "../ui/format";

export const RACE_PURSE = [1600, 1000, 650, 350];
/** Faster classes race for more. */
export const CLASS_PAY: Record<CarClass, number> = { D: 0.9, C: 1, B: 1.2, A: 1.45, S: 1.8 };
const SCALE = { easy: 0.75, normal: 1, hard: 1.45 } as const;

export interface Outcome {
  result: Result;
  records: Partial<Records>;
  times: Record<string, TrackTimes>;
}

const lower = (a: number, b: number) => (b > 0 && (a === 0 || b < a) ? b : a);

/** Settle a career event: the usual results, with the career prize on top. */
export function settleCareer(w: World, save: SaveGame, id: string): Outcome & { save: SaveGame } {
  const out = settle(w, save);
  const e = eventInfo(id)!;
  const won = didWin(w, e);
  const first = won && !save.career.includes(id);
  const prize = won ? award(save, id) : { save, cash: 0, lines: [] };
  const { rival } = chapterOf(id);
  const r = out.result;
  // Losing in the career never costs money.
  r.cash = Math.max(0, r.cash) + prize.cash;
  r.good = won;
  r.title = won ? (e.kind === "duel" ? `You beat ${rival.name}` : e.kind === "race" && w.player!.place > 1 ? `Through in ${ordinal(w.player!.place)}` : e.kind === "trial" ? "Target beaten" : r.title) : e.kind === "trial" ? "Too slow this time" : r.title;
  r.lines = r.lines.filter((l) => l.label !== "Fine");
  if (prize.cash) r.lines.push({ label: "Career prize", value: cash(prize.cash) });
  r.career = { id, won, first, prizes: prize.lines, quote: e.kind === "duel" ? { who: rival.name, text: won ? rival.beaten : rival.won } : null };
  return { ...out, save: prize.save };
}

/** Work out the prize, the results table and any new records. */
export function settle(w: World, save: SaveGame): Outcome {
  const p = w.player;
  if (!p) throw new Error("No player to settle");
  const old = save.records;
  const key = w.track.key;
  const was = timesOn(save, key);
  const pay = CLASS_PAY[p.build ? bodyInfo(p.build.body).cls : "C"];
  const style = Math.min(600, Math.round(w.driftScore / 12) + w.nearMisses * 25);

  if (w.mode === "race") {
    const table = w.racers
      .slice()
      .sort((a, b) => a.place - b.place)
      .map((r) => ({
        place: r.place,
        name: r.name,
        car: r.build ? bodyInfo(r.build.body).name : "",
        time: r.finishTime ? clock(r.finishTime) : "Still racing",
        you: r === p,
      }));
    const purse = Math.round(RACE_PURSE[p.place - 1] * SCALE[w.difficulty] * pay * (0.55 + 0.225 * w.laps));
    const lap = lower(was.lap, p.bestLap);
    return {
      result: {
        mode: "race",
        title: p.place === 1 ? "You won" : `You came ${ordinal(p.place)}`,
        good: p.place === 1,
        lines: [
          { label: "Prize", value: cash(purse) },
          { label: "Style bonus", value: cash(style) },
          { label: "Best lap", value: clock(p.bestLap) },
          { label: "Top speed", value: `${Math.round(w.topSpeed * 3.6)} km/h` },
        ],
        table,
        cash: purse + style,
        newRecord: lap !== was.lap,
      },
      records: {
        races: old.races + 1,
        wins: old.wins + (p.place === 1 ? 1 : 0),
      },
      times: { [key]: { lap, race: w.laps === 3 ? lower(was.race, p.finishTime) : was.race } },
    };
  }

  if (w.pursuit) {
    const c = w.pursuit;
    const away = c.state === "escaped";
    const bounty = Math.round((c.time * 6 * c.heat + c.takedowns * 150 + (away ? 350 * c.heat : 0)) * SCALE[w.difficulty]);
    const fine = Math.min(old.races + old.escapes === 0 ? 0 : 400, Math.round(save.cash * 0.1));
    const net = away ? bounty + style : -fine;
    return {
      result: {
        mode: "pursuit",
        title: away ? "You got away" : "Busted",
        good: away,
        lines: [
          { label: "Heat reached", value: `${c.heat} of 5` },
          { label: "Chase time", value: clock(c.time, 1) },
          { label: "Police wrecked", value: String(c.takedowns) },
          away ? { label: "Bounty", value: cash(bounty + style) } : { label: "Fine", value: cash(fine) },
        ],
        table: [],
        cash: net,
        newRecord: away && bounty > old.bestPursuit,
      },
      records: {
        escapes: old.escapes + (away ? 1 : 0),
        topHeat: Math.max(old.topHeat, away ? c.heat : 0),
        bestPursuit: away ? Math.max(old.bestPursuit, bounty) : old.bestPursuit,
      },
      times: {},
    };
  }

  // Time trial.
  const lap = lower(was.lap, p.bestLap);
  const record = lap !== was.lap;
  const earned = 250 + (record ? 400 : 0) + style;
  return {
    result: {
      mode: "trial",
      title: record ? "New lap record" : "Time trial done",
      good: record,
      lines: [
        { label: "Best lap", value: clock(p.bestLap) },
        { label: "Record", value: clock(lap) },
        { label: "Total", value: clock(p.finishTime) },
        { label: "Earned", value: cash(earned) },
      ],
      table: [],
      cash: earned,
      newRecord: record,
    },
    records: {},
    times: { [key]: { ...was, lap } },
  };
}
