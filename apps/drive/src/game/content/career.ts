import type { TrackId } from "../sim/track";
import { CARDS } from "./rivals";
import type { BodyId, CarClass, PartId } from "./cars";

export interface CareerEvent {
  id: string;
  name: string;
  kind: "race" | "trial" | "pursuit" | "duel";
  track: TrackId;
  reverse: boolean;
  laps: number;
  /** Race: finish here or better. */
  place?: number;
  /** Trial: best lap to beat on Normal, seconds. */
  target?: number;
  /** Chase: heat at the start, and seconds to stay free. */
  heat?: number;
  hold?: number;
  cash: number;
  /** Fitted for free to every car of the chapter's class. */
  part?: { id: PartId; level: number };
}

export interface Chapter {
  n: number;
  title: string;
  cls: CarClass;
  intro: string;
  /** Lent for free, so nobody has to save up to go on. */
  loan: BodyId;
  rival: (typeof CARDS)[number];
  /** Two home tracks and a trip or two to the open cities. Any three wins open the duel. */
  events: CareerEvent[];
}

const race = (id: string, name: string, track: TrackId, reverse: boolean, place: number, cash: number, part?: CareerEvent["part"]): CareerEvent => ({ id, name, kind: "race", track, reverse, laps: 2, place, cash, part });
const trial = (id: string, name: string, track: TrackId, reverse: boolean, target: number, cash: number, part?: CareerEvent["part"]): CareerEvent => ({ id, name, kind: "trial", track, reverse, laps: 2, target, cash, part });
const chase = (id: string, name: string, track: TrackId, reverse: boolean, heat: number, hold: number, cash: number, part?: CareerEvent["part"]): CareerEvent => ({ id, name, kind: "pursuit", track, reverse, laps: 1, heat, hold, cash, part });
const duel = (id: string, name: string, track: TrackId, reverse: boolean, cash: number): CareerEvent => ({ id, name, kind: "duel", track, reverse, laps: 2, cash });

/** Wins needed in a chapter before its rival will race you. */
export const WINS_FOR_DUEL = 3;

export const CHAPTERS: Chapter[] = [
  {
    n: 1, title: "Low tide", cls: "D", loan: "wrasse", rival: CARDS[0],
    intro: "Small cars, big mouths. Win three events and Pip will race you.",
    events: [
      race("low-race", "Quayside opener", "harbour", false, 3, 900, { id: "tyres", level: 1 }),
      trial("low-trial", "Beat the ferry", "harbour", true, 82.5, 800, { id: "engine", level: 1 }),
      chase("low-chase", "Unpaid parking", "harbour", false, 1, 40, 900),
      race("low-hill", "First climb", "lantern", false, 2, 1100, { id: "brakes", level: 1 }),
      race("low-away", "Bankside sprint", "london", false, 3, 1300),
      duel("low-duel", "Pip Marrable", "harbour", false, 2500),
    ],
  },
  {
    n: 2, title: "Night shift", cls: "C", loan: "skua", rival: CARDS[1],
    intro: "The taxi rank after midnight. Osk knows every bend and will sit on all of them.",
    events: [
      trial("night-trial", "Fare to the top", "lantern", false, 73.5, 1200, { id: "tyres", level: 1 }),
      race("night-race", "Rank outsiders", "harbour", true, 2, 1500, { id: "gearbox", level: 1 }),
      chase("night-chase", "No licence", "lantern", true, 2, 50, 1500),
      race("night-hill", "Last orders", "lantern", true, 2, 1600, { id: "engine", level: 1 }),
      race("night-away", "Beach road", "goa", false, 2, 2000),
      duel("night-duel", "Osk Halloran", "lantern", false, 4000),
    ],
  },
  {
    n: 3, title: "Breakers", cls: "B", loan: "needle", rival: CARDS[2],
    intro: "The scrapyard crowd. They do not mind bent metal, as long as it is yours.",
    events: [
      race("break-race", "Yard rules", "harbour", false, 2, 2000, { id: "brakes", level: 2 }),
      chase("break-chase", "Hot plates", "harbour", true, 2, 60, 2200),
      trial("break-trial", "Clean pair of heels", "harbour", false, 74, 1900, { id: "engine", level: 2 }),
      race("break-hill", "Rock and a hard place", "lantern", true, 2, 2200, { id: "tyres", level: 2 }),
      trial("break-away", "Seven hills", "lisbon", false, 61.5, 2600),
      duel("break-duel", "Sable Voss", "harbour", false, 6000),
    ],
  },
  {
    n: 4, title: "Above the fog", cls: "A", loan: "garfish", rival: CARDS[3],
    intro: "The villas on Lantern Hill. Quiet people with loud cars, timing each other to the hundredth.",
    events: [
      trial("fog-trial", "The villa record", "lantern", true, 63.5, 2600, { id: "gearbox", level: 2 }),
      race("fog-race", "Garden party", "lantern", false, 2, 2900, { id: "tyres", level: 2 }),
      chase("fog-chase", "Noise complaint", "lantern", false, 3, 60, 3000),
      race("fog-quay", "Down to the water", "harbour", false, 2, 3000, { id: "engine", level: 2 }),
      race("fog-away", "Marina lights", "singapore", false, 2, 3600),
      chase("fog-away-2", "Temple road", "bali", false, 3, 60, 3600),
      duel("fog-duel", "Juno Tarrant", "lantern", true, 9000),
    ],
  },
  {
    n: 5, title: "The Harbourmaster", cls: "S", loan: "fulmar", rival: CARDS[4],
    intro: "One name is painted on the start line. Everybody drives round it.",
    events: [
      race("master-race", "Invitation only", "harbour", true, 3, 3800, { id: "engine", level: 3 }),
      trial("master-trial", "Painted line", "harbour", false, 65.5, 3600, { id: "tyres", level: 3 }),
      chase("master-chase", "Every car in the city", "harbour", false, 4, 60, 4500, { id: "nitro", level: 3 }),
      race("master-hill", "Lights on the hill", "lantern", true, 2, 4000, { id: "brakes", level: 3 }),
      race("master-away", "Last train", "tokyo", false, 3, 5000),
      duel("master-duel", "Edda Lorne", "lantern", false, 20000),
    ],
  },
];

export const EVENTS = CHAPTERS.flatMap((c) => c.events);
export const chapterOf = (id: string) => CHAPTERS.find((c) => c.events.some((e) => e.id === id))!;
export const eventInfo = (id: string) => EVENTS.find((e) => e.id === id);
