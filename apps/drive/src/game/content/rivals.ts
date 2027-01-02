import type { Temper } from "../sim/ai";
import type { BodyId } from "./cars";

export interface RivalCard {
  id: string;
  name: string;
  car: BodyId;
  /** Shown on the career screen. */
  about: string;
  /** Said before the race, after you win, and after you lose. */
  before: string;
  beaten: string;
  won: string;
  /** Added to the pace of an ordinary rival. */
  pace: number;
  temper: Temper;
}

/** The five people to beat. All invented. */
export const CARDS: RivalCard[] = [
  {
    id: "pip", name: "Pip Marrable", car: "puffin", pace: 0.03,
    about: "Delivers parcels by day. Never lifts, never looks, uses all the nitro before the first bend.",
    before: "Brakes? Mine are practically brand new. Never touch them.",
    beaten: "Ha! Brilliant. Take the Puffin, she likes you better anyway.",
    won: "Did you see the bit where I nearly died? Again!",
    temper: { swing: 1.7, nitroAt: 0.2, block: 0, ram: 0 },
  },
  {
    id: "osk", name: "Osk Halloran", car: "dunlin", pace: 0.05,
    about: "Thirty years a taxi driver. Polite, patient, and always exactly where you wanted to be.",
    before: "After you. No, no, I insist. Well, if you're not going to...",
    beaten: "Fair and square. Mind the Dunlin's clutch, and mind the kerb by the bakery.",
    won: "You'll find the inside line is taken, friend. It's usually me.",
    temper: { swing: 0.3, nitroAt: 0.6, block: 0.85, ram: 0 },
  },
  {
    id: "sable", name: "Sable Voss", car: "wolffish", pace: 0.03,
    about: "Runs the breaker's yard. Wins half the races and sells the parts from the other half.",
    before: "I've already got a shelf cleared for your doors.",
    beaten: "Huh. You bent my car and I still lost. Keep it. I'll want it back in pieces.",
    won: "Leave the wreck there. My truck's on its way.",
    temper: { swing: 0.5, nitroAt: 0.5, block: 0.3, ram: 0.5 },
  },
  {
    id: "juno", name: "Juno Tarrant", car: "angler", pace: 0.07,
    about: "Builds watches. Drives the same perfect lap every time and is bored by everyone else's.",
    before: "I have the finish down to a tenth. You are not in it.",
    beaten: "An error of one position. I shall have to start again from nothing. Thank you.",
    won: "As calculated.",
    temper: { swing: 0, nitroAt: 0.75, block: 0.15, ram: 0 },
  },
  {
    id: "edda", name: "Edda Lorne", car: "lionfish", pace: 0.1,
    about: "The Harbourmaster. Hasn't lost since the flyover was built. Does a little of everything the others do, only better.",
    before: "They repaint that line every spring. I always tell them to leave my name.",
    beaten: "Well. There it goes. Bring a brush in the morning, and spell yours clearly.",
    won: "Good. You made me look in the mirror. Nobody has for years.",
    temper: { swing: 0.15, nitroAt: 0.4, block: 0.6, ram: 0.35 },
  },
];
