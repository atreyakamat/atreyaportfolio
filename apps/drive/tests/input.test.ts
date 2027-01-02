import { describe, expect, it } from "vitest";
import { padControls } from "@/game/input/input";
import { pickNext } from "@/ui/nav";

const pad = (axes: number[], on: Record<number, number> = {}) => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (on[i] ?? 0) > 0.5, value: on[i] ?? 0 })),
});

describe("gamepad", () => {
  it("ignores a drifting stick and keeps full lock", () => {
    expect(padControls(pad([0.1, 0])).steer).toBe(0);
    expect(padControls(pad([-1, 0])).steer).toBeCloseTo(-1);
    expect(padControls(pad([1, 0])).steer).toBeCloseTo(1);
  });
  it("maps triggers and buttons", () => {
    const c = padControls(pad([0, 0], { 7: 0.6, 6: 0.2, 0: 1, 1: 1, 15: 1 }));
    expect(c).toEqual({ throttle: 0.6, brake: 0.2, steer: 1, handbrake: true, nitro: true });
  });
});

describe("menu focus", () => {
  const box = (x: number, y: number, w = 100, h = 30) => ({ left: x, top: y, right: x + w, bottom: y + h });
  const grid = [box(110, 0), box(0, 40), box(110, 40), box(0, 200)];
  it("moves in the direction pressed", () => {
    expect(pickNext(box(0, 0), grid, "right")).toBe(0);
    expect(pickNext(box(0, 0), grid, "down")).toBe(1);
    expect(pickNext(box(0, 40), [box(0, 0), box(0, 200)], "up")).toBe(0);
    expect(pickNext(box(0, 0), grid, "up")).toBe(-1);
  });
  it("does not jump rows sideways", () => {
    expect(pickNext(box(0, 0), [box(300, 300)], "right")).toBe(-1);
  });
});
