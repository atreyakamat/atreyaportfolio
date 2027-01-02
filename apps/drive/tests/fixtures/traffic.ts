import { describe, expect, it } from "vitest";
import type { CityId, Push } from "@/game/sim/city";
import { idleControls } from "@/game/sim/vehicle";
import { goTo, run, start } from "./roaming";

export const trafficTests = (ids: CityId[]) =>
  describe.each(ids)("roaming %s", (id) => {
    it("keeps traffic moving, on the road and out of the walls", () => {
      const w = start(id);
      const p: Push = { over: 0, nx: 0, nz: 0 };
      run(w, 40, idleControls);
      let moving = 0;
      let off = 0;
      const cars = w.entities.filter((e) => e.kind === "traffic" && e.active);
      expect(cars.length).toBeGreaterThan(12);
      const was = cars.map((e) => [e.vehicle.x, e.vehicle.z]);
      run(w, 6, idleControls);
      cars.forEach((e, i) => {
        if (Math.hypot(e.vehicle.x - was[i][0], e.vehicle.z - was[i][1]) > 5) moving++;
        if (w.city.kerbAt(e.vehicle.x, e.vehicle.z) > 1.5) off++;
        expect(w.city.push(e.vehicle.x, e.vehicle.z, 0.4, p).over).toBeLessThan(0.5);
      });
      expect(moving / cars.length).toBeGreaterThan(0.6);
      expect(off).toBeLessThan(3);
    });

    it("can be crossed by road, and marks what is passed", () => {
      const w = start(id);
      const card = w.roam.markers.filter((m) => m.kind === "card").sort((a, b) => Math.hypot(a.x - w.player!.vehicle.x, a.z - w.player!.vehicle.z) - Math.hypot(b.x - w.player!.vehicle.x, b.z - w.player!.vehicle.z))[2];
      const seen = goTo(w, card.x, card.z);
      const found = run(w, 2, idleControls);
      expect([...seen, ...found].some((e) => e.type === "card")).toBe(true);
      expect(w.roam.cards).toBeGreaterThan(0);
    });
  });
