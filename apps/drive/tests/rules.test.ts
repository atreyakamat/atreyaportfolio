import { describe, expect, it } from "vitest";
import { settle } from "@/game/rules";
import { Driver } from "@/game/sim/ai";
import { makeRng } from "@/game/sim/math";
import { idleControls } from "@/game/sim/vehicle";
import { STEP, World } from "@/game/sim/world";
import { newSave } from "@/game/state/save";
import { clock, ordinal } from "@/ui/format";

describe("rules", () => {
  it("pays out and records a finished race", () => {
    const w = new World({ mode: "race", laps: 1, difficulty: "easy", seed: 2 });
    const bot = new Driver(makeRng(1));
    while (w.phase !== "over" && w.time < 200) {
      w.step(w.phase === "running" ? bot.race(w.player!.vehicle, w.track, w.entities, STEP, true) : idleControls());
    }
    const { result, records, times } = settle(w, newSave());
    expect(result.table).toHaveLength(4);
    expect(result.table.filter((r) => r.you)).toHaveLength(1);
    expect(result.cash).toBeGreaterThan(100);
    expect(records.races).toBe(1);
    expect(times.harbour.lap).toBeGreaterThan(40);
    expect(result.newRecord).toBe(true);
  });

  it("formats times and places", () => {
    expect(clock(83.456)).toBe("1:23.45");
    expect(clock(0)).toBe("--:--.--");
    expect([1, 2, 3, 4, 11, 12, 13, 21].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st"]);
  });
});
