import { create } from "zustand";
import type { BodyId, CarBuild, PartId } from "../content/cars";
import { careerWorld, eventOpen } from "../career";
import { eventInfo } from "../content/career";
import type { TrackId } from "../sim/track";
import type { CityId } from "../sim/city";
import type { GameEvent, Mode } from "../sim/world";
import { logEvent } from "../cityLog";
import { buyCar, cityLog, newSave, readSave, SAVE_KEY, setPart, type Records, type SaveGame, type TrackTimes } from "./save";
import { GHOST_KEY, ghostKey, keepGhost, packStore, readGhosts, type GhostStore } from "./ghosts";
import type { GhostLap } from "../sim/ghost";
import { DEFAULT_SETTINGS, readSettings, SETTINGS_KEY, type Settings } from "./settings";

export type Screen = "menu" | "career" | "cities" | "map" | "garage" | "settings" | "game" | "paused" | "results";
export type PlayMode = Exclude<Mode, "attract">;

export interface Result {
  mode: PlayMode;
  title: string;
  /** Did the player do well? Drives the tone of the results screen. */
  good: boolean;
  lines: { label: string; value: string }[];
  table: { place: number; name: string; car: string; time: string; you: boolean }[];
  cash: number;
  newRecord: boolean;
  /** Only for career events. */
  career?: { id: string; won: boolean; first: boolean; prizes: string[]; quote: { who: string; text: string } | null };
}

interface State {
  screen: Screen;
  /** Where Back leads from settings and the garage. */
  from: Screen;
  mode: PlayMode;
  /** Career event being played, or null in quick play. */
  event: string | null;
  /** Car picked for the career. */
  entry: BodyId | null;
  /** City to go back to after an event entered from the street. */
  town: CityId | null;
  /** Bumped to start a fresh world. */
  session: number;
  settings: Settings;
  save: SaveGame;
  ghosts: GhostStore;
  result: Result | null;
  /** Car on show in the garage that is not owned yet. */
  preview: BodyId | null;
  loaded: boolean;
  /** False if the browser refuses storage. */
  canSave: boolean;
  go: (screen: Screen) => void;
  back: () => void;
  /** Quick play. */
  play: (mode: PlayMode, town?: CityId | null) => void;
  /** Drive an open city. */
  roam: (city: CityId) => void;
  /** Something found or earned in the open city. Returns what to show. */
  log: (city: CityId, e: GameEvent) => { cash: number; note: string } | null;
  /** Remember where the car was left. */
  park: (city: CityId, spot: { x: number; z: number; heading: number }) => void;
  playEvent: (id: string, car: BodyId | null) => void;
  /** The same again, career or not. */
  replay: () => void;
  finish: (r: Result, records: Partial<Records>, times?: Record<string, TrackTimes>, save?: SaveGame) => void;
  set: (patch: Partial<Settings>) => void;
  /** Pick an owned car, or put another one on show. */
  selectCar: (id: BodyId) => void;
  buy: (id: BodyId) => boolean;
  style: (patch: Partial<CarBuild>) => void;
  fit: (part: PartId, level: number) => boolean;
  keepGhost: (trackKey: string, lap: GhostLap) => void;
  load: () => void;
  wipe: () => void;
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
function read(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export const useGame = create<State>()((setState, get) => {
  const keep = (save: SaveGame) => setState({ save, canSave: write(SAVE_KEY, save) });
  return {
    screen: "menu",
    from: "menu",
    mode: "race",
    event: null,
    entry: null,
    town: null,
    session: 0,
    settings: DEFAULT_SETTINGS,
    save: newSave(),
    ghosts: {},
    result: null,
    preview: null,
    loaded: false,
    canSave: true,
    go: (screen) => setState((s) => ({ screen, from: s.screen, preview: null, event: screen === "menu" || screen === "career" ? null : s.event, town: screen === "menu" || screen === "career" ? null : s.town })),
    back: () => setState((s) => ({ screen: s.from === "paused" || s.from === "results" || s.from === "career" || s.from === "cities" ? s.from : "menu", from: "menu" })),
    playEvent: (id, car) => {
      const e = eventInfo(id);
      if (!e || !eventOpen(get().save, e)) return;
      setState((s) => ({ event: id, entry: car, mode: careerWorld(e).mode as PlayMode, town: null, screen: "game", session: s.session + 1, result: null }));
    },
    replay: () => setState((s) => ({ screen: "game", session: s.session + 1, result: null })),
    roam: (city) => {
      get().set({ track: city });
      get().play("drive");
    },
    log: (city, e) => {
      const out = logEvent(get().save, city, e);
      if (out) keep(out.save);
      return out;
    },
    park: (city, spot) => {
      const { save } = get();
      keep({ ...save, cities: { ...save.cities, [city]: { ...cityLog(save, city), spot } } });
    },
    play: (mode, town = null) => setState((s) => ({ mode, town, event: null, screen: "game", session: s.session + 1, result: null })),
    finish: (result, records, times, base) => {
      const save = base ?? get().save;
      keep({ ...save, cash: Math.max(0, save.cash + result.cash), records: { ...save.records, ...records }, times: { ...save.times, ...times } });
      setState({ result, screen: "results" });
    },
    set: (patch) => {
      const settings = { ...get().settings, ...patch };
      write(SETTINGS_KEY, settings);
      setState({ settings });
    },
    selectCar: (id) => {
      const { save } = get();
      if (!save.cars.includes(id)) return setState({ preview: id });
      setState({ preview: null });
      keep({ ...save, current: id });
    },
    buy: (id) => {
      const next = buyCar(get().save, id);
      if (!next) return false;
      setState({ preview: null });
      keep(next);
      return true;
    },
    style: (patch) => {
      const { save } = get();
      const id = save.current;
      keep({ ...save, garage: { ...save.garage, [id]: { ...save.garage[id], ...patch, body: id } } });
    },
    fit: (part, level) => {
      const { save } = get();
      const next = setPart(save, save.current, part, level);
      if (!next) return false;
      keep(next);
      return true;
    },
    keepGhost: (trackKey, lap) => {
      const ghosts = keepGhost(get().ghosts, ghostKey(trackKey, lap.body), lap);
      if (!ghosts) return;
      write(GHOST_KEY, packStore(ghosts));
      setState({ ghosts });
    },
    load: () =>
      setState({ save: readSave(read(SAVE_KEY)), ghosts: readGhosts(read(GHOST_KEY)), settings: readSettings(read(SETTINGS_KEY)), loaded: true }),
    wipe: () => {
      keep(newSave());
      write(GHOST_KEY, packStore({}));
      setState({ ghosts: {} });
    },
  };
});

/** The road on screen now. */
export const activeTrack = (s: Pick<State, "settings" | "event">): { track: TrackId; reverse: boolean } => (s.event && eventInfo(s.event)) || s.settings;
/** What the garage shows: a car on offer, or the player's own. */
export const shownBuild = (s: Pick<State, "save" | "preview">) => s.save.garage[s.preview ?? s.save.current];
export const currentBuild = (s: Pick<State, "save">) => s.save.garage[s.save.current];
