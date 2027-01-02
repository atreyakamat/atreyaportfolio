import { describe, expect, it } from "vitest";
import { Noise, NOISE_GLSL } from "@/game/noise";

const kinds = {
  value: (n: Noise, x: number, y: number, p: number) => n.value(x, y, p),
  gradient: (n: Noise, x: number, y: number, p: number) => n.gradient(x, y, p),
  fractal: (n: Noise, x: number, y: number, p: number) => n.fractal(x, y, 4, p),
  cell: (n: Noise, x: number, y: number, p: number) => n.cell(x, y, p).f1,
};

describe.each(Object.entries(kinds))("%s noise", (name, f) => {
  const spots = Array.from({ length: 400 }, (_, i) => [(i * 0.377) % 8, (i * 0.713) % 8]);
  it("is repeatable from its seed", () => {
    const a = spots.map(([x, y]) => f(new Noise(5), x, y, 8));
    expect(spots.map(([x, y]) => f(new Noise(5), x, y, 8))).toEqual(a);
    expect(spots.map(([x, y]) => f(new Noise(6), x, y, 8))).not.toEqual(a);
  });
  it("tiles without a seam", () => {
    const n = new Noise(3);
    for (const [x, y] of spots) {
      expect(f(n, x + 8, y, 8)).toBeCloseTo(f(n, x, y, 8), 6);
      expect(f(n, x, y - 8, 8)).toBeCloseTo(f(n, x, y, 8), 6);
    }
    // No jump across the join itself.
    for (let y = 0; y < 8; y += 0.21) expect(Math.abs(f(n, 7.999, y, 8) - f(n, 0.001, y, 8))).toBeLessThan(0.03);
  });
  it("stays in range and is not flat", () => {
    const n = new Noise(9);
    const v = spots.map(([x, y]) => f(n, x, y, 0));
    const lo = name === "gradient" ? -1.05 : 0;
    expect(Math.min(...v)).toBeGreaterThanOrEqual(lo);
    expect(Math.max(...v)).toBeLessThanOrEqual(name === "cell" ? 1.5 : 1.05);
    expect(Math.max(...v) - Math.min(...v)).toBeGreaterThan(0.3);
  });
});

it("offers the same kinds to shaders", () => {
  for (const f of ["kbValue", "kbGradient", "kbFractal", "kbCell"]) expect(NOISE_GLSL).toContain(f);
});
