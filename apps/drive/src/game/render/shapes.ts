import type { BodyId } from "../content/cars";
import type { V2 } from "./geo";

export type ShapeId = BodyId | "walrus6" | "saloon" | "van";

export type HeadStyle = "round" | "slit" | "block" | "wedge" | "quad" | "bar" | "blade" | "monocle" | "pods" | "tusk" | "split" | "none";
export type TailStyle = "bar" | "round" | "block" | "stack" | "ring" | "wide" | "fins" | "dots" | "chevron";
export type WingStyle = "tall" | "duck" | "active" | "end" | "hoop" | "spines";

/** Side-view keys run nose (+z) to tail (-z); z is metres from the middle. */
export interface Shape {
  L: number;
  W: number;
  wheelR: number;
  tyreW: number;
  front: number;
  rear: number;
  /** Extra axle behind the rear one. */
  axle3?: number;
  sill: number;
  /** Lifts the whole body off its wheels. */
  ride?: number;
  /** Bonnet, beltline and boot height along z. */
  deck: V2[];
  /** Plan-view half width along z. */
  plan: V2[];
  flare: number;
  /** Bolt-on wheel arches, metres they stand out. */
  arches?: number;
  /** Windscreen base, roof front, roof rear, rear glass base. */
  cabin: [number, number, number, number];
  roof: number;
  roofDrop: number;
  cabinW: number;
  roofW: number;
  /** No roof: a windscreen, seats and roll hoops. */
  open?: boolean;
  /** Saloons have a second door each side. */
  fourDoor?: boolean;
  /** Doors that swing up in the garage. */
  doors?: boolean;
  lights: HeadStyle;
  /** Lamps that rise from the nose when lit. */
  popup?: "pair" | "single";
  tails: TailStyle;
  grille: "mouth" | "slot" | "box" | "twin" | "none";
  exhaust: number[] | "side" | "centre" | "high";
  louvres?: "glass" | "deck" | "bonnet";
  scoop?: "bonnet" | "roof" | "shaker" | "snorkel";
  /** Vents: small bonnet slots. */
  vents?: "nostril" | "slash";
  /** Side air intakes ahead of the rear wheels. */
  intakes?: boolean;
  wing?: WingStyle;
  /** The garage spoiler sits at roof height. */
  hatch?: boolean;
  roofLamps?: number;
  noseLamps?: number;
  /** Extra length of the front splitter. */
  splitter?: number;
  canards?: boolean;
  /** Covers over the rear wheels. */
  spats?: boolean;
  /** Spine along the roof and tail. */
  fin?: number;
  /** Bars from roof to tail with air under them. */
  buttress?: boolean;
  bullbar?: boolean;
  rack?: boolean;
  spare?: boolean;
  /** Open load bed behind the cabin. */
  bed?: [number, number];
}

const BASE = { flare: 0.05, roofDrop: 0.04, grille: "mouth", exhaust: [0.6] } satisfies Partial<Shape>;

const walrus: Shape = {
  ...BASE, L: 4.7, W: 0.93, wheelR: 0.45, tyreW: 0.3, front: 1.45, rear: -1.35, sill: 0.26, ride: 0.26,
  deck: [[-2.35, 1.12], [-2.2, 1.14], [0.7, 1.12], [1.0, 1.1], [2.05, 1.02], [2.35, 0.9]],
  plan: [[-2.35, 0.86], [-2.1, 0.92], [1.6, 0.92], [2.15, 0.84], [2.35, 0.72]],
  flare: 0.01, arches: 0.11, cabin: [0.98, 0.62, -2.08, -2.26], roof: 1.74, roofDrop: 0.02, cabinW: 0.86, roofW: 0.74, fourDoor: true,
  lights: "tusk", tails: "stack", grille: "box", exhaust: "high", scoop: "snorkel", roofLamps: 5, bullbar: true, rack: true, spare: true,
};

export const SHAPES: Record<ShapeId, Shape> = {
  wrasse: {
    ...BASE, L: 3.95, W: 0.87, wheelR: 0.32, tyreW: 0.22, front: 1.24, rear: -1.27, sill: 0.17,
    deck: [[-1.97, 0.9], [-1.7, 0.95], [-1, 0.93], [0.7, 0.9], [1.35, 0.84], [1.8, 0.72], [1.97, 0.62]],
    plan: [[-1.97, 0.74], [-1.8, 0.84], [-1.3, 0.87], [1.2, 0.87], [1.7, 0.8], [1.97, 0.62]],
    flare: 0.045, cabin: [0.82, 0.12, -1.42, -1.84], roof: 1.4, roofDrop: 0.05, cabinW: 0.77, roofW: 0.57,
    lights: "round", tails: "stack", vents: "nostril", hatch: true,
  },
  skua: {
    ...BASE, L: 4.4, W: 0.89, wheelR: 0.33, tyreW: 0.24, front: 1.34, rear: -1.3, sill: 0.15,
    deck: [[-2.2, 0.88], [-1.95, 0.93], [-1.3, 0.92], [-0.4, 0.87], [0.7, 0.84], [1.5, 0.77], [2, 0.64], [2.2, 0.54]],
    plan: [[-2.2, 0.72], [-2, 0.84], [-1.3, 0.89], [0, 0.87], [1.3, 0.88], [1.9, 0.79], [2.2, 0.56]],
    flare: 0.055, cabin: [0.74, -0.12, -0.82, -1.72], roof: 1.25, cabinW: 0.75, roofW: 0.52,
    lights: "slit", tails: "bar", vents: "slash",
  },
  thresher: {
    ...BASE, L: 4.75, W: 0.94, wheelR: 0.35, tyreW: 0.27, front: 1.47, rear: -1.38, sill: 0.18,
    deck: [[-2.37, 0.9], [-2.2, 0.96], [-1.5, 0.97], [-0.5, 0.92], [0.5, 0.94], [1.6, 0.9], [2.2, 0.84], [2.37, 0.76]],
    plan: [[-2.37, 0.82], [-2.2, 0.9], [-1.4, 0.94], [0, 0.9], [1.5, 0.93], [2.15, 0.9], [2.37, 0.8]],
    cabin: [0.42, -0.36, -1.02, -1.86], roof: 1.33, roofDrop: 0.05, cabinW: 0.79, roofW: 0.58,
    lights: "block", tails: "block", scoop: "bonnet", exhaust: [0.58, 0.42],
  },
  needle: {
    ...BASE, L: 4.45, W: 0.95, wheelR: 0.34, tyreW: 0.28, front: 1.32, rear: -1.27, sill: 0.12,
    deck: [[-2.22, 0.84], [-1.9, 0.9], [-1.1, 0.92], [-0.3, 0.83], [0.6, 0.74], [1.4, 0.68], [2, 0.5], [2.22, 0.38]],
    plan: [[-2.22, 0.83], [-2, 0.92], [-1.2, 0.95], [-0.1, 0.89], [1.2, 0.93], [1.8, 0.84], [2.22, 0.5]],
    flare: 0.06, cabin: [1.12, 0.06, -0.52, -1.62], roof: 1.11, roofDrop: 0.03, cabinW: 0.74, roofW: 0.48,
    lights: "wedge", tails: "round", grille: "slot", exhaust: "centre", louvres: "deck", intakes: true,
  },

  // --- Exotics ---------------------------------------------------------------
  // Teardrop cabin pushed far forward, a dorsal fin and air under the rear bars.
  sailfin: {
    ...BASE, L: 4.65, W: 0.98, wheelR: 0.35, tyreW: 0.3, front: 1.42, rear: -1.36, sill: 0.11,
    deck: [[-2.32, 0.78], [-2.05, 0.86], [-1.4, 0.92], [-0.6, 0.8], [0.4, 0.68], [1.1, 0.72], [1.5, 0.72], [2, 0.52], [2.32, 0.34]],
    plan: [[-2.32, 0.78], [-2, 0.95], [-1.3, 0.98], [-0.35, 0.8], [0.4, 0.8], [1.3, 0.96], [1.9, 0.86], [2.32, 0.36]],
    flare: 0.07, cabin: [1.26, 0.38, -0.1, -1.5], roof: 1.13, roofDrop: 0.02, cabinW: 0.66, roofW: 0.42,
    lights: "blade", tails: "fins", grille: "twin", exhaust: "centre", intakes: true, wing: "active", fin: 0.2, buttress: true, splitter: 0.06,
  },
  // Tiny cabin up front and two metres of tail behind covered wheels.
  gannet: {
    ...BASE, L: 5.05, W: 0.95, wheelR: 0.34, tyreW: 0.27, front: 1.62, rear: -1.02, sill: 0.1,
    deck: [[-2.52, 0.6], [-2.1, 0.72], [-1.4, 0.84], [-0.8, 0.86], [0, 0.78], [0.9, 0.7], [1.6, 0.69], [2.2, 0.5], [2.52, 0.36]],
    plan: [[-2.52, 0.5], [-2.1, 0.72], [-1.4, 0.92], [-0.8, 0.95], [0.4, 0.89], [1.6, 0.93], [2.15, 0.78], [2.52, 0.38]],
    flare: 0.03, cabin: [1.22, 0.32, -0.22, -1.7], roof: 1.09, roofDrop: 0.03, cabinW: 0.66, roofW: 0.42,
    lights: "bar", tails: "wide", grille: "slot", exhaust: [0.2], spats: true, vents: "slash", fin: 0.14,
  },
  // Short nose, cabin well forward, a blunt cut-off tail with a hoop over it.
  fulmar: {
    ...BASE, L: 4.35, W: 0.94, wheelR: 0.34, tyreW: 0.3, front: 1.3, rear: -1.3, sill: 0.13,
    deck: [[-2.17, 0.98], [-2.05, 1.0], [-1.4, 0.98], [-0.4, 0.88], [0.8, 0.8], [1.4, 0.74], [1.95, 0.58], [2.17, 0.46]],
    plan: [[-2.17, 0.9], [-1.9, 0.94], [-1.2, 0.94], [-0.1, 0.85], [1.2, 0.9], [1.85, 0.78], [2.17, 0.5]],
    flare: 0.05, arches: 0.05, cabin: [1.1, 0.42, -0.5, -1.02], roof: 1.24, roofDrop: 0.02, cabinW: 0.72, roofW: 0.52,
    lights: "quad", tails: "ring", grille: "twin", exhaust: [0.3], louvres: "deck", scoop: "roof", wing: "hoop", splitter: 0.09, canards: true,
  },
  // One straight line from nose to roof, slab sides, a lamp in the middle.
  angler: {
    ...BASE, L: 4.4, W: 1.01, wheelR: 0.35, tyreW: 0.34, front: 1.3, rear: -1.22, sill: 0.12,
    deck: [[-2.2, 0.9], [-2.1, 0.94], [-1.0, 0.96], [-0.2, 0.86], [0.7, 0.7], [1.5, 0.54], [2.2, 0.3]],
    plan: [[-2.2, 0.98], [-1.0, 1.01], [-0.4, 0.92], [0.6, 0.86], [1.3, 0.9], [2.0, 0.8], [2.2, 0.72]],
    flare: 0.02, arches: 0.05, cabin: [1.28, 0.12, -0.3, -1.05], roof: 1.07, roofDrop: 0.01, cabinW: 0.72, roofW: 0.4,
    lights: "none", popup: "single", tails: "chevron", grille: "none", exhaust: [0.12, 0.3], louvres: "deck", intakes: true, scoop: "roof",
  },
  // Old endurance racer: round eyes, louvred bonnet, a tail with three spines.
  lionfish: {
    ...BASE, L: 4.3, W: 0.97, wheelR: 0.34, tyreW: 0.32, front: 1.28, rear: -1.24, sill: 0.13,
    deck: [[-2.15, 0.86], [-1.9, 0.94], [-1.24, 0.98], [-0.5, 0.82], [0.5, 0.78], [1.28, 0.86], [1.8, 0.7], [2.15, 0.46]],
    plan: [[-2.15, 0.9], [-1.8, 0.96], [-1.24, 0.97], [-0.3, 0.82], [0.5, 0.82], [1.28, 0.96], [1.85, 0.88], [2.15, 0.62]],
    flare: 0.07, cabin: [0.6, -0.06, -0.56, -1.5], roof: 1.16, roofDrop: 0.04, cabinW: 0.68, roofW: 0.46,
    lights: "monocle", tails: "dots", grille: "mouth", exhaust: "side", louvres: "bonnet", wing: "spines", intakes: true,
  },

  // --- Street tuners ------------------------------------------------------------
  kittiwake: {
    ...BASE, L: 4.5, W: 0.91, wheelR: 0.34, tyreW: 0.26, front: 1.4, rear: -1.3, sill: 0.15,
    deck: [[-2.25, 0.96], [-2.1, 1.0], [-1.2, 0.98], [0, 0.92], [0.8, 0.9], [1.6, 0.84], [2.1, 0.72], [2.25, 0.62]],
    plan: [[-2.25, 0.82], [-2.0, 0.9], [-1.3, 0.91], [0, 0.88], [1.4, 0.91], [2.0, 0.86], [2.25, 0.7]],
    flare: 0.065, cabin: [0.72, 0.0, -0.9, -1.5], roof: 1.34, roofDrop: 0.03, cabinW: 0.77, roofW: 0.56,
    lights: "split", tails: "wide", grille: "box", exhaust: [0.62], vents: "nostril", wing: "duck", scoop: "bonnet",
  },
  amberjack: {
    ...BASE, L: 4.85, W: 0.93, wheelR: 0.35, tyreW: 0.28, front: 1.55, rear: -1.35, sill: 0.14,
    deck: [[-2.42, 0.84], [-2.2, 0.92], [-1.4, 0.95], [-0.4, 0.86], [0.5, 0.86], [1.5, 0.8], [2.1, 0.62], [2.42, 0.46]],
    plan: [[-2.42, 0.62], [-2.1, 0.84], [-1.4, 0.93], [0, 0.86], [1.5, 0.91], [2.1, 0.78], [2.42, 0.42]],
    flare: 0.08, cabin: [0.46, -0.34, -0.86, -2.06], roof: 1.26, roofDrop: 0.06, cabinW: 0.74, roofW: 0.5,
    lights: "slit", tails: "ring", grille: "slot", exhaust: [0.5], vents: "slash", wing: "duck",
  },
  // A little shooting brake: long flat roof chopped straight down.
  tern: {
    ...BASE, L: 3.95, W: 0.85, wheelR: 0.3, tyreW: 0.2, front: 1.22, rear: -1.18, sill: 0.15,
    deck: [[-1.97, 0.8], [-1.8, 0.86], [-1, 0.86], [0, 0.82], [0.8, 0.79], [1.5, 0.7], [1.97, 0.52]],
    plan: [[-1.97, 0.76], [-1.7, 0.84], [-1.1, 0.85], [0, 0.81], [1.2, 0.85], [1.7, 0.74], [1.97, 0.48]],
    flare: 0.04, cabin: [0.66, 0.02, -1.72, -1.9], roof: 1.2, roofDrop: 0.08, cabinW: 0.71, roofW: 0.54,
    lights: "monocle", tails: "ring", grille: "slot", exhaust: "centre", hatch: true, vents: "slash",
  },
  whimbrel: {
    ...BASE, L: 4.1, W: 0.91, wheelR: 0.32, tyreW: 0.25, front: 1.24, rear: -1.18, sill: 0.13,
    deck: [[-2.05, 0.84], [-1.85, 0.92], [-1.1, 0.94], [-0.4, 0.84], [0.7, 0.74], [1.24, 0.74], [1.8, 0.56], [2.05, 0.42]],
    plan: [[-2.05, 0.78], [-1.8, 0.89], [-1.1, 0.91], [-0.2, 0.83], [0.6, 0.83], [1.24, 0.89], [1.75, 0.76], [2.05, 0.44]],
    flare: 0.055, cabin: [1.0, 0.24, -0.38, -0.86], roof: 1.15, roofDrop: 0.02, cabinW: 0.7, roofW: 0.48,
    lights: "none", popup: "pair", tails: "dots", grille: "twin", exhaust: "centre", louvres: "deck", intakes: true, buttress: true,
  },
  dunlin: {
    ...BASE, L: 4.25, W: 0.86, wheelR: 0.33, tyreW: 0.25, front: 1.32, rear: -1.28, sill: 0.18,
    deck: [[-2.12, 0.94], [-1.9, 1.0], [-1.1, 0.98], [0, 0.94], [0.8, 0.94], [1.5, 0.88], [2, 0.78], [2.12, 0.7]],
    plan: [[-2.12, 0.78], [-1.9, 0.85], [-1, 0.86], [1.2, 0.86], [1.9, 0.8], [2.12, 0.68]],
    flare: 0.02, arches: 0.09, cabin: [0.84, 0.26, -0.78, -1.3], roof: 1.44, roofDrop: 0.03, cabinW: 0.77, roofW: 0.6, fourDoor: true,
    lights: "split", tails: "stack", grille: "mouth", exhaust: [0.6], scoop: "roof", wing: "tall", noseLamps: 2, vents: "nostril",
  },

  // --- Muscle ------------------------------------------------------------------
  grouper: {
    ...BASE, L: 4.85, W: 0.95, wheelR: 0.36, tyreW: 0.3, front: 1.5, rear: -1.4, sill: 0.19,
    deck: [[-2.42, 0.82], [-2.25, 0.92], [-1.4, 1.03], [-0.5, 0.92], [0.5, 0.94], [1.6, 0.93], [2.25, 0.88], [2.42, 0.8]],
    plan: [[-2.42, 0.78], [-2.1, 0.9], [-1.4, 0.96], [-0.2, 0.89], [1.4, 0.94], [2.2, 0.92], [2.42, 0.84]],
    flare: 0.06, cabin: [0.36, -0.36, -0.86, -2.3], roof: 1.32, roofDrop: 0.05, cabinW: 0.78, roofW: 0.54,
    lights: "blade", tails: "bar", grille: "box", exhaust: [0.66, 0.5], scoop: "shaker", louvres: "glass",
  },
  // A slab: five metres, small glass, lamps hidden behind a full-width grille.
  wolffish: {
    ...BASE, L: 5.3, W: 0.98, wheelR: 0.36, tyreW: 0.27, front: 1.72, rear: -1.5, sill: 0.2,
    deck: [[-2.65, 0.9], [-2.5, 0.97], [-1.3, 0.99], [-0.6, 0.98], [0.4, 0.96], [2.3, 0.94], [2.6, 0.9], [2.65, 0.84]],
    plan: [[-2.65, 0.9], [-2.4, 0.97], [0, 0.96], [1.7, 0.98], [2.5, 0.96], [2.65, 0.9]],
    flare: 0.015, cabin: [0.36, -0.22, -1.24, -1.72], roof: 1.33, roofDrop: 0.02, cabinW: 0.82, roofW: 0.66,
    lights: "bar", tails: "wide", grille: "box", exhaust: [0.72, 0.6], vents: "nostril", bullbar: true,
  },
  garfish: {
    ...BASE, L: 4.6, W: 0.96, wheelR: 0.35, tyreW: 0.31, front: 1.4, rear: -1.3, sill: 0.12,
    deck: [[-2.3, 0.94], [-2.1, 0.98], [-1.3, 0.96], [-0.5, 0.86], [0.5, 0.74], [1.2, 0.75], [1.6, 0.68], [2.3, 0.4]],
    plan: [[-2.3, 0.86], [-2, 0.94], [-1.3, 0.97], [-0.3, 0.84], [0.6, 0.85], [1.4, 0.94], [1.95, 0.72], [2.3, 0.26]],
    flare: 0.06, cabin: [1.12, 0.26, -0.4, -1.72], roof: 1.17, roofDrop: 0.04, cabinW: 0.72, roofW: 0.46,
    lights: "slit", tails: "chevron", grille: "twin", exhaust: [0.16, 0.28], intakes: true, louvres: "glass", wing: "duck",
  },
  // Cabin sits on the back axle. In front of it: bonnet.
  pike: {
    ...BASE, L: 4.75, W: 0.97, wheelR: 0.35, tyreW: 0.33, front: 1.62, rear: -1.42, sill: 0.13,
    deck: [[-2.37, 0.84], [-2.2, 0.9], [-1.42, 0.98], [-0.6, 0.86], [0.4, 0.84], [1.6, 0.8], [2.15, 0.6], [2.37, 0.46]],
    plan: [[-2.37, 0.86], [-2.1, 0.95], [-1.42, 0.97], [-0.4, 0.8], [0.5, 0.8], [1.6, 0.95], [2.1, 0.76], [2.37, 0.44]],
    flare: 0.07, arches: 0.04, cabin: [-0.16, -0.72, -1.12, -1.86], roof: 1.19, roofDrop: 0.04, cabinW: 0.68, roofW: 0.48,
    lights: "blade", tails: "dots", grille: "mouth", exhaust: "side", louvres: "bonnet", wing: "end", splitter: 0.16, canards: true,
  },
  sprat: {
    ...BASE, L: 3.45, W: 0.8, wheelR: 0.3, tyreW: 0.24, front: 1.18, rear: -1.06, sill: 0.12,
    deck: [[-1.72, 0.66], [-1.5, 0.76], [-1.0, 0.8], [-0.3, 0.72], [0.4, 0.7], [1.1, 0.64], [1.5, 0.5], [1.72, 0.36]],
    plan: [[-1.72, 0.52], [-1.4, 0.72], [-1.0, 0.8], [-0.1, 0.72], [0.5, 0.66], [1.1, 0.74], [1.45, 0.56], [1.72, 0.26]],
    flare: 0.08, cabin: [0.46, 0.16, -0.62, -0.9], roof: 0.98, roofDrop: 0, cabinW: 0.6, roofW: 0.52, open: true,
    lights: "pods", tails: "dots", grille: "slot", exhaust: "side", vents: "slash",
  },

  // --- Rally and cult -------------------------------------------------------------
  puffin: {
    ...BASE, L: 3.75, W: 0.84, wheelR: 0.32, tyreW: 0.21, front: 1.2, rear: -1.2, sill: 0.2, ride: 0.03,
    deck: [[-1.87, 0.92], [-1.7, 0.95], [0.6, 0.95], [1.5, 0.9], [1.8, 0.86], [1.87, 0.78]],
    plan: [[-1.87, 0.8], [-1.6, 0.84], [1.4, 0.84], [1.75, 0.8], [1.87, 0.74]],
    flare: 0.01, arches: 0.06, cabin: [0.74, 0.32, -1.62, -1.8], roof: 1.47, roofDrop: 0.02, cabinW: 0.77, roofW: 0.66,
    lights: "round", tails: "stack", grille: "box", exhaust: "centre", hatch: true, roofLamps: 4, scoop: "bonnet",
  },
  // Nearly one box: a snub nose, a big hoop wing and four lamps on the bonnet.
  turnstone: {
    ...BASE, L: 3.85, W: 0.9, wheelR: 0.34, tyreW: 0.28, front: 1.26, rear: -1.16, sill: 0.17, ride: 0.03,
    deck: [[-1.92, 0.94], [-1.75, 0.98], [-1, 0.98], [0, 0.88], [0.8, 0.84], [1.4, 0.76], [1.8, 0.62], [1.92, 0.54]],
    plan: [[-1.92, 0.86], [-1.7, 0.9], [-1.1, 0.9], [0, 0.82], [1.2, 0.88], [1.7, 0.8], [1.92, 0.66]],
    flare: 0.02, arches: 0.1, cabin: [1.12, 0.3, -0.86, -1.2], roof: 1.34, roofDrop: 0.02, cabinW: 0.74, roofW: 0.56,
    lights: "slit", tails: "chevron", grille: "slot", exhaust: [0.2], scoop: "roof", wing: "hoop", noseLamps: 4, louvres: "deck", splitter: 0.07, intakes: true,
  },
  walrus,
  walrus6: {
    ...walrus, L: 5.5, front: 1.85, rear: -0.95, axle3: -1.98,
    deck: [[-2.75, 1.1], [-2.6, 1.12], [1.1, 1.12], [1.4, 1.1], [2.45, 1.02], [2.75, 0.9]],
    plan: [[-2.75, 0.88], [-2.5, 0.92], [2.0, 0.92], [2.55, 0.84], [2.75, 0.72]],
    cabin: [1.38, 1.02, -0.62, -0.8], spare: false, bed: [-0.98, -2.6],
  },
  // A glass bubble on a low, rounded wedge with full-width lamps.
  blenny: {
    ...BASE, L: 4.35, W: 0.9, wheelR: 0.33, tyreW: 0.23, front: 1.34, rear: -1.24, sill: 0.15,
    deck: [[-2.17, 0.72], [-1.9, 0.86], [-1.1, 0.88], [-0.2, 0.8], [0.8, 0.74], [1.5, 0.68], [2, 0.54], [2.17, 0.42]],
    plan: [[-2.17, 0.6], [-1.8, 0.82], [-1.1, 0.9], [0, 0.87], [1.2, 0.89], [1.8, 0.78], [2.17, 0.5]],
    flare: 0.02, cabin: [1.06, 0.1, -0.34, -1.5], roof: 1.2, roofDrop: 0.02, cabinW: 0.74, roofW: 0.4,
    lights: "bar", tails: "wide", grille: "none", exhaust: "centre", doors: true, spats: true, fin: 0.1,
  },
  razorbill: {
    ...BASE, L: 4.6, W: 0.88, wheelR: 0.34, tyreW: 0.26, front: 1.42, rear: -1.34, sill: 0.12,
    deck: [[-2.3, 0.9], [-2.1, 0.95], [-1.1, 0.93], [0.6, 0.88], [1.5, 0.8], [2.1, 0.68], [2.3, 0.56]],
    plan: [[-2.3, 0.8], [-2, 0.87], [-1, 0.88], [1.3, 0.88], [2, 0.8], [2.3, 0.62]],
    flare: 0.01, arches: 0.1, cabin: [1.0, 0.34, -1.02, -1.6], roof: 1.38, roofDrop: 0.03, cabinW: 0.78, roofW: 0.6, fourDoor: true,
    lights: "wedge", tails: "bar", grille: "mouth", exhaust: "side", wing: "tall", splitter: 0.12, canards: true,
  },

  // --- Traffic -------------------------------------------------------------------
  saloon: {
    ...BASE, L: 4.5, W: 0.88, wheelR: 0.32, tyreW: 0.2, front: 1.36, rear: -1.34, sill: 0.2,
    deck: [[-2.25, 0.88], [-2, 0.95], [-1, 0.93], [0.8, 0.9], [1.6, 0.84], [2.1, 0.74], [2.25, 0.66]],
    plan: [[-2.25, 0.76], [-2, 0.86], [-1, 0.88], [1.3, 0.88], [1.9, 0.82], [2.25, 0.66]],
    flare: 0.02, cabin: [0.92, 0.22, -0.98, -1.62], roof: 1.42, roofDrop: 0.03, cabinW: 0.79, roofW: 0.6, fourDoor: true,
    lights: "block", tails: "block",
  },
  van: {
    ...BASE, L: 4.9, W: 0.96, wheelR: 0.34, tyreW: 0.21, front: 1.55, rear: -1.5, sill: 0.24,
    deck: [[-2.45, 1.05], [-2, 1.06], [1.1, 1.06], [1.8, 1.0], [2.3, 0.88], [2.45, 0.72]],
    plan: [[-2.45, 0.92], [-2.2, 0.95], [1.6, 0.95], [2.2, 0.88], [2.45, 0.76]],
    flare: 0.015, cabin: [1.95, 1.2, -2.3, -2.42], roof: 2.0, roofDrop: 0, cabinW: 0.9, roofW: 0.78,
    lights: "block", tails: "stack",
  },
};

// Ride height lifts everything except the wheels.
for (const s of new Set(Object.values(SHAPES))) {
  const up = s.ride ?? 0;
  if (!up) continue;
  s.sill += up;
  s.roof += up;
  s.deck = s.deck.map(([z, y]) => [z, y + up]);
}

export const shapeOf = (id: ShapeId) => SHAPES[id];
/** Axle positions, nose to tail. */
export const axles = (s: Shape) => (s.axle3 === undefined ? [s.front, s.rear] : [s.front, s.rear, s.axle3]);
/** How far out the middle of a wheel sits. */
export const track = (s: Shape) => s.W - s.tyreW * 0.42 + (s.arches ?? 0) * 0.75;
