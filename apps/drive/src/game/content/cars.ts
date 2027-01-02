import { clamp } from "../sim/math";
import { BODIES, type BodyInfo } from "./bodies";

export { BODIES, type BodyInfo };

export type BodyId =
  | "wrasse"
  | "skua"
  | "thresher"
  | "needle"
  | "sailfin"
  | "gannet"
  | "fulmar"
  | "angler"
  | "lionfish"
  | "kittiwake"
  | "amberjack"
  | "tern"
  | "whimbrel"
  | "dunlin"
  | "grouper"
  | "wolffish"
  | "garfish"
  | "pike"
  | "sprat"
  | "puffin"
  | "turnstone"
  | "walrus"
  | "blenny"
  | "razorbill";
export type CarClass = "D" | "C" | "B" | "A" | "S";
export const CLASSES: CarClass[] = ["D", "C", "B", "A", "S"];
/** Which wheels are driven. */
export type Drive = "front" | "rear" | "all";
export const DRIVE_NAMES: Record<Drive, string> = { front: "Front drive", rear: "Rear drive", all: "All-wheel drive" };

export interface EngineSound {
  cylinders: number;
  /** 0 is silky, 1 is lumpy. */
  rough: number;
  pitch: number;
  /** Turbo whistle. */
  whistle?: number;
  /** Straight-cut gears or an electric motor. */
  whine?: number;
}
export type SpoilerId = "none" | "lip" | "deck" | "swan" | "twin";
export type WheelId = "five" | "mesh" | "dish" | "turbine" | "steel";
export type FinishId = "gloss" | "metallic" | "matte" | "pearl";
export type StripeId = "none" | "twin" | "offset" | "side" | "kerb";
export type PartId = "engine" | "gearbox" | "tyres" | "brakes" | "nitro";

/** Numbers the physics uses. Metres, seconds, radians. */
export interface VehicleSpec {
  topSpeed: number;
  accel: number;
  brake: number;
  /** Sideways acceleration available before the car runs wide. */
  grip: number;
  /** How quickly a slide straightens. Lower slides longer. */
  driftGrip: number;
  turnIn: number;
  /** Seconds of nitro in a full bottle. */
  nitroTime: number;
  nitroPower: number;
  mass: number;
  length: number;
  width: number;
  drive: Drive;
  /** Push the driven tyres can take before they spin, m/s². */
  traction: number;
  /** Share of the power that waits for the turbo, 0 to 1. */
  turbo: number;
  /** Seconds for the turbo to build. */
  lag: number;
  /** Extra push from an electric motor at low speed, m/s². */
  electric: number;
  /** Extra grip at speed: 0.1 adds 10% at 60 m/s. */
  aero: number;
  /** 1 ignores rough ground, 0 suffers from it fully. */
  surefoot: number;
}

/** Plain running gear for police and traffic. */
export const PLAIN = { drive: "rear", traction: 99, turbo: 0, lag: 0, electric: 0, aero: 0, surefoot: 0.6 } as const;

export interface CarBuild {
  body: BodyId;
  spoiler: SpoilerId;
  wheels: WheelId;
  rimColor: string;
  paint: string;
  finish: FinishId;
  stripe: StripeId;
  stripeColor: string;
  /** Hex colour, or "off". */
  underglow: string;
  tint: number;
  /** The Walrus can be ordered with a third axle. */
  six?: boolean;
  parts: Record<PartId, number>;
}

export const bodyInfo = (id: BodyId) => BODIES.find((b) => b.id === id) ?? BODIES[0];

export interface PartInfo {
  id: PartId;
  name: string;
  effect: string;
  levels: string[];
  /** Price of each level above stock. */
  prices: number[];
}

export const MAX_PART_LEVEL = 3;

export const PARTS: PartInfo[] = [
  {
    id: "engine",
    name: "Engine",
    effect: "Top speed and acceleration",
    levels: ["Stock", "Cold intake", "Single turbo", "Twin turbo"],
    prices: [900, 2200, 4800],
  },
  {
    id: "gearbox",
    name: "Gearbox",
    effect: "Acceleration",
    levels: ["Stock", "Short shift", "Close ratio", "Sequential"],
    prices: [700, 1700, 3600],
  },
  {
    id: "tyres",
    name: "Tyres",
    effect: "Grip",
    levels: ["Stock", "Street", "Semi slick", "Slick"],
    prices: [800, 1900, 4000],
  },
  {
    id: "brakes",
    name: "Brakes",
    effect: "Stopping and turn-in",
    levels: ["Stock", "Vented", "Drilled", "Carbon"],
    prices: [500, 1200, 2600],
  },
  {
    id: "nitro",
    name: "Nitro",
    effect: "Boost power and bottle size",
    levels: ["Stock", "Wet kit", "Direct port", "Twin bottle"],
    prices: [800, 2000, 4200],
  },
];

export const SPOILERS: { id: SpoilerId; name: string; grip: number; drag: number }[] = [
  { id: "none", name: "None", grip: 0, drag: 0 },
  { id: "lip", name: "Lip", grip: 0.01, drag: 0 },
  { id: "deck", name: "Deck wing", grip: 0.025, drag: 0.005 },
  { id: "swan", name: "Swan neck", grip: 0.05, drag: 0.015 },
  { id: "twin", name: "Twin plane", grip: 0.07, drag: 0.025 },
];

export const WHEELS: { id: WheelId; name: string }[] = [
  { id: "five", name: "Five spoke" },
  { id: "mesh", name: "Mesh" },
  { id: "dish", name: "Deep dish" },
  { id: "turbine", name: "Turbine" },
  { id: "steel", name: "Steelie" },
];

export const FINISHES: { id: FinishId; name: string }[] = [
  { id: "gloss", name: "Gloss" },
  { id: "metallic", name: "Metallic" },
  { id: "pearl", name: "Pearl" },
  { id: "matte", name: "Matte" },
];

export const STRIPES: { id: StripeId; name: string }[] = [
  { id: "none", name: "None" },
  { id: "twin", name: "Twin" },
  { id: "offset", name: "Offset" },
  { id: "side", name: "Side" },
  { id: "kerb", name: "Kerb" },
];

export const PAINTS = [
  "#c8241c",
  "#f2a900",
  "#e8e4da",
  "#15181c",
  "#1f5fbf",
  "#0f7d6b",
  "#7a8690",
  "#e4562a",
  "#5b2a86",
  "#a9c43a",
];

export const GLOWS = ["off", "#39b8ff", "#ff3b2f", "#ffc21a", "#38f0a0", "#c65bff"];

export const STOCK_BUILD: CarBuild = {
  body: "skua",
  spoiler: "lip",
  wheels: "five",
  rimColor: "#c9ced4",
  paint: "#c8241c",
  finish: "metallic",
  stripe: "none",
  stripeColor: "#f3f1ea",
  underglow: "off",
  tint: 0.6,
  parts: { engine: 0, gearbox: 0, tyres: 0, brakes: 0, nitro: 0 },
};

/** Turn a garage build into the numbers the physics runs on. */
export function specFor(build: CarBuild): VehicleSpec {
  const base = bodyInfo(build.body).base;
  const lvl = (id: PartId) => clamp(Math.round(build.parts[id] ?? 0), 0, MAX_PART_LEVEL);
  const wing = SPOILERS.find((s) => s.id === build.spoiler) ?? SPOILERS[0];
  // Turbo engines gain the most from engine parts.
  const engine = lvl("engine") * (1 + base.turbo * 0.45);
  const six = build.body === "walrus" && build.six;
  return {
    ...base,
    ...(six ? { mass: base.mass * 1.2, length: 5.5 } : null),
    topSpeed: base.topSpeed * (1 + 0.065 * engine) * (1 - wing.drag) * (six ? 0.985 : 1),
    accel: base.accel * (1 + 0.07 * engine + 0.06 * lvl("gearbox")),
    traction: base.traction * (six ? 1.2 : 1) * (1 + 0.075 * lvl("tyres")),
    brake: base.brake * (1 + 0.1 * lvl("brakes")),
    grip: base.grip * (1 + 0.075 * lvl("tyres")) * (1 + wing.grip),
    driftGrip: base.driftGrip * (1 + 0.04 * lvl("tyres")),
    turnIn: base.turnIn * (1 + 0.05 * lvl("brakes")),
    nitroTime: base.nitroTime * (1 + 0.28 * lvl("nitro")),
    nitroPower: base.nitroPower * (1 + 0.14 * lvl("nitro")),
  };
}

export interface StatBars {
  speed: number;
  accel: number;
  grip: number;
  brake: number;
  nitro: number;
}

/** 0 to 1 bars for the garage. */
export function statBars(spec: VehicleSpec): StatBars {
  // The curve lifts the low end, where every stock car sits, so differences are easier to see.
  const bar = (v: number, lo: number, hi: number) => clamp(Math.max(0, (v - lo) / (hi - lo)) ** 0.75, 0.04, 1);
  return {
    speed: bar(spec.topSpeed, 44, 102),
    accel: bar(spec.accel + spec.electric * 0.6, 9, 39),
    grip: bar(spec.grip * (1 + spec.aero * 0.6), 15, 35),
    brake: bar(spec.brake, 18, 50),
    nitro: bar(spec.nitroTime * spec.nitroPower, 18, 139),
  };
}
