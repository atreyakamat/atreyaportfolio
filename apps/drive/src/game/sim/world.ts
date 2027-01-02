import {
  BODIES,
  FINISHES,
  GLOWS,
  PAINTS,
  PLAIN,
  bodyInfo,
  SPOILERS,
  STOCK_BUILD,
  STRIPES,
  WHEELS,
  specFor,
  type BodyId,
  type CarBuild,
  type CarClass,
  type VehicleSpec,
} from "../content/cars";
import type { Ride } from "./city";
import type { RivalCard } from "../content/rivals";
import { Driver } from "./ai";
import { Damage } from "./damage";
import { Ghost, GhostRecorder, type GhostLap } from "./ghost";
import { clamp, makeRng, type Rng } from "./math";
import type { RoamInfo } from "./roam";
import { getTrack, type Track, type TrackId } from "./track";
import { collideVehicles, idleControls, Vehicle, type Controls, type Impact } from "./vehicle";

export type Mode = "attract" | "drive" | "race" | "trial" | "pursuit";
export type Phase = "countdown" | "running" | "over";
export type Kind = "player" | "rival" | "cop" | "traffic";
/** Off, for looks only, or also felt at the wheel. */
export type DamageMode = "off" | "looks" | "full";
export type Difficulty = "easy" | "normal" | "hard";

export const STEP = 1 / 120;
const COUNTDOWN = 3.4;

export type GameEvent =
  | { type: "count"; n: number }
  | { type: "go" }
  | { type: "wall"; id: number; hit: Impact }
  | { type: "crash"; a: number; b: number; hit: Impact }
  | { type: "lap"; id: number; lap: number; time: number; best: boolean }
  | { type: "finish"; id: number; place: number }
  | { type: "nearMiss" }
  | { type: "drift"; points: number }
  | { type: "reset"; id: number }
  | { type: "chase" }
  | { type: "heat"; level: number }
  | { type: "takedown"; id: number; cash: number }
  | { type: "roadblock" }
  | { type: "spiked" }
  | { type: "lostThem" }
  | { type: "busted" }
  | { type: "escaped" }
  // Open city only.
  | { type: "card"; id: number }
  | { type: "sight"; id: string; name: string }
  | { type: "camera"; id: number; speed: number }
  | { type: "quarter"; name: string }
  | { type: "job"; state: "start" | "done" | "late"; name: string; cash: number }
  | { type: "enter"; mode: "race" | "trial" | "pursuit" }
  | { type: "fine"; cash: number }
  | { type: "bounty"; cash: number };

/** What the HUD and results need to know about a police chase. */
export interface PursuitInfo {
  state: "patrol" | "chase" | "hiding" | "busted" | "escaped";
  heat: number;
  /** 0 to 1. Full means caught. */
  bust: number;
  /** 0 to 1. Full means away clean. */
  evade: number;
  /** Seconds left to stay free, when the event has a limit. Infinity if not. */
  left: number;
  takedowns: number;
  time: number;
  cops: number;
  strips: { id: number; s: number; lateral: number; width: number }[];
}

export interface Entity {
  id: number;
  kind: Kind;
  name: string;
  vehicle: Vehicle;
  driver: Driver | null;
  build: CarBuild | null;
  /** Null for traffic, and when damage is off. */
  damage: Damage | null;
  /** Total metres driven along the loop, negative before the line. */
  distance: number;
  lap: number;
  lapStart: number;
  lastLap: number;
  bestLap: number;
  finishTime: number;
  place: number;
  active: boolean;
  /** Traffic only. */
  lane: number;
  cruise: number;
  passed: boolean;
  /** Body shape for city traffic. */
  ride?: Ride;
}

export interface WorldOptions {
  mode: Mode;
  build?: CarBuild;
  track?: TrackId;
  reverse?: boolean;
  laps?: number;
  difficulty?: Difficulty;
  traffic?: boolean;
  damage?: DamageMode;
  /** A named rival who takes pole, in place of one ordinary one. */
  rival?: RivalCard;
  /** Police chases: heat at the start, and seconds after which you are home free. */
  heat?: number;
  hold?: number;
  /** Lap to race against in a time trial. */
  ghost?: GhostLap | null;
  /** Open city: what has been found, and where to start. */
  found?: readonly number[];
  sights?: readonly string[];
  spot?: { x: number; z: number; heading: number } | null;
  seed?: number;
}

const RIVALS = ["Ines Vance", "Tobiah Reck", "Mika Solberg"];

export const TRAFFIC_SPEC: VehicleSpec = {
  topSpeed: 32,
  accel: 6,
  brake: 18,
  grip: 16,
  driftGrip: 5,
  turnIn: 6,
  nitroTime: 1,
  nitroPower: 0,
  mass: 1250,
  length: 4.5,
  width: 1.8,
  ...PLAIN,
};

/** Three different cars of one class, in a shuffled order. */
export function rivalCars(cls: CarClass, not: BodyId, rng: Rng): BodyId[] {
  const pool = BODIES.filter((b) => b.cls === cls).map((b) => b.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  // The player's own model only turns up if there is nothing else.
  return [...pool.filter((id) => id !== not), not].slice(0, 3);
}

/** `match` is the part level rivals bring on Hard, 0 to 2. */
export function rivalBuild(i: number, body: BodyId, difficulty: Difficulty, rng: Rng, match = 2): CarBuild {
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rng() * arr.length)];
  const level = difficulty === "hard" ? match : 0;
  const up = () => clamp(level + (rng() < (difficulty === "normal" ? 0.2 : 0.35) ? 1 : 0), 0, 3);
  return {
    ...STOCK_BUILD,
    ...bodyInfo(body).look,
    body,
    spoiler: rng() < 0.5 ? "none" : pick(SPOILERS.slice(1)).id,
    wheels: pick(WHEELS).id,
    rimColor: pick(["#c9ced4", "#1b1d20", "#c79a3a", "#f3f1ea"]),
    paint: PAINTS[(i * 3 + 1 + Math.floor(rng() * 3)) % PAINTS.length],
    finish: pick(FINISHES).id,
    stripe: pick(STRIPES).id,
    stripeColor: pick(["#f3f1ea", "#15181c", "#ffc21a"]),
    underglow: pick(GLOWS),
    parts: { engine: up(), gearbox: up(), tyres: up(), brakes: up(), nitro: up() },
  };
}

export class World {
  readonly track: Track;
  readonly entities: Entity[] = [];
  readonly events: GameEvent[] = [];
  readonly mode: Mode;
  readonly damageMode: DamageMode;
  readonly laps: number;
  readonly difficulty: Difficulty;
  phase: Phase;
  /** Seconds since the start signal. */
  time = 0;
  countdown: number;
  driftScore = 0;
  driftRun = 0;
  nearMisses = 0;
  topSpeed = 0;
  wrongWay = 0;
  pursuit: PursuitInfo | null = null;
  /** What there is to do, in an open city. */
  roam: RoamInfo | null = null;
  /** The lap being chased, in a time trial. */
  ghost: Ghost | null = null;
  /** Seconds behind the ghost, negative when ahead. */
  ghostGap = 0;
  /** Set when the player beats the ghost, or sets the first one. */
  newGhost: GhostLap | null = null;
  private readonly recorder: GhostRecorder | null = null;
  private finished = 0;
  private readonly playerParts: Partial<CarBuild["parts"]>;
  private lastCount = 4;
  private playerStuck = 0;
  private autopilot: Driver;
  protected readonly rng: Rng;

  constructor(opts: WorldOptions) {
    this.track = getTrack(opts.track, opts.reverse);
    this.mode = opts.mode;
    this.playerParts = opts.build?.parts ?? {};
    this.damageMode = opts.mode === "attract" ? "off" : (opts.damage ?? "looks");
    this.laps = opts.laps ?? 3;
    this.difficulty = opts.difficulty ?? "normal";
    this.rng = makeRng(opts.seed ?? 7);
    this.autopilot = new Driver(this.rng);
    const timed = this.mode === "race" || this.mode === "trial";
    this.phase = timed ? "countdown" : "running";
    this.countdown = timed ? COUNTDOWN : 0;

    const start = this.track.startS;
    if (this.mode === "race" || this.mode === "attract") {
      // Player starts at the back of a two by two grid.
      const body = (opts.build ?? STOCK_BUILD).body;
      const cars = rivalCars(bodyInfo(body).cls, body, this.rng);
      const { rival } = opts;
      if (rival) cars.unshift(rival.car, ...cars.splice(0).filter((c) => c !== rival.car));
      for (let i = 0; i < 3; i++) this.addRival(i, cars[i], start - 8 - i * 7, i % 2 ? 3.4 : -3.4);
      // The menu shows off the player's own car.
      if (this.mode === "attract" && opts.build) {
        this.entities[0].build = opts.build;
        this.entities[0].vehicle.spec = specFor(opts.build);
      }
    }
    if (this.mode !== "attract") {
      const back = this.mode === "race" ? 8 + 3 * 7 : 8;
      this.addPlayer(opts.build ?? STOCK_BUILD, start - back, this.mode === "race" ? 3.4 : 0);
    }
    if (opts.rival) {
      const e = this.entities[0];
      e.name = opts.rival.name;
      // Always in their own colours.
      e.build = { ...e.build!, ...bodyInfo(opts.rival.car).look, spoiler: "none", finish: "metallic" };
      e.driver!.skill += opts.rival.pace;
      e.driver!.temper = opts.rival.temper;
      e.driver!.foe = this.player?.vehicle ?? null;
      e.driver!.bias = 0;
    }
    if (this.mode === "race") this.rank();
    if (this.mode === "trial") {
      this.recorder = new GhostRecorder();
      if (opts.ghost) this.ghost = new Ghost(opts.ghost, this.track);
    }
    if (opts.traffic && !(this.mode === "drive" && this.track.land)) for (let i = 0; i < 9; i++) this.addTraffic(i);
  }

  get player(): Entity | undefined {
    return this.entities.find((e) => e.kind === "player");
  }

  get racers() {
    return this.entities.filter((e) => e.kind === "player" || e.kind === "rival");
  }

  protected add(kind: Kind, name: string, spec: VehicleSpec, build: CarBuild | null, driver: Driver | null) {
    const e: Entity = {
      id: this.entities.length,
      kind,
      name,
      vehicle: new Vehicle(spec, this.track),
      driver,
      build,
      damage: kind === "traffic" || this.damageMode === "off" ? null : new Damage(),
      distance: 0,
      lap: 0,
      lapStart: 0,
      lastLap: 0,
      bestLap: 0,
      finishTime: 0,
      place: 1,
      active: true,
      lane: 0,
      cruise: 0,
      passed: false,
    };
    this.entities.push(e);
    return e;
  }

  private placeRacer(e: Entity, s: number, lateral: number) {
    e.vehicle.place(s, lateral);
    e.distance = this.track.deltaS(this.track.startS, s);
  }

  private addPlayer(build: CarBuild, s: number, lateral: number) {
    const e = this.add("player", "You", specFor(build), build, null);
    this.placeRacer(e, s, lateral);
  }

  private addRival(i: number, body: BodyId, s: number, lateral: number) {
    // Hard rivals bring parts to match yours, up to a point, so a stock car has a chance.
    const mine = Object.values(this.playerParts).reduce((a, b) => a + b, 0) / 5;
    const match = Math.min(2, Math.round(mine));
    const build = rivalBuild(i, body, this.difficulty, this.rng, match);
    const driver = new Driver(this.rng);
    const base = this.difficulty === "easy" ? 0.74 : this.difficulty === "normal" ? 0.75 : 0.78 + match * 0.095;
    driver.skill = base + (1 - i) * 0.025;
    driver.bias = (i - 1) * 0.9;
    const e = this.add("rival", RIVALS[i], specFor(build), build, driver);
    this.placeRacer(e, s, lateral);
  }

  private addTraffic(i: number) {
    const e = this.add("traffic", "Traffic", TRAFFIC_SPEC, null, new Driver(this.rng));
    e.lane = [-6.4, -2.2, 2.2, 6.4][i % 4];
    e.cruise = 13 + this.rng() * 6;
    e.vehicle.place(this.track.startS + 130 + i * 55 + this.rng() * 20, e.lane);
  }

  /** Advance one fixed step. */
  step(player: Controls) {
    const dt = STEP;
    if (this.phase === "countdown") {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown);
      if (n < this.lastCount && n > 0 && n <= 3) {
        this.lastCount = n;
        this.events.push({ type: "count", n });
      }
      if (this.countdown <= 0) {
        this.phase = "running";
        this.events.push({ type: "go" });
      } else {
        // Let engines rev on the line.
        for (const e of this.racers) {
          const rev = e.kind === "player" ? player.throttle : 0.5 + 0.4 * Math.sin(this.countdown * 5 + e.id);
          e.vehicle.rpm += (0.12 + rev * 0.75 - e.vehicle.rpm) * 0.06;
        }
        return;
      }
    }
    this.time += dt;

    const locked = this.phase === "over";
    for (const e of this.entities) {
      if (!e.active) continue;
      e.vehicle.step(dt, this.controlsFor(e, player, dt, locked));
      this.advance(e);
      if (e.kind === "player" && this.recorder && this.phase === "running") this.record(e);
      if (e.vehicle.wallHit) {
        this.events.push({ type: "wall", id: e.id, hit: e.vehicle.wallHit });
        this.hurt(e, e.vehicle.wallHit);
      }
    }
    this.collide();
    this.modeRules(dt);
    if (this.mode === "race" || this.mode === "attract") this.rank();
    this.playerExtras(dt, player);
    this.recycleTraffic();
  }

  /** Hook for modes that add their own rules. */
  protected modeRules(dt: number) {
    void dt;
  }

  protected controlsFor(e: Entity, player: Controls, dt: number, locked: boolean): Controls {
    if (e.kind === "player") {
      if (locked || e.finishTime > 0) {
        // Roll on by autopilot after the flag.
        this.autopilot.skill = 0.6;
        const c = this.autopilot.race(e.vehicle, this.track, this.entities, dt, false);
        if (e.vehicle.speed > 24) c.throttle = 0;
        return c;
      }
      return player;
    }
    if (e.kind === "traffic") {
      return e.driver!.cruise(e.vehicle, this.track, e.lane, e.cruise, this.entities, dt);
    }
    if (e.kind === "rival") {
      this.catchUp(e);
      return e.driver!.race(e.vehicle, this.track, this.entities, dt, this.difficulty !== "easy");
    }
    return idleControls();
  }

  /** Gentle rubber band: keeps the pack close without teleporting anyone. */
  private catchUp(e: Entity) {
    const p = this.player;
    if (!p || p.finishTime > 0) {
      e.vehicle.power = 1;
      return;
    }
    const gap = p.distance - e.distance;
    const strength = this.difficulty === "hard" ? 0.6 : 1;
    e.vehicle.power = clamp(1 + (gap / 1400) * (gap > 0 ? 1 : 1.1 * strength), this.difficulty === "hard" ? 0.88 : 0.82, 1.09);
  }

  protected advance(e: Entity) {
    const p = Math.max(0, Math.floor(e.distance / this.track.length));
    const abs = this.track.startS + e.distance;
    e.distance += this.track.deltaS(this.track.wrapS(abs), e.vehicle.road.s);
    if (this.mode === "drive" || this.mode === "pursuit" || e.kind === "traffic" || e.kind === "cop") return;
    if (e.finishTime > 0) return;
    if (e.lap === 0 && e.distance >= 0) {
      e.lap = 1;
      e.lapStart = 0;
      return;
    }
    const done = Math.floor(e.distance / this.track.length);
    if (done > p && done >= e.lap && e.lap > 0) {
      const t = this.time - e.lapStart;
      const best = e.bestLap === 0 || t < e.bestLap;
      e.lastLap = t;
      if (best) e.bestLap = t;
      this.endLap(e, t);
      e.lapStart = this.time;
      this.events.push({ type: "lap", id: e.id, lap: e.lap, time: t, best });
      e.lap = done + 1;
      if (this.mode !== "attract" && e.lap > this.laps) {
        e.lap = this.laps;
        e.finishTime = this.time;
        this.finished++;
        e.place = this.finished;
        this.events.push({ type: "finish", id: e.id, place: e.place });
        if (e.kind === "player") this.phase = "over";
      }
    }
  }

  /** Player's distance into the lap being driven. */
  private lapDistance(e: Entity) {
    return e.distance - Math.max(0, e.lap - 1) * this.track.length;
  }

  private record(e: Entity) {
    const t = this.time - e.lapStart;
    const d = this.lapDistance(e);
    this.recorder!.feed(t, d, e.vehicle);
    if (this.ghost) this.ghostGap = d > 0 ? t - this.ghost.timeAt(d) : 0;
  }

  /** A lap is done. Keep it as the ghost if it is the fastest so far. */
  private endLap(e: Entity, time: number) {
    if (!this.recorder || e.kind !== "player" || !e.build) return;
    if (!this.ghost || time < this.ghost.lap.time) {
      this.newGhost = this.recorder.finish(time, e.build.body, e.build.paint);
      this.ghost = new Ghost(this.newGhost, this.track);
    }
    this.recorder.start();
  }

  private collide() {
    const list = this.entities;
    for (let i = 0; i < list.length; i++) {
      if (!list[i].active) continue;
      for (let j = i + 1; j < list.length; j++) {
        if (!list[j].active) continue;
        const hit = collideVehicles(list[i].vehicle, list[j].vehicle);
        if (hit && hit.force > 1.2) {
          this.events.push({ type: "crash", a: list[i].id, b: list[j].id, hit });
          this.hurt(list[i], hit);
          this.hurt(list[j], hit);
          this.onCrash(list[i], list[j], hit);
        }
      }
    }
  }

  protected hurt(e: Entity, hit: Impact) {
    if (!e.damage) return;
    e.damage.hit(e.vehicle, hit);
    if (this.damageMode === "full" && e.kind !== "cop") e.damage.apply(e.vehicle);
  }

  protected onCrash(a: Entity, b: Entity, hit: Impact) {
    void a;
    void b;
    void hit;
  }

  private rank() {
    const open = this.racers.filter((e) => e.finishTime === 0).sort((a, b) => b.distance - a.distance);
    open.forEach((e, i) => (e.place = this.finished + i + 1));
  }

  protected playerExtras(dt: number, input: Controls) {
    const p = this.player;
    if (!p) return;
    const car = p.vehicle;
    this.topSpeed = Math.max(this.topSpeed, car.speed);
    const along = car.vx * Math.sin(car.road.heading) + car.vz * Math.cos(car.road.heading);
    this.wrongWay = !car.free && along < -4 ? this.wrongWay + dt : 0;

    if (car.drifting && car.speed > 12) {
      this.driftRun += Math.abs(car.slip) * car.speed * dt * 12;
    } else if (this.driftRun > 0) {
      const points = Math.round(this.driftRun / 10) * 10;
      if (points >= 100 && car.hitTimer > 0.6) {
        this.driftScore += points;
        this.events.push({ type: "drift", points });
      }
      this.driftRun = 0;
    }

    if (!car.free) this.closePasses(car);

    if (car.speed < 1 && (input.throttle > 0.5 || input.brake > 0.5)) this.playerStuck += dt;
    else this.playerStuck = 0;
    if (this.playerStuck > 2.5) this.resetCar(p);
  }

  private closePasses(car: Vehicle) {
    for (const e of this.entities) {
      if (e.kind !== "traffic" || !e.active) continue;
      const gap = this.track.deltaS(car.road.s, e.vehicle.road.s);
      if (gap > 6) e.passed = false;
      else if (!e.passed && gap < 0) {
        e.passed = true;
        const side = Math.abs(e.vehicle.road.lateral - car.road.lateral);
        if (side < 3.1 && gap > -6 && car.speed - e.vehicle.speed > 16 && car.hitTimer > 0.5) {
          this.nearMisses++;
          car.nitro = Math.min(1, car.nitro + 0.09);
          this.events.push({ type: "nearMiss" });
        }
      }
    }
  }

  /** Put a car back on the road, facing the right way. */
  resetCar(e: Entity) {
    const car = e.vehicle;
    const keep = car.nitro;
    if (car.free) {
      const at = car.free.locate(car.x, car.z);
      const p = at.chain.at(at.s);
      car.drop(p.x, p.z, Math.cos(p.heading - car.heading) >= 0 ? p.heading : p.heading + Math.PI);
    } else car.place(car.road.s, clamp(car.road.lateral, -5, 5));
    car.nitro = keep;
    this.playerStuck = 0;
    this.events.push({ type: "reset", id: e.id });
  }

  protected recycleTraffic() {
    const p = this.player ?? this.entities[0];
    if (!p) return;
    for (const e of this.entities) {
      if (e.kind !== "traffic") continue;
      const gap = this.track.deltaS(p.vehicle.road.s, e.vehicle.road.s);
      if (gap < -90 || gap > 520) {
        const s = p.vehicle.road.s + 330 + this.rng() * 150;
        const crowded = this.entities.some(
          (o) => o !== e && Math.abs(this.track.deltaS(o.vehicle.road.s, s)) < 22,
        );
        if (crowded) continue;
        e.lane = [-6.4, -2.2, 2.2, 6.4][Math.floor(this.rng() * 4)];
        e.cruise = 13 + this.rng() * 6;
        e.passed = false;
        e.vehicle.place(s, e.lane);
        e.vehicle.vx = Math.sin(e.vehicle.heading) * e.cruise;
        e.vehicle.vz = Math.cos(e.vehicle.heading) * e.cruise;
      }
    }
  }
}
