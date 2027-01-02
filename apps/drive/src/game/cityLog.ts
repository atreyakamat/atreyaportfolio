import { type CityDef, type CityId } from "./sim/city";
import { CAMERAS, CARDS, starsFor } from "./sim/roam";
import type { GameEvent } from "./sim/world";
import { cityLog, type CityLog, type SaveGame } from "./state/save";

export const PAY = { card: 150, allCards: 3000, sight: 300, star: 250 } as const;

/** Write down something that happened in the open city, and pay for it. Null if nothing changed. */
export function logEvent(save: SaveGame, city: CityId, e: GameEvent): { save: SaveGame; cash: number; note: string } | null {
  const log = cityLog(save, city);
  const done = (patch: Partial<CityLog>, cash: number, note: string) => ({
    save: { ...save, cash: Math.max(0, save.cash + cash), cities: { ...save.cities, [city]: { ...log, ...patch } } },
    cash,
    note,
  });
  switch (e.type) {
    case "card": {
      if (log.cards.includes(e.id)) return null;
      const cards = [...log.cards, e.id];
      return cards.length === CARDS ? done({ cards }, PAY.card + PAY.allCards, "All postcards found") : done({ cards }, PAY.card, `Postcard ${cards.length} of ${CARDS}`);
    }
    case "sight":
      return log.sights.includes(e.id) ? null : done({ sights: [...log.sights, e.id] }, PAY.sight, e.name);
    case "camera": {
      const was = log.cameras[e.id] ?? 0;
      if (e.speed <= was) return null;
      const cameras = Array.from({ length: CAMERAS }, (_, i) => (i === e.id ? e.speed : (log.cameras[i] ?? 0)));
      const stars = starsFor(e.speed);
      return done({ cameras }, (stars - starsFor(was)) * PAY.star, `Speed camera, ${stars} of 3 stars`);
    }
    case "job":
      return e.state === "done" ? done({ jobs: log.jobs + 1 }, e.cash, "Delivered") : null;
    case "bounty":
      return done({}, e.cash, "");
    case "fine":
      return done({}, -Math.min(e.cash, Math.round(save.cash * 0.1)), "");
    default:
      return null;
  }
}

/** Share of a city that has been found, 0 to 1. */
export function explored(save: Pick<SaveGame, "cities">, def: CityDef) {
  const log = cityLog(save, def.id);
  const stars = log.cameras.reduce((a, v) => a + starsFor(v), 0);
  return (log.cards.length + log.sights.length + stars) / (CARDS + def.landmarks.length + CAMERAS * 3);
}
