import { describe, expect, it } from "vitest";
import { Driver } from "@/game/sim/ai";
import { makeRng } from "@/game/sim/math";
import { allTracks, getTrack } from "@/game/sim/track";
import { idleControls } from "@/game/sim/vehicle";
import { STEP, World } from "@/game/sim/world";

describe.each(allTracks().map((t) => [t.key, t] as const))("track %s", (_, t) => {
  it("is a closed loop of a sensible length", () => {
    expect(t.length).toBeGreaterThan(t.land ? 2000 : 3000);
    expect(t.length).toBeLessThan(4500);
    expect(Math.min(...Array.from(t.curvature, (c) => 1 / Math.max(1e-6, Math.abs(c))))).toBeGreaterThan(20);
    const gap = Math.hypot(t.x[0] - t.x[t.count - 1], t.z[0] - t.z[t.count - 1]);
    expect(gap).toBeLessThan(t.step * 1.5);
  });

  it("round-trips a road position", () => {
    for (let s = 5; s < t.length; s += 137) {
      for (const lat of [-7, 0, 6]) {
        const p = t.pointAt(s, lat);
        const q = t.project(p.x, p.z, Math.round(s / t.step));
        expect(Math.abs(t.deltaS(q.s, s))).toBeLessThan(0.6);
        expect(q.lateral).toBeCloseTo(lat, 0);
      }
    }
  });

  it("keeps every part of the road apart from the others", () => {
    let crossings = 0;
    for (let i = 0; i < t.count; i++) {
      for (let j = i + 60; j < t.count; j++) {
        if (t.count - j + i < 60) continue;
        if (Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]) > 24) continue;
        expect(Math.abs(t.y[i] - t.y[j])).toBeGreaterThan(6);
        crossings++;
      }
    }
    expect(crossings > 0).toBe(t.id === "harbour");
  });

  it("keeps the fast line on the road", () => {
    for (const off of t.line) expect(Math.abs(off)).toBeLessThan(t.halfWidth - 2);
  });
});

describe("reversed tracks", () => {
  it.each(["harbour", "lantern"] as const)("%s runs the same road the other way", (id) => {
    const f = getTrack(id);
    const b = getTrack(id, true);
    expect(b.length).toBeCloseTo(f.length, 1);
    const [p, q] = [f.pointAt(f.startS), b.pointAt(b.startS)];
    expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeLessThan(2);
    // Same place, opposite heading, and bends swap sides.
    expect(Math.cos(p.heading - q.heading)).toBeLessThan(-0.999);
    for (let s = 40; s < f.length; s += 211) {
      const a = f.pointAt(s);
      const m = b.project(a.x, a.z).s;
      if (Math.abs(f.heightAt(s) - b.heightAt(m)) > 3) continue; // the flyover crossing
      expect(b.curvatureAt(m)).toBeCloseTo(-f.curvatureAt(s), 2);
    }
    expect(b.inTunnel((b.tunnel.from + b.tunnel.to) / 2)).toBe(true);
    expect(b.tunnel.to - b.tunnel.from).toBeCloseTo(f.tunnel.to - f.tunnel.from, 0);
  });

  it.each(["harbour", "lantern"] as const)("%s reversed: grid behind the line, wrong way spotted, race finishes", (id) => {
    const w = new World({ mode: "race", laps: 1, difficulty: "easy", track: id, reverse: true, seed: 4 });
    for (const r of w.racers) expect(r.distance).toBeLessThan(0);
    const bot = new Driver(makeRng(1));
    while (w.phase !== "over" && w.time < 200) {
      w.step(w.phase === "running" ? bot.race(w.player!.vehicle, w.track, w.entities, STEP, true) : idleControls());
      expect(w.wrongWay).toBeLessThan(1);
    }
    expect(w.phase).toBe("over");
    const lost = new World({ mode: "drive", track: id, reverse: true });
    const v = lost.player!.vehicle;
    v.place(lost.track.startS, 0, true);
    for (let i = 0; i < 360; i++) lost.step({ ...idleControls(), throttle: 1 });
    expect(lost.wrongWay).toBeGreaterThan(1);
  });
});
