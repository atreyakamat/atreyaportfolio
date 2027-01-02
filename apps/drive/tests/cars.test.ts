import { describe, expect, it } from "vitest";
import { BODIES, CLASSES, specFor, STOCK_BUILD, type BodyId } from "@/game/content/cars";
import { buildCarParts, shapeOf } from "@/game/render/carShape";
import { Driver } from "@/game/sim/ai";
import { makeRng } from "@/game/sim/math";
import { getTrack } from "@/game/sim/track";
import { idleControls, Vehicle } from "@/game/sim/vehicle";
import { rivalCars } from "@/game/sim/world";

const DT = 1 / 120;
const track = getTrack();
const car = (body: BodyId) => {
  const v = new Vehicle(specFor({ ...STOCK_BUILD, body, spoiler: "none" }), track);
  v.place(track.startS, 0);
  return v;
};
const launch = (body: BodyId, seconds: number) => {
  const v = car(body);
  for (let t = 0; t < seconds; t += DT) v.step(DT, { ...idleControls(), throttle: 1 });
  return v;
};

describe("the 24 cars", () => {
  it("has four free cars and at least four in every class", () => {
    expect(BODIES).toHaveLength(24);
    expect(new Set(BODIES.map((b) => b.id)).size).toBe(24);
    expect(BODIES.filter((b) => b.price === 0).map((b) => b.id).sort()).toEqual(["needle", "skua", "thresher", "wrasse"]);
    for (const c of CLASSES) expect(BODIES.filter((b) => b.cls === c).length).toBeGreaterThanOrEqual(4);
    expect(BODIES.filter((b) => b.chapter).map((b) => b.chapter).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it.each([...BODIES.map((b) => b.id), "walrus6" as const])("builds clean geometry for %s", (id) => {
    const p = buildCarParts(id, "none", "twin");
    const shape = shapeOf(id);
    for (const g of [p.paint, p.glass, p.trim, p.metal, p.tail]) {
      expect(g.attributes.position.count).toBeGreaterThan(0);
      for (const v of g.attributes.position.array) if (!Number.isFinite(v)) throw new Error(`${id}: bad position`);
      for (const v of g.attributes.normal.array) if (!Number.isFinite(v)) throw new Error(`${id}: bad normal`);
    }
    p.paint.computeBoundingBox();
    const box = p.paint.boundingBox!;
    expect(box.max.z - box.min.z).toBeLessThan(shape.L + 0.9);
    const total = [p.paint, p.glass, p.trim, p.metal].reduce((n, g) => n + g.attributes.position.count / 3, 0);
    expect(total).toBeLessThan(9000);
  });

  it("gives every car its own silhouette", () => {
    const seen = new Set(BODIES.map((b) => { const s = shapeOf(b.id); return [s.L, s.roof.toFixed(2), s.lights, s.tails, ...s.cabin].join(); }));
    expect(seen.size).toBe(24);
  });
});

describe("drive layout, turbo and wheelspin", () => {
  it("launches the all-wheel-drive Kittiwake ahead of its class", () => {
    const mine = launch("kittiwake", 1.5).speed;
    for (const b of BODIES) if (b.cls === "B" && b.id !== "kittiwake") expect(mine).toBeGreaterThan(launch(b.id, 1.5).speed);
  });
  it("spins the Grouper's wheels off the line, not the Kittiwake's", () => {
    expect(launch("grouper", 0.8).spin).toBeGreaterThan(0.4);
    expect(launch("kittiwake", 0.8).spin).toBe(0);
  });
  it("makes the Lionfish wait for its turbo", () => {
    const early = launch("lionfish", 0.4);
    const late = launch("lionfish", 1.5);
    expect(early.boost).toBeLessThan(0.4);
    expect(late.boost).toBe(1);
  });
  it("lets sure-footed cars hold on in the gutter", () => {
    const wide = (body: BodyId) => {
      const v = car(body);
      const rough = track.roughAt(track.startS, track.halfWidth - 1.1);
      return 1 - rough * 0.4 * (1 - v.spec.surefoot);
    };
    expect(wide("walrus")).toBe(1);
    expect(wide("skua")).toBeLessThan(0.9);
  });
  it("gives the Amberjack more from an engine than anyone else", () => {
    const gain = (body: BodyId) => {
      const at = (engine: number) => specFor({ ...STOCK_BUILD, body, parts: { ...STOCK_BUILD.parts, engine } }).topSpeed;
      return at(3) / at(0);
    };
    expect(gain("amberjack")).toBeGreaterThan(gain("skua") * 1.02);
  });
});

describe("classes", () => {
  it("picks rivals from the player's class", () => {
    for (let seed = 1; seed < 20; seed++) {
      const r = rivalCars("A", "sprat", makeRng(seed));
      expect(new Set(r).size).toBe(3);
      expect(r).not.toContain("sprat");
      for (const id of r) expect(BODIES.find((b) => b.id === id)!.cls).toBe("A");
    }
  });

  it("laps evenly inside a class, and no car gets stuck", () => {
    const time = (id: BodyId) => {
      const v = car(id);
      const bot = new Driver(makeRng(3));
      let gone = 0;
      let t = 0;
      for (; gone < track.length && t < 200; t += DT) {
        const s = v.road.s;
        v.step(DT, bot.race(v, track, [], DT, true));
        gone += track.deltaS(s, v.road.s);
      }
      return t;
    };
    let last = Infinity;
    for (const c of CLASSES) {
      const all = BODIES.filter((b) => b.cls === c).map((b) => time(b.id));
      expect(Math.max(...all) / Math.min(...all)).toBeLessThan(1.04);
      const mean = all.reduce((a, b) => a + b) / all.length;
      expect(mean).toBeLessThan(last);
      last = mean;
    }
  });
});
