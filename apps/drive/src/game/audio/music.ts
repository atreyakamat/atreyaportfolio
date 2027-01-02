import { makeRng } from "../sim/math";

export type Mood = "menu" | "race" | "chase";

export interface Note {
  /** Sixteenth within the bar. */
  step: number;
  voice: "kick" | "snare" | "hat" | "bass" | "arp" | "pad" | "lead";
  /** Semitones above A1 (55 Hz). */
  pitch: number;
  length: number;
  gain: number;
}

export const TEMPO: Record<Mood, number> = { menu: 92, race: 128, chase: 146 };

// Original material: roots and shapes chosen by hand for this game.
const ROOTS: Record<Mood, number[]> = {
  menu: [0, 8, 3, 10],
  race: [0, 0, 5, 3, 0, 0, 8, 7],
  chase: [0, 1, 0, 6],
};
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const BASS: Record<Mood, number[]> = {
  menu: [0, 10],
  race: [0, 3, 6, 8, 11, 14],
  chase: [0, 2, 3, 6, 8, 10, 11, 14],
};

const scale = (root: number, degree: number) =>
  root + MINOR[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7);

/** Compose one bar. The same bar number always gives the same notes. */
export function composeBar(mood: Mood, bar: number): Note[] {
  const rnd = makeRng(bar * 31 + mood.length * 997);
  const root = ROOTS[mood][bar % ROOTS[mood].length];
  const out: Note[] = [];
  const add = (voice: Note["voice"], step: number, pitch: number, length: number, gain: number) =>
    out.push({ voice, step, pitch, length, gain });
  const section = Math.floor(bar / 8) % 4;
  const lastBar = bar % 8 === 7;

  if (mood === "menu") {
    for (const s of [0, 10]) add("kick", s, 0, 1, 0.7);
    add("snare", 8, 0, 1, 0.35);
    for (let s = 2; s < 16; s += 4) add("hat", s, 0, 1, 0.25);
  } else {
    const kicks = mood === "race" ? [0, 6, 10] : [0, 3, 8, 11];
    if (section !== 2 || bar % 8 > 3) for (const s of kicks) add("kick", s, 0, 1, 1);
    for (const s of [4, 12]) add("snare", s, 0, 1, 0.85);
    if (lastBar) for (const s of [13, 14, 15]) add("snare", s, 0, 1, 0.4 + (s - 13) * 0.15);
    for (let s = 0; s < 16; s += mood === "chase" ? 1 : 2) add("hat", s, 0, 1, s % 4 === 2 ? 0.5 : 0.24);
  }

  for (const s of BASS[mood]) {
    const lift = s === 14 && bar % 2 ? 12 : 0;
    add("bass", s, root + lift, mood === "menu" ? 6 : 1.6, 0.8);
  }

  // Broken chords, turned round a different way in each section.
  const shape = [
    [0, 2, 4, 7, 4, 2],
    [7, 4, 2, 0, 2, 4],
    [0, 4, 9, 7, 4, 7],
    [0, 7, 4, 9, 2, 7],
  ][section];
  const gap = mood === "menu" ? 2 : 1;
  for (let s = 0, k = 0; s < 16; s += gap, k++) {
    if (mood !== "menu" && rnd() < 0.18) continue;
    add("arp", s, 24 + scale(root, shape[k % shape.length]), 1.2, k % 3 === 0 ? 0.42 : 0.26);
  }
  if (bar % 2 === 0) for (const d of [0, 2, 4]) add("pad", 0, 12 + scale(root, d), 32, 0.3);

  if (mood !== "menu" && (section === 1 || section === 3)) {
    let degree = 7 + Math.floor(rnd() * 3);
    for (const s of [0, 3, 6, 10, 12]) {
      if (rnd() < 0.25) continue;
      degree += Math.floor(rnd() * 5) - 2;
      degree = Math.max(4, Math.min(12, degree));
      add("lead", s, 24 + scale(root, degree), 2.6, 0.34);
    }
  }
  return out;
}

const freq = (semitones: number) => 55 * 2 ** (semitones / 12);

/** Plays composed bars a little ahead of time. */
export class Music {
  mood: Mood = "menu";
  private bar = 0;
  private step = 0;
  private next = 0;
  private notes: Note[] = [];
  private readonly echo: DelayNode;
  private readonly noise: AudioBuffer;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
    noise: AudioBuffer,
  ) {
    this.noise = noise;
    this.echo = ctx.createDelay(1);
    const back = ctx.createGain();
    back.gain.value = 0.34;
    const wet = ctx.createGain();
    wet.gain.value = 0.4;
    const damp = ctx.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = 2600;
    this.echo.connect(damp).connect(back).connect(this.echo);
    damp.connect(wet).connect(out);
  }

  setMood(m: Mood) {
    if (m === this.mood) return;
    this.mood = m;
    this.bar = 0;
    this.step = 0;
    this.notes = [];
  }

  /** Queue everything due before `until`. */
  schedule(until: number) {
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.05;
    while (this.next < until) {
      const sixteenth = 60 / TEMPO[this.mood] / 4;
      this.echo.delayTime.setValueAtTime(sixteenth * 3, this.next);
      if (this.step === 0) this.notes = composeBar(this.mood, this.bar);
      const swing = this.step % 2 ? sixteenth * 0.08 : 0;
      for (const n of this.notes) if (n.step === this.step) this.play(n, this.next + swing, sixteenth);
      this.next += sixteenth;
      this.step++;
      if (this.step === 16) {
        this.step = 0;
        this.bar++;
      }
    }
  }

  private env(t: number, peak: number, attack: number, hold: number, release: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.setValueAtTime(Math.max(0.0002, peak), t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    return g;
  }

  private tone(type: OscillatorType, f: number, t: number, stop: number, to: AudioNode, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.detune.value = detune;
    o.connect(to);
    o.start(t);
    o.stop(stop);
    return o;
  }

  private hiss(t: number, len: number, type: BiquadFilterType, f: number, g: AudioNode) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const fl = this.ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    s.connect(fl).connect(g);
    s.start(t, (t * 7.3) % 1);
    s.stop(t + len);
  }

  private play(n: Note, t: number, sixteenth: number) {
    const len = n.length * sixteenth;
    const f = freq(n.pitch);
    const lp = (cut: number, q = 1) => {
      const b = this.ctx.createBiquadFilter();
      b.type = "lowpass";
      b.frequency.setValueAtTime(cut, t);
      b.Q.value = q;
      return b;
    };
    if (n.voice === "kick") {
      const g = this.env(t, 0.75 * n.gain, 0.002, 0.05, 0.16);
      const o = this.tone("sine", 150, t, t + 0.3, g);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
      g.connect(this.out);
    } else if (n.voice === "snare") {
      const g = this.env(t, 0.34 * n.gain, 0.001, 0.03, 0.14);
      this.hiss(t, 0.25, "bandpass", 1900, g);
      this.tone("triangle", 190, t, t + 0.1, g);
      g.connect(this.out);
    } else if (n.voice === "hat") {
      const g = this.env(t, 0.13 * n.gain, 0.001, 0.005, 0.045);
      this.hiss(t, 0.08, "highpass", 7800, g);
      g.connect(this.out);
    } else if (n.voice === "bass") {
      const g = this.env(t, 0.3 * n.gain, 0.005, len * 0.7, 0.07);
      const b = lp(1000, 5);
      b.frequency.exponentialRampToValueAtTime(190, t + len + 0.05);
      this.tone("sawtooth", f, t, t + len + 0.2, b);
      this.tone("square", f / 2, t, t + len + 0.2, b, 4);
      b.connect(g).connect(this.out);
    } else if (n.voice === "arp" || n.voice === "lead") {
      const lead = n.voice === "lead";
      const g = this.env(t, (lead ? 0.2 : 0.13) * n.gain, lead ? 0.02 : 0.004, len * 0.4, 0.13);
      const b = lp(lead ? 3200 : 2300, 2);
      this.tone(lead ? "sawtooth" : "square", f, t, t + len + 0.3, b, -5);
      if (lead) this.tone("sawtooth", f, t, t + len + 0.3, b, 9);
      b.connect(g);
      g.connect(this.out);
      g.connect(this.echo);
    } else {
      const g = this.env(t, 0.055 * n.gain * 3, 0.5, Math.max(0.1, len - 1), 0.6);
      const b = lp(900, 0.5);
      for (const d of [-9, 8]) this.tone("sawtooth", f, t, t + len + 0.4, b, d);
      b.connect(g).connect(this.out);
    }
  }
}
