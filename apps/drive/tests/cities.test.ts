import { describe, expect, it } from "vitest";
import { CITIES } from "@/game/content/cities";
import { getCity, type Push } from "@/game/sim/city";
import { getTrack } from "@/game/sim/track";

describe.each(CITIES.map((c) => c.id))("%s", (id) => {
  const city = getCity(id);
  const { net, def } = city;

  it("has a street network you can always drive on from", () => {
    expect(net.chains.length).toBeGreaterThan(80);
    for (const n of net.nodes) expect(n.chains.length + net.chains.filter((c) => c.a === c.b && n.chains.includes(c.id)).length).toBeGreaterThan(1);
    const seen = new Set([0]);
    const todo = [0];
    while (todo.length) for (const c of net.nodes[todo.pop()!].chains) for (const n of [net.chains[c].a, net.chains[c].b]) if (!seen.has(n)) { seen.add(n); todo.push(n); }
    expect(seen.size).toBe(net.nodes.length);
  });

  it("keeps every street clear of walls and water", () => {
    const p: Push = { over: 0, nx: 0, nz: 0 };
    for (const c of net.chains) {
      for (let s = 0; s <= c.length; s += 4) {
        const q = c.at(s);
        expect(city.push(q.x, q.z, Math.min(3.4, c.hw - 1.5), p).over, `street ${c.id} at ${Math.round(q.x)},${Math.round(q.z)}`).toBeLessThanOrEqual(0);
      }
    }
  });

  it("keeps the circuit clear from wall to wall", () => {
    const t = getTrack(id);
    const p: Push = { over: 0, nx: 0, nz: 0 };
    for (let s = 0; s < t.length; s += 6) for (const lat of [-9, 0, 9]) {
      const q = t.pointAt(s, lat);
      expect(city.push(q.x, q.z, 0.8, p).over, `${Math.round(q.x)},${Math.round(q.z)}`).toBeLessThanOrEqual(0);
    }
    expect(getTrack(id, true).land).toBe(city);
  });

  it("pushes cars out of buildings and water, never further in", () => {
    const p: Push = { over: 0, nx: 0, nz: 0 };
    for (const h of city.houses.filter((_, i) => i % 40 === 0)) {
      if (Math.max(Math.abs(h.x), Math.abs(h.z)) > def.size - 30) continue;
      const x = h.x + Math.sin(h.angle) * (h.d / 2 - 0.5);
      const z = h.z + Math.cos(h.angle) * (h.d / 2 - 0.5);
      expect(city.push(x, z, 1, p).over).toBeGreaterThan(0);
    }
    for (let z = -def.size + 20; z < def.size; z += 60) for (let x = -def.size + 20; x < def.size; x += 60) {
      if (city.shutAt(x, z) < 3 || city.shutAt(x, z) > 20) continue; // no car gets further in
      city.push(x, z, 1, p);
      expect(p.over).toBeGreaterThan(0);
      expect(Math.hypot(p.nx, p.nz)).toBeCloseTo(1, 3);
    }
  });

  it("finds the way between far corners", () => {
    const a = net.nodes[0];
    for (const b of net.nodes.filter((_, i) => i % 17 === 5)) {
      const r = net.route(a.x, a.z, b.x, b.z);
      const end = r[r.length - 1];
      expect(Math.hypot(end[0] - b.x, end[1] - b.z)).toBeLessThan(2);
      for (let i = 1; i < r.length; i++) expect(Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1])).toBeLessThan(16);
    }
  });

  it("has streets no steeper than a car can climb", () => {
    for (const c of net.chains) for (let s = 3; s < c.length; s += 9) {
      const q = c.at(s);
      expect(Math.abs(city.slopeAt(q.x, q.z, q.heading))).toBeLessThan(0.42);
    }
  });
});
