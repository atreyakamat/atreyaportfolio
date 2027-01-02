import { bodyInfo, PLAIN, type CarClass, type VehicleSpec } from "../content/cars";
import { Driver } from "./ai";
import { Damage } from "./damage";
import { clamp } from "./math";
import { RoamWorld } from "./roam";
import { getTrack } from "./track";
import { idleControls, type Controls, type Impact } from "./vehicle";
import { World, type Entity, type PursuitInfo, type WorldOptions } from "./world";

type Role = "patrol" | "chase" | "block" | "wreck";

interface Cop {
  entity: Entity;
  role: Role;
  /** Which side of the player this car aims for. */
  slot: number;
  health: number;
  timer: number;
  fast: boolean;
  /** Seconds left in which a wreck counts as the player's work. */
  credit: number;
}

/** Cars on the road at each heat level. */
export const COPS_AT = [0, 2, 3, 4, 5, 6];
export const TAKEDOWN_CASH = 180;
const SLOTS = [0, -2.6, 2.6, -1.2, 1.2, 0];

export const PACE = { easy: 0.92, normal: 0.955, hard: 1.03 } as const;
export const BUST_TIME = { easy: 3, normal: 2.3, hard: 1.8 } as const;

/** Police cars are picked to suit what they are chasing. */
export const CLASS_PACE: Record<CarClass, number> = { D: 0.94, C: 1, B: 1.05, A: 1.11, S: 1.19 };

export const copSpec = (heat: number, fast: boolean, pace: number, cls: number): VehicleSpec => ({
  topSpeed: ((fast ? 62 : 55.5) + heat * 1.1) * pace * cls,
  accel: (15 + heat * 0.5) * cls,
  brake: 27 * cls,
  grip: (20 + heat * 0.6) * cls,
  driftGrip: 2.4,
  turnIn: 7,
  nitroTime: 1,
  nitroPower: 0,
  mass: fast ? 1350 : 1650,
  length: fast ? 4.45 : 4.75,
  width: 1.95,
  ...PLAIN,
});

/**
 * Police mode. Heat climbs from 1 to 5 the longer the chase lasts and the more
 * police cars are wrecked. Stop next to a police car and you are busted. Get
 * out of sight for long enough and you escape, which pays more at high heat.
 */
export class PursuitWorld extends World {
  readonly pursuit: PursuitInfo = {
    state: "patrol",
    heat: 1,
    bust: 0,
    evade: 0,
    left: Infinity,
    takedowns: 0,
    time: 0,
    cops: 0,
    strips: [],
  };
  readonly cops: Cop[] = [];
  private readonly cls: number;
  private heatRaw = 1;
  private nextSpawn = 0;
  private nextBlock = 14;
  private spiked = 0;
  private stripId = 0;

  constructor(opts: WorldOptions) {
    super({ ...opts, mode: "pursuit" });
    const p = this.player!;
    this.cls = CLASS_PACE[p.build ? bodyInfo(p.build.body).cls : "C"];
    if (opts.heat) {
      this.pursuit.heat = opts.heat;
      this.heatRaw = opts.heat;
    }
    if (opts.hold) this.pursuit.left = opts.hold;
    this.spawn("patrol", this.track.wrapS(p.vehicle.road.s + 170), 6.2, false);
  }

  private spawn(role: Role, s: number, lateral: number, fast: boolean) {
    let cop = this.cops.find((c) => !c.entity.active && c.fast === fast);
    if (!cop) {
      const e = this.add("cop", "Police", copSpec(1, fast, PACE[this.difficulty], this.cls), null, new Driver(this.rng));
      // The renderer reads this to pick the faster body.
      e.cruise = fast ? 2 : 1;
      cop = { entity: e, role, slot: 0, health: 1, timer: 0, fast, credit: 0 };
      this.cops.push(cop);
    }
    const v = cop.entity.vehicle;
    v.spec = copSpec(this.pursuit.heat, fast, PACE[this.difficulty], this.cls);
    v.place(s, lateral);
    v.health = 1;
    v.power = 1;
    // A car that joins later is a different car.
    if (cop.entity.damage) cop.entity.damage = new Damage();
    cop.entity.active = true;
    cop.role = role;
    cop.health = fast ? 1.15 : 1;
    cop.timer = 0;
    cop.slot = SLOTS[this.cops.indexOf(cop) % SLOTS.length];
    return cop;
  }

  private live() {
    return this.cops.filter((c) => c.entity.active && c.role !== "wreck");
  }

  protected override controlsFor(e: Entity, player: Controls, dt: number, locked: boolean): Controls {
    if (e.kind === "player" && locked) {
      // Caught: brakes on. Away clean: let the autopilot cruise home.
      if (this.pursuit.state === "busted") return { ...idleControls(), brake: e.vehicle.forward > 0.6 ? 1 : 0 };
    }
    if (e.kind !== "cop") return super.controlsFor(e, player, dt, locked);
    const cop = this.cops.find((c) => c.entity === e)!;
    return this.drive(cop, dt);
  }

  private drive(cop: Cop, dt: number): Controls {
    const e = cop.entity;
    const car = e.vehicle;
    const driver = e.driver!;
    const target = this.player!.vehicle;
    if (cop.role === "wreck" || cop.role === "block") return idleControls();
    if (cop.role === "patrol") return driver.cruise(car, this.track, 6.2, 15, this.entities, dt);
    if (this.phase === "over") {
      const c = idleControls();
      if (car.forward > 1) c.brake = 0.8;
      return c;
    }

    const gap = this.track.deltaS(car.road.s, target.road.s); // + means player is ahead
    const heat = this.pursuit.heat;
    if (gap > 26) {
      // Close in along the fast line, a little quicker the further back.
      car.power = 1 + clamp((gap - 26) / 260, 0, 1) * (0.05 + heat * 0.012);
      driver.skill = 0.86 + heat * 0.03;
      return driver.race(car, this.track, this.entities, dt, false);
    }
    car.power = 1.04;
    if (gap < -34) {
      // Overshot. Turn round if the player has stopped or gone back.
      if (target.forward * Math.cos(target.heading - target.road.heading) < 8) {
        const p = this.track.pointAt(car.road.s - 16, clamp(target.road.lateral, -6, 6));
        return driver.steerTo(car, p.x, p.z, 22, dt);
      }
      const p = this.track.pointAt(car.road.s + 20, clamp(target.road.lateral, -7, 7));
      return driver.steerTo(car, p.x, p.z, Math.max(9, target.speed * 0.6), dt);
    }
    if (gap < -5) {
      // Ahead of the player: drift across their path and slow down.
      const p = this.track.pointAt(car.road.s + 12 + car.speed * 0.3, clamp(target.road.lateral, -7.4, 7.4));
      const safe = Driver.safeSpeed(this.track, car, 0.95);
      return driver.steerTo(car, p.x, p.z, Math.min(safe, target.speed * (0.9 - heat * 0.02)), dt);
    }
    // Close: aim where the player is about to be, then lean on them.
    const lead = clamp(Math.abs(gap) / 28, 0.12, 0.6);
    const lateral = clamp(cop.slot * clamp(gap / 14, 0, 1) + target.road.lateral, -7.8, 7.8);
    const ahead = this.track.pointAt(target.road.s + target.speed * lead + 2, lateral);
    const slow = target.speed < 6;
    const x = slow ? target.x : ahead.x;
    const z = slow ? target.z : ahead.z;
    const push = slow ? (Math.abs(gap) < 7 ? 2 : 9) : 1.5 + heat * 0.9 + gap * 0.35;
    const safe = Driver.safeSpeed(this.track, car, 1.05);
    return driver.steerTo(car, x, z, Math.min(safe, target.speed + push), dt);
  }

  protected override onCrash(a: Entity, b: Entity, hit: Impact) {
    for (const [e, other] of [
      [a, b],
      [b, a],
    ]) {
      if (e.kind !== "cop") continue;
      const cop = this.cops.find((c) => c.entity === e);
      if (!cop || cop.role === "wreck") continue;
      if (other.kind === "player" && this.pursuit.state === "patrol") this.begin();
      if (hit.force < 5) continue;
      // Hard hits hurt; police bumping each other counts for less.
      const scale = other.kind === "player" ? 1 : other.kind === "traffic" ? 0.35 : 0.08;
      const block = cop.role === "block" ? 2.2 : 1;
      cop.health -= (hit.force / 34) * scale * block;
      if (other.kind === "player") cop.credit = 3;
      if (cop.health <= 0) this.wreck(cop);
      else if (cop.role === "block") cop.role = "chase";
    }
  }

  private wreck(cop: Cop) {
    cop.role = "wreck";
    cop.timer = 5;
    cop.entity.vehicle.yawRate += (this.rng() - 0.5) * 6;
    if (this.phase === "over" || cop.credit <= 0) return;
    this.pursuit.takedowns++;
    this.heatRaw += 0.12;
    const p = this.player!.vehicle;
    p.nitro = Math.min(1, p.nitro + 0.25);
    this.events.push({ type: "takedown", id: cop.entity.id, cash: TAKEDOWN_CASH * this.pursuit.heat });
  }

  private begin() {
    if (this.pursuit.state !== "patrol") return;
    this.pursuit.state = "chase";
    this.nextSpawn = 0;
    for (const c of this.cops) if (c.role === "patrol") c.role = "chase";
    this.events.push({ type: "chase" });
  }

  protected override modeRules(dt: number) {
    if (this.phase === "over") return;
    const info = this.pursuit;
    const me = this.player!.vehicle;

    if (info.state === "patrol") {
      const seen = this.live().some((c) => Math.hypot(c.entity.vehicle.x - me.x, c.entity.vehicle.z - me.z) < 38);
      if ((seen && me.speed > 20) || this.time > 16) this.begin();
      return;
    }

    // --- Heat ---
    info.time += dt;
    info.left -= dt;
    if (info.left <= 0) {
      info.state = "escaped";
      this.phase = "over";
      this.events.push({ type: "escaped" });
      return;
    }
    if (info.state === "chase") this.heatRaw += dt / 24;
    this.heatRaw = Math.min(5.99, this.heatRaw);
    const level = Math.floor(this.heatRaw);
    if (level > info.heat) {
      info.heat = level;
      for (const c of this.live()) c.entity.vehicle.spec = copSpec(level, c.fast, PACE[this.difficulty], this.cls);
      this.events.push({ type: "heat", level });
    }

    // --- Who is close? ---
    let nearest = Infinity;
    let touching = false;
    let chasing = 0;
    for (const c of this.cops) {
      if (!c.entity.active) continue;
      const v = c.entity.vehicle;
      const gap = this.track.deltaS(v.road.s, me.road.s);
      c.credit = Math.max(0, c.credit - dt);
      if (c.role === "wreck") {
        c.timer -= dt;
        v.gripScale = 0.35;
        if (c.timer <= 0) {
          c.entity.active = false;
          v.gripScale = 1;
        }
        continue;
      }
      if (c.role === "block") {
        if (gap > 45) c.role = "chase";
        continue;
      }
      if (gap > 300 || gap < -260) {
        c.entity.active = false;
        continue;
      }
      chasing++;
      nearest = Math.min(nearest, Math.abs(gap));
      if (Math.abs(gap) < 14 && Math.hypot(v.x - me.x, v.z - me.z) < 9.5) touching = true;
    }
    info.cops = chasing;

    // --- Escape ---
    if (nearest > 115) {
      if (info.state === "chase") {
        info.state = "hiding";
        this.events.push({ type: "lostThem" });
      }
      info.evade += dt / (7 + info.heat * 1.4);
      if (info.evade >= 1) {
        info.state = "escaped";
        this.phase = "over";
        this.events.push({ type: "escaped" });
        return;
      }
    } else {
      info.evade = Math.max(0, info.evade - dt * 0.6);
      if (info.state === "hiding" && nearest < 95) info.state = "chase";
    }

    // --- Busted ---
    const boxed = me.speed < 8.5 && touching;
    info.bust = clamp(info.bust + (boxed ? dt / BUST_TIME[this.difficulty] : -dt / 1.6), 0, 1);
    if (info.bust >= 1) {
      info.state = "busted";
      this.phase = "over";
      this.events.push({ type: "busted" });
      return;
    }

    this.reinforce(dt, chasing);
    this.spikes(dt);
  }

  private reinforce(dt: number, chasing: number) {
    const info = this.pursuit;
    // They keep looking for a while after losing sight of you.
    if (info.state === "hiding" && info.evade > 0.45) return;
    const me = this.player!.vehicle;
    this.nextSpawn -= dt;
    if (this.nextSpawn <= 0 && chasing < COPS_AT[info.heat]) {
      const fast = info.heat >= 4 && this.rng() < 0.6;
      const behind = this.track.wrapS(me.road.s - 85 - this.rng() * 25);
      if (this.clear(behind)) {
        const c = this.spawn("chase", behind, (this.rng() - 0.5) * 10, fast);
        const v = c.entity.vehicle;
        const speed = Math.max(22, me.speed * 0.95);
        v.vx = Math.sin(v.heading) * speed;
        v.vz = Math.cos(v.heading) * speed;
        this.nextSpawn = (info.state === "hiding" ? 10 : 7.5) - info.heat;
      }
    }
    this.nextBlock -= dt;
    if (info.heat >= 3 && this.nextBlock <= 0 && me.speed > 18) {
      this.roadblock(this.track.wrapS(me.road.s + 270));
      this.nextBlock = 34 - info.heat * 3;
    }
  }

  private clear(s: number) {
    return !this.entities.some((e) => e.active && Math.abs(this.track.deltaS(e.vehicle.road.s, s)) < 9);
  }

  /** Two or three cars across the road with a gap on one side. */
  private roadblock(s: number) {
    if (this.track.inTunnel(s, 40) || Math.abs(this.track.curvatureAt(s)) > 0.006 || !this.clear(s)) {
      this.nextBlock = 2;
      return;
    }
    const side = this.rng() < 0.5 ? 1 : -1;
    const spots = this.pursuit.heat >= 5 ? [-7.4, -2.2, 2.2] : [-6.6, -1.2];
    for (const lat of spots) {
      const c = this.spawn("block", s + (this.rng() - 0.5) * 2, lat * side, false);
      const v = c.entity.vehicle;
      v.heading = v.ph = v.heading + side * (Math.PI / 2 + (this.rng() - 0.5) * 0.5);
    }
    if (this.pursuit.heat >= 4) {
      this.pursuit.strips.push({ id: ++this.stripId, s: this.track.wrapS(s + 34), lateral: 6 * side, width: 7 });
    }
    this.events.push({ type: "roadblock" });
  }

  private spikes(dt: number) {
    const me = this.player!.vehicle;
    if (this.spiked > 0) {
      this.spiked -= dt;
      if (this.spiked <= 0) {
        me.gripScale = 1;
        me.health = 1;
      }
    }
    const strips = this.pursuit.strips;
    for (let i = strips.length - 1; i >= 0; i--) {
      const st = strips[i];
      const gap = this.track.deltaS(me.road.s, st.s);
      if (gap < -120) strips.splice(i, 1);
      else if (Math.abs(gap) < 1.6 && Math.abs(me.road.lateral - st.lateral) < st.width / 2 + 0.7 && this.spiked <= 0) {
        this.spiked = 7;
        me.gripScale = 0.62;
        me.health = 0.35;
        this.events.push({ type: "spiked" });
      }
    }
  }
}

export function createWorld(opts: WorldOptions): World {
  if (opts.mode === "drive" && getTrack(opts.track).land) return new RoamWorld(opts);
  return opts.mode === "pursuit" ? new PursuitWorld(opts) : new World(opts);
}
