import { describe, expect, it } from "vitest";
import { CITIES } from "@/game/content/cities";
import { CARDS, placeMarkers, starsFor } from "@/game/sim/roam";
import { idleControls } from "@/game/sim/vehicle";
import { goTo, run, start } from "./fixtures/roaming";

describe("things to do", () => {
  it("places the same markers every time, all on the road", () => {
    for (const c of CITIES) {
      const w = start(c.id);
      const m = placeMarkers(w.city);
      expect(placeMarkers(w.city)).toEqual(m);
      expect(m.filter((x) => x.kind === "card")).toHaveLength(CARDS);
      for (const x of m) if (x.kind !== "sight") expect(w.city.kerbAt(x.x, x.z)).toBeLessThan(0);
      // Landmarks can be reached from the road.
      for (const x of m) if (x.kind === "sight") expect(w.city.locate(x.x, x.z).dist, `${c.id} ${x.id}`).toBeLessThan(x.n - 2);
    }
  });

  it("leaves out cards already found", () => {
    const w = start("london", { found: [0, 3] });
    expect(w.roam.markers.filter((m) => m.kind === "card")).toHaveLength(CARDS - 2);
  });

  it("runs a delivery from pick-up to pay", () => {
    const w = start("lisbon", { difficulty: "easy" });
    const m = w.roam.markers.find((x) => x.kind === "job")!;
    w.player!.vehicle.drop(m.x, m.z, m.heading);
    run(w, 0.1, idleControls);
    expect(w.roam.at?.kind).toBe("job");
    w.use();
    expect(w.roam.job).not.toBeNull();
    const { x, z } = w.roam.job!;
    const done = goTo(w, x, z).find((e) => e.type === "job" && e.state !== "start");
    expect(done).toMatchObject({ state: "done" });
    expect((done as { cash: number }).cash).toBeGreaterThan(200);
  });

  it("starts a chase for speeding past the police, and lets you lose them", () => {
    const w = start("singapore");
    const cop = w.entities.find((e) => e.kind === "cop")!;
    const c = w.city.net.chains.find((k) => k.length > 150)!;
    const a = c.at(20);
    const b = c.at(50);
    w.player!.vehicle.drop(a.x, a.z, a.heading);
    cop.vehicle.drop(b.x, b.z, b.heading);
    w.player!.vehicle.vx = Math.sin(a.heading) * 45;
    w.player!.vehicle.vz = Math.cos(a.heading) * 45;
    const e = run(w, 0.4, () => ({ ...idleControls(), throttle: 1 }));
    expect(e.some((x) => x.type === "chase")).toBe(true);
    expect(w.travel(0, 0)).toBe(false);
    // Vanish to the far side of town.
    const far = w.city.net.nodes.reduce((p, n) => (Math.hypot(n.x - a.x, n.z - a.z) > Math.hypot(p.x - a.x, p.z - a.z) ? n : p));
    w.player!.vehicle.drop(far.x, far.z, 0);
    const rest = run(w, 60, () => ({ ...idleControls(), handbrake: true }));
    expect(rest.some((x) => x.type === "escaped" || x.type === "busted")).toBe(true);
    expect(w.pursuit).toBeNull();
    expect(w.phase).toBe("running");
  });

  it("arrests a player who stops, and lets them carry on", () => {
    const w = start("tokyo", { difficulty: "hard" });
    const cop = w.entities.find((e) => e.kind === "cop")!;
    const v = w.player!.vehicle;
    cop.vehicle.drop(v.x + Math.sin(v.heading) * 9, v.z + Math.cos(v.heading) * 9, v.heading);
    v.vx = Math.sin(v.heading) * 36;
    v.vz = Math.cos(v.heading) * 36;
    const e = run(w, 40, idleControls);
    expect(e.some((x) => x.type === "busted")).toBe(true);
    expect(e.some((x) => x.type === "fine")).toBe(true);
    expect(w.phase).toBe("running");
  });

  it("gives stars for speed", () => {
    expect([90, 110, 160, 200].map(starsFor)).toEqual([0, 1, 2, 3]);
  });
});
