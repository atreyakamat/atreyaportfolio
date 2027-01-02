import { bodyInfo } from "../content/cars";
import type { Settings } from "../state/settings";
import { clamp, makeRng } from "../sim/math";
import type { Entity, GameEvent, World } from "../sim/world";
import { Music, type Mood } from "./music";

/** One second of white noise, reused everywhere. */
export function noiseBuffer(ctx: BaseAudioContext) {
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = b.getChannelData(0);
  const rnd = makeRng(9);
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  return b;
}

/**
 * A looping engine note: a train of firing pulses, each a short ring plus a
 * puff of noise. Uneven cylinders give it a beat instead of a buzz.
 */
export function engineBuffer(ctx: BaseAudioContext, cylinders: number, rough: number) {
  const rate = ctx.sampleRate;
  const base = 60; // firing pulses a second at playback rate 1
  const cycles = 12;
  const pulses = cylinders * cycles;
  const n = Math.round((pulses / base) * rate);
  const b = ctx.createBuffer(1, n, rate);
  const d = b.getChannelData(0);
  const rnd = makeRng(cylinders * 13);
  const gain = Array.from({ length: cylinders }, () => 1 - rnd() * rough);
  const late = Array.from({ length: cylinders }, () => (rnd() - 0.5) * rough * 0.35);
  const ring = Math.round(rate * 0.034);
  for (let p = 0; p < pulses; p++) {
    const c = p % cylinders;
    const at = Math.round(((p + late[c]) / base) * rate);
    const g = gain[c] * (0.93 + rnd() * 0.14);
    for (let i = 0; i < ring; i++) {
      const t = i / rate;
      const env = Math.exp(-t * 150);
      const s =
        // A deeper ring for the pipe, brighter ones for the block, less hiss.
        Math.sin(2 * Math.PI * 58 * t) * 0.5 +
        Math.sin(2 * Math.PI * 92 * t) * 0.85 +
        Math.sin(2 * Math.PI * 187 * t + 0.4) * 0.45 +
        Math.sin(2 * Math.PI * 310 * t + 0.9) * 0.28 +
        Math.sin(2 * Math.PI * 540 * t) * 0.16 +
        (rnd() * 2 - 1) * 0.12;
      d[(at + i + n) % n] += s * env * g * Math.min(1, i / 14);
    }
  }
  let peak = 0;
  for (const v of d) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < n; i++) d[i] = Math.tanh((d[i] / peak) * 1.7) * 0.7;
  return b;
}

class Voice {
  readonly src: AudioBufferSourceNode;
  readonly filter: BiquadFilterNode;
  readonly gain: GainNode;
  readonly pan: StereoPannerNode;
  constructor(ctx: BaseAudioContext, buffer: AudioBuffer, out: AudioNode, type: BiquadFilterType, freq: number, q = 0.7) {
    this.src = ctx.createBufferSource();
    this.src.buffer = buffer;
    this.src.loop = true;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = type;
    this.filter.frequency.value = freq;
    this.filter.Q.value = q;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.pan = ctx.createStereoPanner();
    this.src.connect(this.filter).connect(this.gain).connect(this.pan).connect(out);
    this.src.start();
  }
}

class Siren {
  readonly gain: GainNode;
  readonly pan: StereoPannerNode;
  constructor(ctx: BaseAudioContext, out: AudioNode, rate: number) {
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.pan = ctx.createStereoPanner();
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1150;
    f.Q.value = 0.8;
    const o = ctx.createOscillator();
    o.type = "square";
    o.frequency.value = 920;
    const lfo = ctx.createOscillator();
    lfo.type = "triangle";
    lfo.frequency.value = rate;
    const depth = ctx.createGain();
    depth.gain.value = 330;
    lfo.connect(depth).connect(o.frequency);
    o.connect(f).connect(this.gain).connect(this.pan).connect(out);
    o.start();
    lfo.start();
  }
}

/** All game audio. Nothing is loaded; every sound is built here. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private effects!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private music!: Music;
  private engine: Voice | null = null;
  private engineKey = "";
  private rivals: { v: Voice; key: string }[] = [];
  private skid!: Voice;
  private wind!: Voice;
  private boost!: Voice;
  private rain!: Voice;
  private scrape!: Voice;
  private whistle!: { osc: OscillatorNode; gain: GainNode };
  /** Straight-cut gears and electric motors. */
  private whine!: { osc: OscillatorNode; gain: GainNode };
  private sirens: Siren[] = [];
  private tunnel!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private gear = 1;
  private wasLoad = 0;
  private pops = 0;
  private nextPop = 0;
  private levels = { master: 0.8, music: 0.5, effects: 0.9 };

  get running() {
    return this.ctx?.state === "running";
  }

  /** Browsers only allow sound after a click or key press. */
  unlock() {
    if (!this.ctx) this.build();
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }

  private build() {
    if (typeof AudioContext === "undefined") return;
    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.ctx = ctx;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -12;
    limit.ratio.value = 8;
    limit.attack.value = 0.004;
    limit.release.value = 0.16;
    limit.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(limit);
    this.effects = ctx.createGain();
    this.effects.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.noise = noiseBuffer(ctx);
    this.music = new Music(ctx, this.musicBus, this.noise);

    // A short decaying noise tail stands in for tunnel walls.
    const ir = ctx.createBuffer(2, ctx.sampleRate * 0.9, ctx.sampleRate);
    const rnd = makeRng(4);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.exp((-i / ctx.sampleRate) * 6.5);
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    this.tunnel = ctx.createGain();
    this.tunnel.gain.value = 0;
    this.effects.connect(this.tunnel).connect(verb).connect(this.master);

    this.skid = new Voice(ctx, this.noise, this.effects, "bandpass", 1050, 5);
    this.wind = new Voice(ctx, this.noise, this.effects, "lowpass", 500);
    this.boost = new Voice(ctx, this.noise, this.effects, "bandpass", 1500, 0.8);
    this.rain = new Voice(ctx, this.noise, this.effects, "highpass", 3800);
    this.scrape = new Voice(ctx, this.noise, this.effects, "bandpass", 2600, 1.4);
    const hum = (type: OscillatorType) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain).connect(this.effects);
      osc.start();
      return { osc, gain };
    };
    this.whistle = hum("sine");
    this.whine = hum("triangle");
    this.sirens = [new Siren(ctx, this.effects, 0.55), new Siren(ctx, this.effects, 2.9)];
    this.applyLevels();
  }

  setLevels(s: Pick<Settings, "master" | "music" | "effects">) {
    this.levels = { master: s.master, music: s.music, effects: s.effects };
    this.applyLevels();
  }

  private applyLevels() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.levels.master ** 1.5 * 2.6, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.levels.music ** 1.5 * 0.85, t, 0.05);
    this.effects.gain.setTargetAtTime(this.levels.effects ** 1.5, t, 0.05);
  }

  private engineVoice(e: Entity) {
    const key = e.build?.body ?? "thresher";
    const tone = bodyInfo(key).sound;
    let b = this.buffers.get(key);
    if (!b) {
      b = engineBuffer(this.ctx!, tone.cylinders, tone.rough);
      this.buffers.set(key, b);
    }
    return { key, voice: new Voice(this.ctx!, b, this.effects, "lowpass", 900, 0.9) };
  }

  /** Follow the race. Called once per drawn frame. */
  update(world: World | null, opts: { paused: boolean; garage: boolean; rain: boolean }) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const t = ctx.currentTime;
    const set = (p: AudioParam, v: number, tau = 0.05) => p.setTargetAtTime(v, t, tau);

    const mood: Mood = !world || world.mode === "attract" || opts.garage ? "menu" : world.mode === "pursuit" && world.pursuit?.state !== "patrol" ? "chase" : "race";
    this.music.setMood(mood);
    this.music.schedule(t + 0.16);

    const me = world?.player;
    const live = !!me && !opts.paused && !opts.garage;
    const mute = (v: Voice) => set(v.gain.gain, 0, 0.08);
    if (!world || !me || !live) {
      if (this.engine) mute(this.engine);
      for (const r of this.rivals) mute(r.v);
      [this.skid, this.wind, this.boost, this.rain, this.scrape].forEach(mute);
      set(this.whistle.gain.gain, 0);
      set(this.whine.gain.gain, 0);
      for (const s of this.sirens) set(s.gain.gain, 0);
      return;
    }
    const car = me.vehicle;
    const speed = car.speed;
    const rate = speed / car.spec.topSpeed;

    // --- Own engine ---
    const body = me.build?.body ?? "skua";
    if (!this.engine || this.engineKey !== body) {
      if (this.engine) {
        mute(this.engine);
        this.engine.src.stop(t + 0.5);
      }
      this.engine = this.engineVoice(me).voice;
      this.engineKey = body;
    }
    const tone = bodyInfo(body).sound;
    const load = clamp(car.accelG / 12, 0, 1);
    // Revs climb with the wheels when they spin, and flutter on the limiter.
    const limiter = car.rpm > 1 && car.gear === 6 ? Math.sin(t * 90) * 0.012 : 0;
    const rpm = clamp(car.rpm + car.spin * 0.22 * (1 - car.rpm) + limiter, 0.05, 1.1);
    // Off the gas at high revs the exhaust pops.
    if (load < 0.05 && this.wasLoad > 0.25) this.pops = Math.round((0.5 + tone.rough) * 5 * clamp(rpm * 1.5 - 0.4, 0, 1));
    this.wasLoad += (load - this.wasLoad) * 0.15;
    if (this.pops > 0 && load < 0.1 && t > this.nextPop) {
      this.pops--;
      this.nextPop = t + 0.05 + Math.random() * 0.12;
      this.hiss(0.1 + Math.random() * 0.12, 380 + Math.random() * 500, 0.05);
    }
    set(this.engine.src.playbackRate, (0.75 + rpm * 3.1) * tone.pitch, 0.03);
    set(this.engine.filter.frequency, 320 + rpm * 1700 + load * 2700 + (car.nitroOn ? 1500 : 0), 0.05);
    set(this.engine.gain.gain, 0.17 + load * 0.2 + rpm * 0.08, 0.05);

    // Turbo whistle follows real boost, so lag can be heard.
    const fitted = me.build && me.build.parts.engine >= 2 ? 1 : 0;
    const turbo = Math.max(fitted * load, (tone.whistle ?? 0) * car.boost);
    set(this.whine.osc.frequency, 180 + speed * 34, 0.05);
    set(this.whine.gain.gain, (tone.whine ?? 0) * clamp(speed / 14, 0, 1) * (0.008 + load * 0.012), 0.08);
    set(this.whistle.osc.frequency, 2400 + rpm * 3600, 0.12);
    set(this.whistle.gain.gain, turbo * rpm * 0.012, 0.1);
    if (car.gear !== this.gear) {
      if (car.gear > this.gear && this.gear > 0 && speed > 5) this.hiss(turbo > 0.3 ? 0.12 : 0.05, turbo > 0.3 ? 3000 : 900, turbo > 0.3 ? 0.22 : 0.07);
      this.gear = car.gear;
    }

    // --- Tyres, air, nitro ---
    const slide = Math.max(clamp((Math.abs(car.slip) - 0.1) * 2.4, 0, 1) * clamp(speed / 12, 0, 1), car.spin * 0.7);
    const lock = car.braking && speed > 12 ? 0.35 : 0;
    set(this.skid.gain.gain, Math.max(slide, lock) * (opts.rain ? 0.28 : 0.42), 0.04);
    set(this.skid.filter.frequency, 820 + speed * 9 + Math.abs(car.slip) * 380, 0.06);
    set(this.wind.gain.gain, rate * rate * 0.2, 0.1);
    set(this.wind.filter.frequency, 260 + speed * 13, 0.1);
    set(this.boost.gain.gain, car.nitroOn ? 0.32 : 0, car.nitroOn ? 0.04 : 0.12);
    set(this.scrape.gain.gain, car.scraping > 3 ? 0.18 : 0, 0.03);
    const inside = world.track.inTunnel(car.road.s);
    set(this.rain.gain.gain, opts.rain && !inside ? 0.035 : 0, 0.15);
    set(this.tunnel.gain, inside ? 0.5 : 0, 0.12);

    // --- Other cars ---
    const near = world.entities
      .filter((e) => e !== me && e.active && (e.kind === "rival" || e.kind === "cop"))
      .map((e) => ({ e, d: Math.hypot(e.vehicle.x - car.x, e.vehicle.z - car.z) }))
      .sort((a, b) => a.d - b.d);
    const panFor = (e: Entity) => {
      const dx = e.vehicle.x - car.x;
      const dz = e.vehicle.z - car.z;
      const right = -dx * Math.cos(car.heading) + dz * Math.sin(car.heading);
      return clamp(right / 14, -0.85, 0.85);
    };
    for (let i = 0; i < 2; i++) {
      const n = near[i];
      if (!n) {
        if (this.rivals[i]) mute(this.rivals[i].v);
        continue;
      }
      const key = n.e.build?.body ?? "thresher";
      let r = this.rivals[i];
      if (!r || r.key !== key) {
        if (r) {
          mute(r.v);
          r.v.src.stop(t + 0.5);
        }
        r = { v: this.engineVoice(n.e).voice, key };
        this.rivals[i] = r;
      }
      const o = n.e.vehicle;
      const toward = ((o.vx - car.vx) * (car.x - o.x) + (o.vz - car.vz) * (car.z - o.z)) / Math.max(n.d, 1);
      set(r.v.src.playbackRate, (0.75 + clamp(o.rpm, 0.05, 1.1) * 3.1) * bodyInfo(key).sound.pitch * (1 + clamp(toward / 340, -0.15, 0.15)), 0.05);
      set(r.v.filter.frequency, 1500);
      set(r.v.gain.gain, 0.24 / (1 + (n.d / 9) ** 2));
      set(r.v.pan.pan, panFor(n.e));
    }
    const cops = near.filter((n) => n.e.kind === "cop");
    const wail = world.pursuit && world.pursuit.state !== "patrol";
    this.sirens.forEach((s, i) => {
      const n = cops[i];
      set(s.gain.gain, n && wail ? 0.17 / (1 + (n.d / 26) ** 2) : 0, 0.1);
      if (n) set(s.pan.pan, panFor(n.e));
    });
  }

  // --- One-off sounds -------------------------------------------------------
  private hiss(gain: number, freq: number, len: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(freq * 0.45, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.effects);
    s.start(t, Math.random());
    s.stop(t + len);
  }

  private beep(freq: number, len: number, gain: number, type: OscillatorType = "square", slide = 1) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.effects);
    o.start(t);
    o.stop(t + len);
  }

  private crash(force: number) {
    const k = clamp(force / 18, 0.08, 1);
    this.beep(120, 0.16 + k * 0.2, 0.5 * k, "sine", 0.35);
    this.hiss(0.75 * k, 1400, 0.12 + k * 0.32);
    if (k > 0.45) this.hiss(0.3 * k, 5200, 0.55);
  }

  ui(kind: "move" | "pick") {
    if (!this.running) return;
    if (kind === "move") this.beep(520, 0.035, 0.05, "triangle");
    else this.beep(390, 0.09, 0.1, "triangle", 1.9);
  }

  onEvent(e: GameEvent, w: World) {
    if (!this.running || w.mode === "attract") return;
    const me = w.player?.id;
    if (e.type === "count") this.beep(440, 0.22, 0.16);
    else if (e.type === "go") this.beep(880, 0.55, 0.18);
    else if (e.type === "wall" && e.id === me) this.crash(e.hit.force);
    else if (e.type === "crash" && (e.a === me || e.b === me)) this.crash(e.hit.force * 1.1);
    else if (e.type === "lap" && e.id === me) this.beep(660, 0.3, 0.12, "triangle", 1.5);
    else if (e.type === "nearMiss" || e.type === "drift") this.beep(740, 0.14, 0.08, "triangle", 1.35);
    else if (e.type === "takedown") this.beep(300, 0.4, 0.16, "sawtooth", 2.2);
    else if (e.type === "heat" || e.type === "roadblock") this.beep(520, 0.4, 0.12, "sawtooth", 0.7);
    else if (e.type === "spiked") this.hiss(0.6, 2600, 0.5);
    else if (e.type === "escaped" || (e.type === "finish" && e.id === me)) this.beep(523, 0.8, 0.16, "triangle", 2);
    else if (e.type === "card" || e.type === "sight") this.beep(880, 0.35, 0.12, "triangle", 1.5);
    else if (e.type === "camera") this.beep(1250, 0.12, 0.12, "square", 0.8);
    else if (e.type === "job") this.beep(e.state === "late" ? 260 : 587, 0.5, 0.13, "triangle", e.state === "late" ? 0.6 : 1.6);
    else if (e.type === "busted") this.beep(220, 1, 0.2, "sawtooth", 0.45);
  }

  /** Loudness right now, for the browser check. */
  probe() {
    if (!this.ctx) return null;
    const a = this.ctx.createAnalyser();
    a.fftSize = 2048;
    this.master.connect(a);
    return () => {
      const d = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(d);
      let sum = 0;
      let peak = 0;
      for (const v of d) {
        sum += v * v;
        peak = Math.max(peak, Math.abs(v));
      }
      return { rms: Math.sqrt(sum / d.length), peak };
    };
  }
}

export const sound = new Sound();
