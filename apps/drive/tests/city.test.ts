import { describe, expect, it } from "vitest";
import { footprintPoints, planCity } from "@/game/render/layout";
import { getTrack } from "@/game/sim/track";

describe.each(["harbour", "lantern"] as const)("city plan for %s", (id) => {
  const track = getTrack(id);
  const plan = planCity(track);

  it("fills the streets", () => {
    expect(plan.buildings.length).toBeGreaterThan(id === "harbour" ? 250 : 90);
    expect(plan.signs.length).toBeGreaterThan(id === "harbour" ? 30 : 15);
    expect(plan.palms.length).toBeGreaterThan(id === "harbour" ? 60 : 20);
  });

  it("keeps every building off the road", () => {
    for (const b of plan.buildings) {
      for (const p of footprintPoints(b)) {
        const q = track.project(p.x, p.z);
        const d = Math.hypot(track.x[q.index] - p.x, track.z[q.index] - p.z);
        expect(d).toBeGreaterThan(track.halfWidth + 1);
      }
    }
  });

  it("is the same city every time, whichever way the race runs", () => {
    expect(planCity(track)).toEqual(plan);
    expect(planCity(getTrack(id, true)).buildings).toEqual(plan.buildings);
  });

  it("keeps the ground under the road and buildings on the ground", () => {
    for (let i = 0; i < track.count; i += 2) {
      for (const lat of [-10, -5, 0, 5, 10]) {
        const p = track.pointAt(i * track.step, lat);
        if (track.hill) expect(plan.terrain.at(p.x, p.z)).toBeLessThan(p.y - 0.1);
      }
    }
    for (const b of plan.buildings) expect(b.foot).toBeLessThanOrEqual(b.y + 9);
    expect(plan.pines.length > 300).toBe(track.hill);
  });
});
