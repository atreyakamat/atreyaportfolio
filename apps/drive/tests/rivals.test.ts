import { describe, expect, it } from "vitest";
import { STOCK_BUILD } from "@/game/content/cars";
import { World } from "@/game/sim/world";

describe("rivals on Hard", () => {
  const mean = (n: number) => {
    const parts = { engine: n, gearbox: n, tyres: n, brakes: n, nitro: n };
    const w = new World({ mode: "race", difficulty: "hard", seed: 3, build: { ...STOCK_BUILD, parts } });
    const all = w.racers.filter((r) => r.kind === "rival").flatMap((r) => Object.values(r.build!.parts));
    return all.reduce((a, b) => a + b, 0) / all.length;
  };
  it("bring parts to match the player's, up to level 2 and a bit", () => {
    expect(mean(0)).toBeLessThan(0.8);
    expect(mean(1)).toBeGreaterThan(mean(0));
    expect(mean(2)).toBeGreaterThan(mean(1));
    expect(mean(3)).toBe(mean(2));
  });
});
