/** Layout of the repeating building fronts, shared by colour and relief. */
export const FACADE_BAYS = 8;
export const FACADE_FLOORS = 8;
export const FACADES = 5;

/** Window rectangle inside one bay, from the top left: x, y, width, height. */
export const WINDOWS: [number, number, number, number][] = [
  [0.22, 0.2, 0.56, 0.58],
  [0.08, 0.28, 0.84, 0.42],
  [0.04, 0.05, 0.92, 0.84],
  [0.3, 0.12, 0.4, 0.72],
  [0.22, 0.2, 0.56, 0.58],
];
