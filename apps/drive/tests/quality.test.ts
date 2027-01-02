import { describe, expect, it } from "vitest";
import { Governor, startTier, TIERS, tierFor, withSwitches } from "@/game/render/quality";

/** A pretend PC whose frame time depends on how many pixels it draws. */
const run = (g: Governor, seconds: number, cost: (scale: number, tier: number) => number) => {
  for (let t = 0; t < seconds; ) {
    const dt = Math.max(1 / 60, cost(g.scale, g.tier));
    g.feed(dt);
    t += dt;
  }
};

describe("frame-rate governor", () => {
  it("leaves a fast PC at full resolution", () => {
    const g = new Governor();
    run(g, 60, () => 0.008);
    expect([g.scale, g.tier]).toEqual([1, 3]);
  });
  it("lowers resolution until frames fit", () => {
    const g = new Governor();
    run(g, 40, (s) => 0.004 + 0.022 * s * s);
    expect(g.tier).toBe(3);
    expect(0.004 + 0.022 * g.scale ** 2).toBeLessThan(0.0187);
    expect(g.scale).toBeGreaterThan(0.6);
  });
  it("drops effects when resolution is not enough", () => {
    const g = new Governor();
    run(g, 60, (s, tier) => 0.012 + 0.008 * tier + 0.004 * s);
    expect(g.tier).toBeLessThan(3);
  });
  it("finds a playable tier within six seconds on a very slow PC", () => {
    const g = new Governor();
    run(g, 6, (s, tier) => [0.012, 0.05, 0.08, 0.16][tier] * s);
    expect(g.tier).toBe(0);
    run(g, 20, (s, tier) => [0.012, 0.05, 0.08, 0.16][tier] * s);
    expect(g.tier).toBe(0);
  });
  it("ignores one long stall", () => {
    const g = new Governor();
    run(g, 5, () => 0.01);
    g.feed(3);
    expect(g.scale).toBe(1);
  });
});

describe("effect switches", () => {
  const on = { reflections: true, fog: true, occlusion: true, shadows: true };
  it("takes out only what is switched off", () => {
    expect(withSwitches(TIERS[3], on)).toEqual(TIERS[3]);
    expect(withSwitches(TIERS[3], { ...on, fog: false, shadows: false })).toEqual({ ...TIERS[3], fog: false, shadows: 0 });
  });
  it("never adds effects to a low tier", () => {
    expect(withSwitches(TIERS[0], on)).toEqual(TIERS[0]);
  });
});

describe("where auto starts", () => {
  it("names the tiers in order", () => {
    expect((["minimum", "low", "medium", "high", "auto"] as const).map(tierFor)).toEqual([0, 1, 2, 3, 3]);
  });
  it("starts at the top when nothing is known", () => {
    expect(startTier({})).toBe(3);
  });
  it("starts lower on weak machines", () => {
    expect(startTier({ renderer: "ANGLE (Google, SwiftShader driver)" })).toBe(0);
    expect(startTier({ memory: 2 })).toBe(0);
    expect(startTier({ memory: 4 })).toBe(1);
    expect(startTier({ cores: 2 })).toBe(1);
    expect(startTier({ touch: true, memory: 8, cores: 8 })).toBe(2);
  });
});
