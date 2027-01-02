import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BODIES, PARTS, specFor, STOCK_BUILD } from "@/game/content/cars";
import { DEFAULT_KEYS } from "@/game/input/input";
import { logEvent, PAY } from "@/game/cityLog";
import { CARDS } from "@/game/sim/roam";
import { buyCar, newSave, partCost, readSave, setPart, START_CASH, timesOn } from "@/game/state/save";
import { DEFAULT_SETTINGS, readSettings, rebind } from "@/game/state/settings";

describe("save game", () => {
  it("round-trips", () => {
    let s = newSave();
    s = { ...s, current: "needle", cash: 9000 };
    s = setPart(s, "needle", "engine", 2)!;
    s.garage.needle = { ...s.garage.needle, paint: "#123456", spoiler: "twin", underglow: "#38f0a0" };
    expect(readSave(JSON.stringify(s))).toEqual(s);
  });

  it.each([null, "", "{", "[]", "42", '{"version":99}', '{"version":1,"garage":7,"cash":"lots","owned":null}'])(
    "survives broken data: %s",
    (raw) => {
      const s = readSave(raw);
      expect(s.cash).toBe(START_CASH);
      for (const b of BODIES) expect(Number.isFinite(specFor(s.garage[b.id]).topSpeed)).toBe(true);
    },
  );

  it("does not let an edited save fit parts that were never bought", () => {
    const s = newSave();
    const hacked = { ...s, garage: { ...s.garage, skua: { ...s.garage.skua, parts: { ...s.garage.skua.parts, engine: 3 } } } };
    expect(readSave(JSON.stringify(hacked)).garage.skua.parts.engine).toBe(0);
  });
});

describe("version 1 saves", () => {
  const raw = readFileSync("tests/fixtures/save-v1.json", "utf8");
  const old = JSON.parse(raw);
  const s = readSave(raw);

  it("keeps cash, cars, parts, looks and records", () => {
    expect(s.version).toBe(2);
    expect(s.cash).toBe(old.cash);
    expect(s.current).toBe("needle");
    expect(s.cars).toEqual(BODIES.map((x) => x.id));
    for (const id of ["wrasse", "skua", "thresher", "needle"] as const) {
      expect(s.garage[id]).toEqual(old.garage[id]);
      expect(s.owned[id]).toEqual(old.owned[id]);
    }
    expect(timesOn(s, "harbour")).toEqual({ lap: 74.25, race: 231.5 });
    expect(s.records).toEqual({ wins: 7, races: 19, topHeat: 4, escapes: 3, bestPursuit: 5120 });
    expect(s.career).toEqual([]);
  });

  it("reads the same after being saved as version 2", () => {
    expect(readSave(JSON.stringify(s))).toEqual(s);
  });
});

describe("cars", () => {
  it("has every car open, in a new save and an old one", () => {
    const all = BODIES.map((b) => b.id);
    expect(newSave().cars).toEqual(all);
    expect(readSave(JSON.stringify({ ...newSave(), cars: ["skua"] })).cars).toEqual(all);
  });
  it("keeps the chosen car and never charges for one", () => {
    expect(readSave(JSON.stringify({ ...newSave(), current: "lionfish" })).current).toBe("lionfish");
    expect(buyCar({ ...newSave(), cash: 1e6 }, "tern")).toBeNull();
  });
});

describe("parts", () => {
  it("charges once, then refits for free", () => {
    const start = { ...newSave(), cash: 10000 };
    const price = PARTS[0].prices[0] + PARTS[0].prices[1];
    expect(partCost(start, "skua", "engine", 2)).toBe(price);
    const bought = setPart(start, "skua", "engine", 2)!;
    expect(bought.cash).toBe(10000 - price);
    const back = setPart(setPart(bought, "skua", "engine", 0)!, "skua", "engine", 2)!;
    expect(back.cash).toBe(bought.cash);
    expect(back.owned.wrasse.engine).toBe(0);
  });

  it("refuses a part you cannot afford", () => {
    expect(setPart({ ...newSave(), cash: 10 }, "skua", "tyres", 1)).toBeNull();
  });

  it("changes speed, grip and nitro", () => {
    const stock = specFor(STOCK_BUILD);
    const tuned = specFor({ ...STOCK_BUILD, parts: { engine: 3, gearbox: 3, tyres: 3, brakes: 3, nitro: 3 } });
    expect(tuned.topSpeed).toBeGreaterThan(stock.topSpeed * 1.15);
    expect(tuned.accel).toBeGreaterThan(stock.accel * 1.3);
    expect(tuned.grip).toBeGreaterThan(stock.grip * 1.2);
    expect(tuned.nitroTime * tuned.nitroPower).toBeGreaterThan(stock.nitroTime * stock.nitroPower * 2);
  });
});

describe("settings", () => {
  it("falls back on bad values", () => {
    expect(readSettings('{"style":"vapor","master":9,"laps":4}')).toEqual({ ...DEFAULT_SETTINGS, master: 1 });
  });
  it("moves a key rather than sharing it", () => {
    const k = rebind(DEFAULT_KEYS, "nitro", 0, "KeyW");
    expect(k.nitro[0]).toBe("KeyW");
    expect(k.throttle).toEqual(["", "ArrowUp"]);
    expect(DEFAULT_KEYS.throttle[0]).toBe("KeyW");
  });
});

describe("open city log", () => {
  it("reads saves made before the cities, and keeps what they hold", () => {
    const { cities: _gone, ...old } = { ...newSave(), cash: 4321, career: ["1a"] };
    void _gone;
    const s = readSave(JSON.stringify(old));
    expect(s.cities).toEqual({});
    expect(s.cash).toBe(4321);
    expect(s.career).toEqual(["1a"]);
  });
  it("pays once for each find", () => {
    let s = newSave();
    const first = logEvent(s, "london", { type: "card", id: 3 })!;
    expect(first.cash).toBe(PAY.card);
    s = first.save;
    expect(logEvent(s, "london", { type: "card", id: 3 })).toBeNull();
    expect(logEvent(s, "tokyo", { type: "card", id: 3 })).not.toBeNull();
    for (let i = 0; i < CARDS; i++) s = logEvent(s, "london", { type: "card", id: i })?.save ?? s;
    expect(s.cash).toBe(START_CASH + CARDS * PAY.card + PAY.allCards);
    expect(readSave(JSON.stringify(s))).toEqual(s);
  });
  it("pays for each new camera star, and never fines more than a tenth", () => {
    let s = newSave();
    const one = logEvent(s, "goa", { type: "camera", id: 1, speed: 120 })!;
    expect(one.cash).toBe(PAY.star);
    s = one.save;
    expect(logEvent(s, "goa", { type: "camera", id: 1, speed: 118 })).toBeNull();
    expect(logEvent(s, "goa", { type: "camera", id: 1, speed: 195 })!.cash).toBe(2 * PAY.star);
    expect(logEvent({ ...s, cash: 100 }, "goa", { type: "fine", cash: 250 })!.save.cash).toBe(90);
  });
  it("throws out nonsense", () => {
    const s = readSave(JSON.stringify({ ...newSave(), cities: { london: { cards: [1, "x", -4, 1], sights: 7, cameras: ["a", 1e12], jobs: null, spot: { x: "no" } }, "../x": {} } }));
    expect(s.cities).toEqual({ london: { cards: [1], sights: [], cameras: [0, 600], jobs: 0, spot: null } });
  });
});
