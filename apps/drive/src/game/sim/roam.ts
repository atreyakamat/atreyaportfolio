import { bodyInfo, type VehicleSpec } from "../content/cars";
import { Driver } from "./ai";
import type { City, Ride } from "./city";
import { Damage } from "./damage";
import { clamp, makeRng, wrapAngle } from "./math";
import { slice, type Chain } from "./network";
import { Path } from "./path";
import { BUST_TIME, CLASS_PACE, copSpec, PACE, TAKEDOWN_CASH } from "./pursuit";
import { idleControls, type Controls, type Impact } from "./vehicle";
import { TRAFFIC_SPEC, World, type Entity, type PursuitInfo, type WorldOptions } from "./world";

export type Gate = "race" | "trial" | "pursuit" | "job";
export interface Marker {
  id: string;
  kind: Gate | "card" | "camera" | "sight" | "goal";
  name: string;
  x: number;
  z: number;
  y: number;
  heading: number;
  /** Which one, for things that are counted. */
  n: number;
}
export interface Job {
  name: string;
  x: number;
  z: number;
  y: number;
  /** Seconds left. */
  left: number;
  /** Pay on arrival, before the bonus for time in hand. */
  pay: number;
  done: boolean;
}
export interface RoamInfo {
  city: City;
  /** Everything worth driving to. Cards already found are left out. */
  markers: Marker[];
  job: Job | null;
  /** Where the route leads, picked on the map. */
  goal: { x: number; z: number; name: string } | null;
  route: [x: number, z: number][];
  /** The gate the car is standing in. */
  at: Marker | null;
  quarter: string;
  cards: number;
}

export const CARDS = 12;
export const CAMERAS = 5;
/** Speed for one, two and three stars, km/h. */
export const STARS = [110, 150, 190];
export const starsFor = (kmh: number) => STARS.filter((s) => kmh >= s).length;
const CARGO = ["Fresh bread", "Wedding cake", "Spare gearbox", "Old records", "Flowers", "Night mail", "A nervous cat", "Theatre masks", "Ice, quickly", "Repaired clock"];
const RING = 8;

const RIDES: Record<Ride, Partial<VehicleSpec>> = {
  saloon: {},
  van: { length: 5.1, width: 1.95, mass: 1900 },
  cab: { length: 4.6, mass: 1650 },
  boxcab: { length: 4.5 },
  bus: { length: 9.4, width: 2.5, mass: 7000, accel: 3.4, brake: 13 },
  tram: { length: 9, width: 2.4, mass: 8000, accel: 3, brake: 11 },
  rickshaw: { length: 2.9, width: 1.4, mass: 480, topSpeed: 17 },
  scooter: { length: 2, width: 0.8, mass: 230 },
};

interface Mind {
  path: Path;
  /** The street it will be on at the end of its path, and which way. */
  chain: Chain;
  forward: boolean;
  wait: number;
}
interface Officer extends Mind {
  entity: Entity;
  health: number;
  /** Seconds a wreck stays on the road. 0 while driving. */
  down: number;
  plan: number;
  credit: number;
}

/** Steps between looking for a clear line, spread over cars. */
const SPREAD = 24;

/**
 * Free driving in an open city: two-way traffic that follows the streets,
 * police who notice speeding, and things to find and do.
 */
export class RoamWorld extends World {
  readonly city: City;
  readonly roam: RoamInfo;
  private readonly minds = new Map<Entity, Mind>();
  private readonly officers: Officer[] = [];
  private readonly info: PursuitInfo = { state: "patrol", heat: 1, bust: 0, evade: 0, left: Infinity, takedowns: 0, time: 0, cops: 0, strips: [] };
  private readonly cls: number;
  private readonly seen: Set<string>;
  private tickNo = 0;
  private spawnIn = 0;
  private rest = 0;
  private lastCamera = -1;
  private routeIn = 0;

  constructor(opts: WorldOptions) {
    super({ ...opts, mode: "drive", traffic: false });
    const city = this.track.land!;
    this.city = city;
    const me = this.player!;
    me.vehicle.free = city;
    this.cls = CLASS_PACE[me.build ? bodyInfo(me.build.body).cls : "C"];
    const spot = opts.spot && city.push(opts.spot.x, opts.spot.z, 1.6, { over: 0, nx: 0, nz: 0 }).over <= 0 ? opts.spot : null;
    const start = spot ?? this.track.pointAt(this.track.startS - 30, city.def.drive === "left" ? -3 : 3);
    me.vehicle.drop(start.x, start.z, start.heading);
    this.seen = new Set(opts.sights);
    const markers = placeMarkers(city);
    const found = new Set(opts.found);
    this.roam = {
      city, job: null, goal: null, route: [], at: null, quarter: "", cards: found.size,
      markers: markers.filter((m) => m.kind !== "card" || !found.has(m.n)),
    };
    if (opts.traffic) {
      const total = 20;
      for (let i = 0; i < total; i++) this.addRide(i);
    }
    for (let i = 0; i < 2; i++) this.addOfficer(true);
  }

  // --- Traffic ---------------------------------------------------------------
  private addRide(i: number) {
    const list = this.city.def.rides;
    let k = ((i * 0.618) % 1) * list.reduce((a, [, n]) => a + n, 0);
    const ride = (list.find(([, n]) => (k -= n) < 0) ?? list[0])[0];
    const e = this.add("traffic", "Traffic", { ...TRAFFIC_SPEC, ...RIDES[ride] }, null, new Driver(this.rng));
    e.ride = ride;
    e.vehicle.free = this.city;
    this.settle(e, 60, 260);
  }

  /** Put a car on a street some way from the player, heading along it. */
  private settle(e: Entity, near: number, far: number): boolean {
    const me = this.player!.vehicle;
    const { chains } = this.city.net;
    for (let k = 0; k < 40; k++) {
      const c = chains[Math.floor(this.rng() * chains.length)];
      if (c.length < 40) continue;
      const s = 14 + this.rng() * (c.length - 28);
      const p = c.at(s);
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      if (d < near || d > far) continue;
      // Not where the player is looking, unless it is far off.
      const ahead = (p.x - me.x) * Math.sin(me.heading) + (p.z - me.z) * Math.cos(me.heading);
      if (this.time > 1 && ahead > d * 0.4 && d < 190) continue;
      if (this.entities.some((o) => o !== e && o.active && Math.hypot(o.vehicle.x - p.x, o.vehicle.z - p.z) < 16)) continue;
      const forward = this.rng() < 0.5;
      const lane = this.lane(c);
      const mind: Mind = { path: new Path(slice(c, forward ? s : s, forward ? c.length : 0), lane), chain: c, forward, wait: 0 };
      this.minds.set(e, mind);
      this.onward(mind);
      const h = p.heading + (forward ? 0 : Math.PI);
      e.vehicle.drop(p.x - Math.cos(h) * lane, p.z + Math.sin(h) * lane, h);
      e.cruise = Math.min(e.vehicle.spec.topSpeed, 10 + this.rng() * 4 + (c.hw > 6 ? 3.5 : 0));
      e.vehicle.vx = Math.sin(h) * e.cruise;
      e.vehicle.vz = Math.cos(h) * e.cruise;
      e.active = true;
      e.passed = false;
      return true;
    }
    e.active = false;
    return false;
  }

  /** Metres right of the centre line. Left is negative. */
  private lane(c: Chain) {
    return (this.city.def.drive === "left" ? -1 : 1) * (c.hw > 7.5 ? 3.6 : Math.max(1.7, c.hw * 0.46));
  }

  /** Pick the next street at the junction ahead. */
  private onward(m: Mind) {
    const { net } = this.city;
    while (m.path.left < 130) {
      const node = net.nodes[m.forward ? m.chain.b : m.chain.a];
      const others = node.chains.filter((id) => id !== m.chain.id);
      const c = net.chains[others.length ? others[Math.floor(this.rng() * others.length)] : m.chain.id];
      const from = net.nodes[c.a] === node;
      m.path.extend(slice(c, from ? 0 : c.length, from ? c.length : 0), this.lane(c));
      m.chain = c;
      m.forward = from;
    }
    m.path.trim();
  }

  private driveRide(e: Entity, dt: number): Controls {
    const m = this.minds.get(e)!;
    const car = e.vehicle;
    this.onward(m);
    const to = m.path.follow(car, 5);
    let limit = Math.min(e.cruise, to.limit);
    const sin = Math.sin(car.heading);
    const cos = Math.cos(car.heading);
    for (const o of this.entities) {
      if (o === e || !o.active) continue;
      const dx = o.vehicle.x - car.x;
      const dz = o.vehicle.z - car.z;
      const ahead = dx * sin + dz * cos;
      const room = (car.spec.length + o.vehicle.spec.length) / 2;
      if (ahead < 0 || ahead > room + 5 + car.speed * 0.9) continue;
      if (Math.abs(dx * cos - dz * sin) > 1.2 + (car.spec.width + o.vehicle.spec.width) / 4) continue;
      const pace = Math.max(0, o.vehicle.vx * sin + o.vehicle.vz * cos);
      limit = Math.min(limit, ahead < room + 2.2 ? 0 : pace + (ahead - room - 2.2) * 0.5);
    }
    // Someone has to go first when everyone is being polite.
    m.wait = limit < 1 ? m.wait + dt : Math.max(0, m.wait - dt * 0.5);
    if (m.wait > 3.5 + (e.id % 5)) limit = 4;
    return e.driver!.steerTo(car, to.x, to.z, limit, dt);
  }

  protected override recycleTraffic() {
    const me = this.player!.vehicle;
    const e = this.entities[this.tickNo % this.entities.length];
    if (e.kind !== "traffic") return;
    const d = Math.hypot(e.vehicle.x - me.x, e.vehicle.z - me.z);
    const m = this.minds.get(e);
    if (!e.active || d > 330 || (d > 120 && m && m.wait > 14)) this.settle(e, 130, 300);
  }

  // --- Police ------------------------------------------------------------------
  private addOfficer(patrol: boolean) {
    const e = this.add("cop", "Police", copSpec(1, false, PACE[this.difficulty], this.cls), null, new Driver(this.rng));
    e.vehicle.free = this.city;
    e.cruise = 1;
    const c = this.city.net.chains[0];
    const o: Officer = { entity: e, path: new Path([[0, 0], [1, 0]]), chain: c, forward: true, wait: 0, health: 1, down: 0, plan: 0, credit: 0 };
    this.officers.push(o);
    this.post(o, patrol);
    return o;
  }

  private post(o: Officer, patrol: boolean) {
    const e = o.entity;
    if (!this.settle(e, patrol ? 120 : 95, patrol ? 320 : 190)) return;
    const m = this.minds.get(e)!;
    Object.assign(o, m, { health: 1, down: 0, plan: 0, credit: 0 });
    e.vehicle.gripScale = 1;
    e.vehicle.spec = copSpec(this.info.heat, false, PACE[this.difficulty], this.cls);
    if (e.damage) e.damage = new Damage();
    e.cruise = 1;
  }

  private chase(o: Officer, dt: number): Controls {
    const car = o.entity.vehicle;
    const driver = o.entity.driver!;
    const me = this.player!.vehicle;
    const dx = me.x - car.x;
    const dz = me.z - car.z;
    const d = Math.hypot(dx, dz);
    const heat = this.info.heat;
    car.power = 1 + clamp((d - 40) / 300, 0, 1) * (0.05 + heat * 0.02);
    if ((this.tickNo + o.entity.id * 7) % SPREAD === 0 || o.plan === 0) {
      const straight = d < 80 && this.city.clear(car.x, car.z, me.x, me.z);
      // 1 heads straight there, 2 goes by road.
      if (straight) o.plan = 1;
      else if (o.plan !== 2 || (this.tickNo + o.entity.id * 7) % (SPREAD * 4) === 0) {
        o.plan = 2;
        const lead = clamp(d / 60, 0, 1.2);
        const pts = this.city.net.route(car.x, car.z, me.x + me.vx * lead, me.z + me.vz * lead);
        o.path = new Path([[car.x, car.z], ...pts]);
      }
    }
    if (o.plan === 1) {
      const lead = clamp(d / 40, 0.1, 0.7);
      const slow = me.speed < 6;
      const x = me.x + (slow ? 0 : me.vx * lead);
      const z = me.z + (slow ? 0 : me.vz * lead);
      const turn = Math.abs(wrapAngle(Math.atan2(x - car.x, z - car.z) - car.heading));
      const pace = slow ? (d < 8 ? 2 : 6 + d * 0.5) : me.speed + 2 + heat + d * 0.35;
      return driver.steerTo(car, x, z, turn > 0.6 ? Math.min(pace, 13) : pace, dt);
    }
    const to = o.path.follow(car, car.spec.grip * 0.75);
    return driver.steerTo(car, to.x, to.z, to.limit, dt);
  }

  private police(dt: number) {
    const info = this.info;
    const me = this.player!.vehicle;
    this.rest = Math.max(0, this.rest - dt);
    let nearest = Infinity;
    let touching = false;
    let out = 0;
    for (const o of this.officers) {
      const e = o.entity;
      if (!e.active) continue;
      const d = Math.hypot(e.vehicle.x - me.x, e.vehicle.z - me.z);
      o.credit = Math.max(0, o.credit - dt);
      if (o.down > 0) {
        o.down -= dt;
        e.vehicle.gripScale = 0.35;
        if (o.down <= 0) e.active = false;
        continue;
      }
      if (info.state === "patrol") {
        // Speeding past the police, in plain sight, starts it.
        if (this.rest <= 0 && d < 42 && me.speed > 31 && this.tickNo % 12 === 0 && this.city.clear(e.vehicle.x, e.vehicle.z, me.x, me.z)) this.begin();
        else if (d > 380) this.post(o, true);
        continue;
      }
      if (d > 420) {
        e.active = false;
        continue;
      }
      out++;
      nearest = Math.min(nearest, d);
      if (d < 9) touching = true;
    }
    if (info.state === "patrol") {
      this.pursuit = null;
      if (this.tickNo % 240 === 0) for (const o of this.officers.slice(0, 2)) if (!o.entity.active) this.post(o, true);
      return;
    }
    info.cops = out;
    info.time += dt;
    const level = Math.min(5, 1 + Math.floor(info.time / 26 + info.takedowns * 0.35));
    if (level > info.heat) {
      info.heat = level;
      for (const o of this.officers) o.entity.vehicle.spec = copSpec(level, false, PACE[this.difficulty], this.cls);
      this.events.push({ type: "heat", level });
    }
    // --- Out of sight ---
    if (nearest > 105) {
      if (info.state === "chase") {
        info.state = "hiding";
        this.events.push({ type: "lostThem" });
      }
      info.evade += dt / (6 + info.heat * 1.2);
      if (info.evade >= 1) return this.end(true);
    } else {
      info.evade = Math.max(0, info.evade - dt * 0.5);
      if (nearest < 85) info.state = "chase";
    }
    // --- Boxed in ---
    const boxed = me.speed < 7 && touching;
    info.bust = clamp(info.bust + (boxed ? dt / (BUST_TIME[this.difficulty] * 1.3) : -dt / 1.6), 0, 1);
    if (info.bust >= 1) return this.end(false);
    // --- More of them ---
    this.spawnIn -= dt;
    if (this.spawnIn <= 0 && out < 1 + info.heat && info.evade < 0.4) {
      this.spawnIn = 8 - info.heat;
      const idle = this.officers.find((o) => !o.entity.active) ?? (this.officers.length < 6 ? this.addOfficer(false) : null);
      if (idle && !idle.entity.active) this.post(idle, false);
    }
  }

  private begin() {
    Object.assign(this.info, { state: "chase", heat: 1, bust: 0, evade: 0, time: 0, takedowns: 0 });
    this.pursuit = this.info;
    this.spawnIn = 2;
    for (const o of this.officers) o.plan = 0;
    this.events.push({ type: "chase" });
  }

  private end(away: boolean) {
    const info = this.info;
    if (away) {
      this.events.push({ type: "escaped" }, { type: "bounty", cash: Math.round((120 + info.time * 5) * info.heat + info.takedowns * 100) });
    } else {
      this.events.push({ type: "busted" }, { type: "fine", cash: 250 });
      this.player!.vehicle.vx = this.player!.vehicle.vz = 0;
      this.roam.job = null;
    }
    info.state = "patrol";
    this.pursuit = null;
    this.rest = 9;
    // They go back to their rounds, from wherever they are.
    this.officers.forEach((o, i) => {
      if (i > 1 && Math.hypot(o.entity.vehicle.x - this.player!.vehicle.x, o.entity.vehicle.z - this.player!.vehicle.z) > 60) o.entity.active = false;
      else if (o.entity.active) this.rejoin(o);
    });
  }

  private rejoin(o: Officer) {
    const v = o.entity.vehicle;
    const { chain, s } = this.city.locate(v.x, v.z);
    const forward = Math.cos(chain.at(s).heading - v.heading) > 0;
    o.chain = chain;
    o.forward = forward;
    o.path = new Path([[v.x, v.z], ...slice(chain, s, forward ? chain.length : 0)], this.lane(chain));
  }

  private patrol(o: Officer, dt: number) {
    this.onward(o);
    const to = o.path.follow(o.entity.vehicle, 6);
    let limit = Math.min(13, to.limit);
    const v = o.entity.vehicle;
    for (const e of this.entities) {
      if (e === o.entity || !e.active) continue;
      const dx = e.vehicle.x - v.x;
      const dz = e.vehicle.z - v.z;
      const ahead = dx * Math.sin(v.heading) + dz * Math.cos(v.heading);
      if (ahead > 0 && ahead < 10 && Math.abs(dx * Math.cos(v.heading) - dz * Math.sin(v.heading)) < 2) limit = Math.min(limit, Math.max(0, ahead - 6));
    }
    o.wait = limit < 1 ? o.wait + dt : 0;
    if (o.wait > 4) limit = 5;
    return o.entity.driver!.steerTo(v, to.x, to.z, limit, dt);
  }

  protected override controlsFor(e: Entity, player: Controls, dt: number, locked: boolean): Controls {
    if (e.kind === "player") return this.rest > 6.5 && this.info.bust >= 1 ? { ...idleControls(), handbrake: true } : player;
    if (e.kind === "traffic") return this.driveRide(e, dt);
    const o = this.officers.find((c) => c.entity === e);
    if (!o || o.down > 0) return idleControls();
    void locked;
    return this.info.state === "patrol" ? this.patrol(o, dt) : this.chase(o, dt);
  }

  protected override onCrash(a: Entity, b: Entity, hit: Impact) {
    for (const [e, other] of [[a, b], [b, a]]) {
      if (e.kind !== "cop" || hit.force < 5) continue;
      const o = this.officers.find((c) => c.entity === e);
      if (!o || o.down > 0) continue;
      if (other.kind === "player" && this.info.state === "patrol" && this.rest <= 0) this.begin();
      if (other.kind === "player") o.credit = 3;
      o.health -= (hit.force / 36) * (other.kind === "player" ? 1 : 0.2);
      if (o.health > 0) continue;
      o.down = 5;
      e.vehicle.yawRate += (this.rng() - 0.5) * 6;
      if (this.info.state === "patrol" || o.credit <= 0) continue;
      this.info.takedowns++;
      this.events.push({ type: "takedown", id: e.id, cash: TAKEDOWN_CASH });
      this.events.push({ type: "bounty", cash: TAKEDOWN_CASH });
    }
  }

  // --- Things to do --------------------------------------------------------------
  protected override advance(e: Entity) {
    void e;
  }

  protected override modeRules(dt: number) {
    this.tickNo++;
    this.police(dt);
    const r = this.roam;
    const car = this.player!.vehicle;
    r.at = null;
    for (let i = r.markers.length - 1; i >= 0; i--) {
      const m = r.markers[i];
      const d = Math.hypot(m.x - car.x, m.z - car.z);
      if (m.kind === "card" && d < 4.5) {
        r.markers.splice(i, 1);
        r.cards++;
        this.events.push({ type: "card", id: m.n });
      } else if (m.kind === "camera") {
        if (d < 12 && this.lastCamera !== m.n) {
          this.lastCamera = m.n;
          const kmh = Math.round(car.speed * 3.6);
          if (kmh >= STARS[0]) this.events.push({ type: "camera", id: m.n, speed: kmh });
        } else if (d > 60 && this.lastCamera === m.n) this.lastCamera = -1;
      } else if (m.kind === "sight") {
        if (d < m.n && !this.seen.has(m.id)) {
          this.seen.add(m.id);
          this.events.push({ type: "sight", id: m.id, name: m.name });
        }
      } else if (d < RING && !r.job && !this.pursuit) r.at = m;
    }
    if (r.job) {
      const j = r.job;
      j.left -= dt;
      if (Math.hypot(j.x - car.x, j.z - car.z) < RING + 1) {
        const cash = Math.round(j.pay + Math.max(0, j.left) * 14);
        r.job = null;
        this.events.push({ type: "job", state: "done", name: j.name, cash });
      } else if (j.left <= 0) {
        r.job = null;
        this.events.push({ type: "job", state: "late", name: j.name, cash: 0 });
      }
    }
    if (this.tickNo % 60 === 0) {
      const q = this.city.quarterAt(car.x, car.z).name;
      if (q !== r.quarter) {
        if (r.quarter) this.events.push({ type: "quarter", name: q });
        r.quarter = q;
      }
    }
    // --- The route on the map ---
    this.routeIn -= dt;
    const goal = r.job ?? r.goal;
    if (!goal) r.route = [];
    else if (this.routeIn <= 0) {
      this.routeIn = 0.5;
      r.route = this.city.net.route(car.x, car.z, goal.x, goal.z);
      if (!r.job && Math.hypot(goal.x - car.x, goal.z - car.z) < 18) r.goal = null;
    }
    this.nearMiss();
  }

  private nearMiss() {
    const car = this.player!.vehicle;
    if (car.speed < 18) return;
    for (const e of this.entities) {
      if (e.kind !== "traffic" || !e.active) continue;
      const dx = e.vehicle.x - car.x;
      const dz = e.vehicle.z - car.z;
      const ahead = dx * Math.sin(car.heading) + dz * Math.cos(car.heading);
      if (ahead > 6 || Math.abs(ahead) > 14) e.passed = false;
      else if (!e.passed && ahead < 0) {
        e.passed = true;
        const gap = Math.abs(dx * Math.cos(car.heading) - dz * Math.sin(car.heading)) - e.vehicle.spec.width / 2;
        if (gap > 2 || car.hitTimer < 0.5) continue;
        this.nearMisses++;
        car.nitro = Math.min(1, car.nitro + 0.09);
        this.events.push({ type: "nearMiss" });
      }
    }
  }

  /** The "use" button. */
  use() {
    const m = this.roam.at;
    if (!m) return;
    if (m.kind === "job") this.startJob(m);
    else if (m.kind === "race" || m.kind === "trial" || m.kind === "pursuit") this.events.push({ type: "enter", mode: m.kind });
  }

  private startJob(from: Marker) {
    const { net } = this.city;
    for (let k = 0; k < 60; k++) {
      const c = net.chains[Math.floor(this.rng() * net.chains.length)];
      const p = c.at(c.length / 2);
      const d = Math.hypot(p.x - from.x, p.z - from.z);
      if (d < 420 || d > 1000) continue;
      const pts = net.route(from.x, from.z, p.x, p.z);
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (len > 1800) continue;
      const pace = { easy: 15, normal: 17.5, hard: 21 }[this.difficulty];
      const name = CARGO[Math.floor(this.rng() * CARGO.length)];
      this.roam.job = { name, x: p.x, z: p.z, y: this.city.heightAt(p.x, p.z), left: 10 + len / pace, pay: Math.round((180 + len * 0.42) / 10) * 10, done: false };
      this.routeIn = 0;
      this.events.push({ type: "job", state: "start", name, cash: this.roam.job.pay });
      return;
    }
  }

  /** Jump to a place that has already been visited. */
  travel(x: number, z: number) {
    if (this.pursuit || this.roam.job) return false;
    const at = this.city.locate(x, z);
    const p = at.chain.at(clamp(at.s, 6, at.chain.length - 6));
    this.player!.vehicle.drop(p.x, p.z, p.heading);
    this.roam.goal = null;
    return true;
  }

  setGoal(goal: RoamInfo["goal"]) {
    this.roam.goal = goal;
    this.routeIn = 0;
  }
}

/** Fixed for each city, so found things stay found. */
export function placeMarkers(city: City): Marker[] {
  const { def, net } = city;
  const rng = makeRng(def.seed * 7 + 5);
  const out: Marker[] = [];
  const add = (kind: Marker["kind"], name: string, x: number, z: number, heading: number, n: number, id = `${kind}${n}`) => out.push({ id, kind, name, x, z, y: city.heightAt(x, z), heading, n });
  const far = (x: number, z: number, gap: number, kinds: Marker["kind"][]) => out.every((m) => !kinds.includes(m.kind) || Math.hypot(m.x - x, m.z - z) > gap);
  // Races start from three places round the circuit.
  const { xs, zs } = city.loop;
  for (const [i, [kind, name]] of ([["race", "Street race"], ["trial", "Time trial"], ["pursuit", "Police chase"]] as const).entries()) {
    const k = Math.floor((xs.length * (i * 2 + 1)) / 6);
    add(kind, name, xs[k], zs[k], Math.atan2(xs[k + 1] - xs[k], zs[k + 1] - zs[k]), i);
  }
  const streets = net.chains.filter((c) => c.length > 50);
  const place = (kind: Marker["kind"], name: string, count: number, gap: number, ok: (c: Chain) => boolean) => {
    for (let n = 0, tries = 0; n < count; tries++) {
      const c = streets[Math.floor(rng() * streets.length)];
      if (!ok(c) && tries < 3000) continue;
      const p = c.at(c.length * (0.3 + rng() * 0.4));
      if (!far(p.x, p.z, gap * Math.max(0.2, 1 - tries / 4000), kind === "card" ? ["card"] : ["job", "camera", "race", "trial", "pursuit"])) continue;
      add(kind, name, p.x, p.z, p.heading, n++);
    }
  };
  place("job", "Delivery", 4, 320, (c) => c.rank === 2);
  place("camera", "Speed camera", CAMERAS, 240, (c) => c.rank < 2 && c.length > 80);
  place("card", "Postcard", CARDS, 260, () => true);
  // Close enough to be seen from the nearest street.
  for (const l of def.landmarks) add("sight", l.name, l.x, l.z, 0, Math.max(l.near ?? l.r + 26, Math.ceil(city.locate(l.x, l.z).dist) + 14), l.id);
  return out;
}
