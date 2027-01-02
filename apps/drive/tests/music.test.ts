import { describe, expect, it } from "vitest";
import { composeBar, TEMPO, type Mood } from "@/game/audio/music";

describe("music", () => {
  it.each(Object.keys(TEMPO) as Mood[])("%s bars are playable and repeatable", (mood) => {
    for (let bar = 0; bar < 32; bar++) {
      const notes = composeBar(mood, bar);
      expect(notes).toEqual(composeBar(mood, bar));
      expect(notes.length).toBeGreaterThan(8);
      for (const n of notes) {
        expect(n.step).toBeGreaterThanOrEqual(0);
        expect(n.step).toBeLessThan(16);
        expect(55 * 2 ** (n.pitch / 12)).toBeLessThan(3000);
        expect(n.gain).toBeGreaterThan(0);
      }
    }
  });
});
