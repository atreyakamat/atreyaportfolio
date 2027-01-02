import type { BodyId, CarBuild, CarClass, Drive, EngineSound, VehicleSpec } from "./cars";
import { TUNE } from "./tune";

/**
 * All 24 cars. Every name, shape and number is made up. `TUNE` scales each car
 * so that cars of one class lap within a few percent of each other; it is
 * written by scripts/balance.mts, so change the character here and run that.
 */
interface Raw {
  id: BodyId;
  name: string;
  kind: string;
  blurb: string;
  cls: CarClass;
  drive: Drive;
  /** Cash price. 0 is free from the start. */
  price: number;
  /** Won by beating this career chapter instead of bought. */
  chapter?: number;
  /** How it looks before the player changes anything. */
  look: Partial<CarBuild>;
  sound: EngineSound;
  /** topSpeed, accel, brake, grip, driftGrip, turnIn */
  drives: [number, number, number, number, number, number];
  nitro: [number, number];
  mass: number;
  size: [number, number];
  traction: number;
  /** Share of the power that comes from the turbo, and seconds to spool. */
  turbo?: [number, number];
  electric?: number;
  aero?: number;
  surefoot?: number;
}

const RAW: Raw[] = [
  // --- D ---
  {
    id: "wrasse", name: "Wrasse", kind: "Hot hatch", cls: "D", drive: "front", price: 0,
    blurb: "Light and quick to turn. Runs out of breath on the causeway.",
    look: { paint: "#f2a900", wheels: "mesh", spoiler: "lip" },
    sound: { cylinders: 4, rough: 0.2, pitch: 1.12 },
    drives: [57, 15.5, 27, 22, 2.1, 7.5], nitro: [3.2, 11], mass: 1080, size: [3.95, 1.8], traction: 13.5,
  },
  {
    id: "puffin", name: "Puffin", kind: "Rally hatch", cls: "D", drive: "all", price: 4500, chapter: 1,
    blurb: "A box on springs. Turns the moment you think about it.",
    look: { paint: "#e8e4da", wheels: "steel", rimColor: "#f3f1ea", spoiler: "none", stripe: "side", stripeColor: "#e4562a" },
    sound: { cylinders: 4, rough: 0.42, pitch: 1.02, whistle: 0.5 },
    drives: [54, 15.4, 26, 21.5, 2.2, 9], nitro: [3, 11.5], mass: 1060, size: [3.75, 1.76], traction: 17, turbo: [0.25, 0.5], surefoot: 0.8,
  },
  {
    id: "blenny", name: "Blenny", kind: "Retro-future coupe", cls: "D", drive: "rear", price: 5200,
    blurb: "Looks like tomorrow did sixty years ago. The doors open upward.",
    look: { paint: "#0f7d6b", finish: "pearl", wheels: "dish", rimColor: "#e8e4da", spoiler: "none", tint: 0.3 },
    sound: { cylinders: 6, rough: 0.12, pitch: 0.92 },
    drives: [57, 14, 25, 20.5, 1.8, 6.4], nitro: [3.8, 11], mass: 1180, size: [4.35, 1.82], traction: 14,
  },
  {
    id: "walrus", name: "Walrus", kind: "Off-roader", cls: "D", drive: "all", price: 6500,
    blurb: "Slow, tall and nearly unstoppable. Comes with four wheels or six.",
    look: { paint: "#7a8690", finish: "matte", wheels: "steel", rimColor: "#1b1d20", spoiler: "none" },
    sound: { cylinders: 8, rough: 0.5, pitch: 0.6 },
    drives: [53, 15, 23, 20, 2.6, 5], nitro: [4, 12], mass: 2650, size: [4.7, 2.02], traction: 21, surefoot: 1,
  },
  // --- C ---
  {
    id: "skua", name: "Skua", kind: "Coupe", cls: "C", drive: "rear", price: 0,
    blurb: "Balanced. Slides when you ask and stops when you ask.",
    look: { paint: "#c8241c", wheels: "five", spoiler: "lip" },
    sound: { cylinders: 6, rough: 0.26, pitch: 1 },
    drives: [60, 15, 26, 20.5, 1.75, 6.6], nitro: [3.4, 12], mass: 1320, size: [4.4, 1.86], traction: 14.5,
  },
  {
    id: "thresher", name: "Thresher", kind: "Muscle", cls: "C", drive: "rear", price: 0,
    blurb: "Heavy hitter. Shoves traffic aside, hates tight corners.",
    look: { paint: "#15181c", wheels: "dish", spoiler: "none", stripe: "twin", stripeColor: "#e4562a" },
    sound: { cylinders: 8, rough: 0.75, pitch: 0.74 },
    drives: [62, 16.2, 23, 18.6, 1.5, 5.6], nitro: [3.4, 13.5], mass: 1680, size: [4.75, 1.95], traction: 13.5,
  },
  {
    id: "tern", name: "Tern", kind: "Lightweight tuner", cls: "C", drive: "rear", price: 8000,
    blurb: "Revs forever, weighs nothing. The easiest car to hold sideways.",
    look: { paint: "#a9c43a", wheels: "dish", rimColor: "#f3f1ea", spoiler: "none" },
    sound: { cylinders: 4, rough: 0.1, pitch: 1.42 },
    drives: [58, 14.6, 26.5, 20.6, 1.3, 7.8], nitro: [3, 11.5], mass: 910, size: [3.95, 1.74], traction: 13,
  },
  {
    id: "dunlin", name: "Dunlin", kind: "Rally saloon", cls: "C", drive: "all", price: 10500, chapter: 2,
    blurb: "Wide arches, short wheelbase. Rough ground does not upset it.",
    look: { paint: "#1f5fbf", finish: "gloss", wheels: "mesh", rimColor: "#f3f1ea", spoiler: "none", stripe: "kerb" },
    sound: { cylinders: 4, rough: 0.62, pitch: 0.95, whistle: 0.7 },
    drives: [58, 16, 26, 20.8, 2.2, 7.4], nitro: [3, 12], mass: 1260, size: [4.25, 1.88], traction: 18.5, turbo: [0.3, 0.6], surefoot: 1,
  },
  {
    id: "razorbill", name: "Razorbill", kind: "Touring saloon", cls: "C", drive: "front", price: 9500,
    blurb: "A family car that went racing. Whining gears, superb brakes.",
    look: { paint: "#e4562a", finish: "gloss", wheels: "five", rimColor: "#1b1d20", spoiler: "none", stripe: "offset", stripeColor: "#15181c" },
    sound: { cylinders: 4, rough: 0.3, pitch: 1.22, whine: 1 },
    drives: [60, 15, 33, 21, 2.3, 6.9], nitro: [3, 11.5], mass: 1190, size: [4.6, 1.92], traction: 14.2, aero: 0.05,
  },
  // --- B ---
  {
    id: "needle", name: "Needle", kind: "Wedge", cls: "B", drive: "rear", price: 0,
    blurb: "Low and fast. High top speed, small bottle.",
    look: { paint: "#e8e4da", wheels: "turbine", spoiler: "none", finish: "gloss" },
    sound: { cylinders: 5, rough: 0.4, pitch: 1.2 },
    drives: [65, 15.6, 28, 21, 1.9, 6.8], nitro: [2.7, 12], mass: 1240, size: [4.45, 1.96], traction: 16,
  },
  {
    id: "kittiwake", name: "Kittiwake", kind: "All-wheel-drive coupe", cls: "B", drive: "all", price: 15000,
    blurb: "Best launch on the grid. Runs wide if you push the front too hard.",
    look: { paint: "#7a8690", wheels: "five", rimColor: "#1b1d20", spoiler: "none" },
    sound: { cylinders: 6, rough: 0.18, pitch: 0.96, whistle: 0.6 },
    drives: [62, 18, 27, 21.4, 2.3, 5.9], nitro: [3.2, 12.5], mass: 1490, size: [4.5, 1.9], traction: 26, turbo: [0.1, 0.3], surefoot: 0.5,
  },
  {
    id: "whimbrel", name: "Whimbrel", kind: "Mid-engine sports", cls: "B", drive: "rear", price: 16500,
    blurb: "Engine in the middle, weight in the middle. Goes exactly where you point it.",
    look: { paint: "#f2a900", finish: "gloss", wheels: "five", spoiler: "none" },
    sound: { cylinders: 6, rough: 0.08, pitch: 1.22 },
    drives: [61.5, 15.8, 28.5, 22.6, 2, 9], nitro: [3, 12], mass: 1120, size: [4.1, 1.84], traction: 17,
  },
  {
    id: "grouper", name: "Grouper", kind: "Big-block fastback", cls: "B", drive: "rear", price: 14000,
    blurb: "More engine than tyre. Expect smoke in the first three gears.",
    look: { paint: "#5b2a86", wheels: "dish", spoiler: "none", stripe: "twin", stripeColor: "#f3f1ea" },
    sound: { cylinders: 8, rough: 0.95, pitch: 0.66 },
    drives: [66, 20.5, 24.5, 19.4, 1.5, 5.8], nitro: [3.2, 14], mass: 1720, size: [4.85, 1.98], traction: 12.6,
  },
  {
    id: "wolffish", name: "Wolffish", kind: "Heavy coupe", cls: "B", drive: "rear", price: 17000, chapter: 3,
    blurb: "Five metres of bad manners. Traffic and police bounce off it.",
    look: { paint: "#15181c", finish: "matte", wheels: "steel", rimColor: "#c9ced4", spoiler: "none", stripe: "side", stripeColor: "#c8241c" },
    sound: { cylinders: 8, rough: 0.6, pitch: 0.58 },
    drives: [65, 17.2, 25, 19.8, 1.7, 5.2], nitro: [3.8, 14], mass: 2350, size: [5.3, 2.02], traction: 15.5,
  },
  // --- A ---
  {
    id: "amberjack", name: "Amberjack", kind: "Turbo grand tourer", cls: "A", drive: "rear", price: 25000,
    blurb: "Built for big turbos. Engine parts give it more than any other car.",
    look: { paint: "#e4562a", finish: "pearl", wheels: "five", spoiler: "none" },
    sound: { cylinders: 6, rough: 0.22, pitch: 0.86, whistle: 1 },
    drives: [69, 18.4, 27.5, 21.8, 1.75, 6], nitro: [3.6, 14], mass: 1620, size: [4.85, 1.94], traction: 16.5, turbo: [0.4, 0.9],
  },
  {
    id: "angler", name: "Angler", kind: "Wedge exotic", cls: "A", drive: "rear", price: 29000, chapter: 4,
    blurb: "Loud, wide and all edges. One lamp rises from the nose after dark.",
    look: { paint: "#a9c43a", finish: "gloss", wheels: "dish", rimColor: "#c79a3a", spoiler: "none" },
    sound: { cylinders: 12, rough: 0.3, pitch: 1.05 },
    drives: [70, 19.5, 28, 21.6, 1.8, 6.4], nitro: [3, 14], mass: 1480, size: [4.4, 2.08], traction: 18,
  },
  {
    id: "garfish", name: "Garfish", kind: "Mid-engine V8", cls: "A", drive: "rear", price: 27000,
    blurb: "A modern V8 behind the seats. Revs high and holds on hard.",
    look: { paint: "#c8241c", finish: "metallic", wheels: "turbine", rimColor: "#1b1d20", spoiler: "none" },
    sound: { cylinders: 8, rough: 0.1, pitch: 1.24 },
    drives: [66.5, 18.2, 29, 23.6, 2, 7.2], nitro: [3, 13], mass: 1460, size: [4.6, 1.98], traction: 19, aero: 0.05,
  },
  {
    id: "sprat", name: "Sprat", kind: "Open roadster", cls: "A", drive: "rear", price: 23000,
    blurb: "No roof, no doors, no mercy. Twitchy, and far too fast for its size.",
    look: { paint: "#1f5fbf", finish: "gloss", wheels: "mesh", spoiler: "none", stripe: "offset", stripeColor: "#ffc21a" },
    sound: { cylinders: 4, rough: 0.5, pitch: 1.36 },
    drives: [63, 21.5, 29, 23.4, 1.5, 10.5], nitro: [2.4, 14], mass: 640, size: [3.45, 1.7], traction: 16,
  },
  {
    id: "turnstone", name: "Turnstone", kind: "Winged rally car", cls: "A", drive: "all", price: 26000,
    blurb: "Short, winged and angry. Nothing, nothing, then all of it at once.",
    look: { paint: "#e8e4da", finish: "gloss", wheels: "mesh", rimColor: "#c79a3a", spoiler: "none", stripe: "kerb" },
    sound: { cylinders: 5, rough: 0.55, pitch: 1.08, whistle: 1 },
    drives: [62, 22.5, 28.5, 23, 2, 9.4], nitro: [2.8, 14], mass: 1020, size: [3.85, 1.94], traction: 23, turbo: [0.5, 0.95], surefoot: 0.9,
  },
  // --- S ---
  {
    id: "sailfin", name: "Sailfin", kind: "Hybrid hypercar", cls: "S", drive: "all", price: 42000,
    blurb: "Electric punch off every corner. The rear wing stands up when you brake.",
    look: { paint: "#39b8ff", finish: "pearl", wheels: "turbine", rimColor: "#1b1d20", spoiler: "none" },
    sound: { cylinders: 8, rough: 0.12, pitch: 1.12, whine: 0.8 },
    drives: [73, 18.5, 31, 24, 2.1, 7.2], nitro: [3, 14], mass: 1540, size: [4.65, 2.04], traction: 27, electric: 9, aero: 0.1,
  },
  {
    id: "gannet", name: "Gannet", kind: "Top-speed hunter", cls: "S", drive: "rear", price: 45000,
    blurb: "A long tail for long straights. Nervous when the road gets slow.",
    look: { paint: "#e8e4da", finish: "metallic", wheels: "dish", spoiler: "none", stripe: "side", stripeColor: "#1f5fbf" },
    sound: { cylinders: 12, rough: 0.14, pitch: 1.18, whistle: 0.6 },
    drives: [82, 21, 29, 21.6, 1.6, 6], nitro: [2.8, 15], mass: 1420, size: [5.05, 2.02], traction: 18, aero: 0.2, turbo: [0.25, 0.6],
  },
  {
    id: "fulmar", name: "Fulmar", kind: "Rear-engine track coupe", cls: "S", drive: "rear", price: 40000,
    blurb: "All its weight over the back wheels. Brakes later than anything here.",
    look: { paint: "#f2a900", finish: "gloss", wheels: "five", rimColor: "#15181c", spoiler: "none" },
    sound: { cylinders: 6, rough: 0.34, pitch: 1.34 },
    drives: [70, 19.6, 38, 26.5, 2, 7.6], nitro: [2.6, 13], mass: 1290, size: [4.35, 1.96], traction: 24, aero: 0.12,
  },
  {
    id: "lionfish", name: "Lionfish", kind: "Raw turbo classic", cls: "S", drive: "rear", price: 38000, chapter: 5,
    blurb: "Waits, breathes in, then tries to throw you off the road.",
    look: { paint: "#c8241c", finish: "gloss", wheels: "dish", rimColor: "#c79a3a", spoiler: "none" },
    sound: { cylinders: 8, rough: 0.45, pitch: 0.98, whistle: 1.4 },
    drives: [76, 25, 28.5, 23.6, 1.6, 6.8], nitro: [2.8, 15], mass: 1150, size: [4.3, 2.0], traction: 18.5, turbo: [0.55, 1.3],
  },
  {
    id: "pike", name: "Pike", kind: "Long-nose track car", cls: "S", drive: "rear", price: 44000,
    blurb: "Half of it is bonnet, the rest is wing. Brutal, loud and glued down.",
    look: { paint: "#0f7d6b", finish: "metallic", wheels: "mesh", rimColor: "#15181c", spoiler: "none", stripe: "offset", stripeColor: "#ffc21a" },
    sound: { cylinders: 10, rough: 0.7, pitch: 0.8 },
    drives: [70, 22, 32, 24.4, 1.8, 6.4], nitro: [3, 14], mass: 1380, size: [4.75, 2.02], traction: 21, aero: 0.24,
  },
];

export interface BodyInfo {
  id: BodyId;
  name: string;
  kind: string;
  blurb: string;
  cls: CarClass;
  price: number;
  chapter: number;
  look: Partial<CarBuild>;
  sound: EngineSound;
  base: VehicleSpec;
}

export const BODIES: BodyInfo[] = RAW.map((r) => {
  const k = TUNE[r.id] ?? 1;
  const [topSpeed, accel, brake, grip, driftGrip, turnIn] = r.drives;
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    blurb: r.blurb,
    cls: r.cls,
    price: r.price,
    chapter: r.chapter ?? 0,
    look: r.look,
    sound: r.sound,
    base: {
      topSpeed: topSpeed * (1 + (k - 1) * 0.6),
      accel: accel * k,
      brake,
      grip: grip * k,
      driftGrip,
      turnIn,
      nitroTime: r.nitro[0],
      nitroPower: r.nitro[1],
      mass: r.mass,
      length: r.size[0],
      width: r.size[1],
      drive: r.drive,
      traction: r.traction * k,
      turbo: r.turbo?.[0] ?? 0,
      lag: r.turbo?.[1] ?? 0,
      electric: r.electric ?? 0,
      aero: r.aero ?? 0,
      surefoot: r.surefoot ?? 0.25,
    },
  };
});
