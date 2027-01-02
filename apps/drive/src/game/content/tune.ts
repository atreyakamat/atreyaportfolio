import type { BodyId } from "./cars";

/** Pace of each car, written by scripts/balance.mts. */
export const TUNE: Partial<Record<BodyId, number>> = {
  wrasse: 0.903,
  puffin: 0.947,
  blenny: 0.944,
  walrus: 0.995,
  skua: 0.998,
  thresher: 1.029,
  tern: 1.015,
  dunlin: 1.006,
  razorbill: 0.976,
  needle: 1.038,
  kittiwake: 1.039,
  whimbrel: 1.01,
  grouper: 1.046,
  wolffish: 1.058,
  amberjack: 1.069,
  angler: 1.078,
  garfish: 1.013,
  sprat: 1.045,
  turnstone: 1.068,
  sailfin: 1.058,
  gannet: 1.033,
  fulmar: 0.984,
  lionfish: 1.074,
  pike: 0.972,
};
