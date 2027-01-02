import { Input } from "./input/input";
import { createWorld } from "./sim/pursuit";
import { RoamWorld } from "./sim/roam";
import { STEP, type World, type GameEvent, type WorldOptions } from "./sim/world";

const MAX_STEPS = 12;

/**
 * The live game. React screens start and stop it; the canvas calls `frame`
 * once per drawn frame. Everything here is plain objects, so nothing
 * re-renders while you drive.
 */
export class Runtime {
  readonly input = new Input();
  world: World | null = null;
  paused = false;
  /** Blend between the last two sim steps, 0 to 1. */
  alpha = 1;
  /** Wall-clock time in the world, for animation. */
  time = 0;
  fps = 60;
  private left = 0;
  private readonly onEvent = new Set<(e: GameEvent, w: World) => void>();
  private readonly onNote = new Set<(text: string, tone: "big" | "good" | "warn", ms: number) => void>();
  private readonly onFrame = new Set<(dt: number) => void>();
  private readonly onWorld = new Set<(w: World | null) => void>();

  start(opts: WorldOptions) {
    this.world = createWorld(opts);
    this.left = 0;
    this.paused = false;
    this.input.flush();
    this.onWorld.forEach((f) => f(this.world));
    return this.world;
  }

  /** The open city being driven, if any. */
  get roam() {
    return this.world instanceof RoamWorld ? this.world : null;
  }

  /** Put a line on the screen while driving. */
  say(text: string, tone: "big" | "good" | "warn", ms = 1800) {
    this.onNote.forEach((f) => f(text, tone, ms));
  }
  notes(f: (text: string, tone: "big" | "good" | "warn", ms: number) => void) {
    this.onNote.add(f);
    return () => void this.onNote.delete(f);
  }

  events(f: (e: GameEvent, w: World) => void) {
    this.onEvent.add(f);
    return () => void this.onEvent.delete(f);
  }
  frames(f: (dt: number) => void) {
    this.onFrame.add(f);
    return () => void this.onFrame.delete(f);
  }
  worlds(f: (w: World | null) => void) {
    this.onWorld.add(f);
    return () => void this.onWorld.delete(f);
  }

  emit(e: GameEvent) {
    const w = this.world;
    if (w) this.onEvent.forEach((f) => f(e, w));
  }

  /** Run as many fixed steps as real time needs. */
  frame(dtRaw: number) {
    const dt = Math.min(dtRaw, 0.1);
    this.fps += (1 / Math.max(dtRaw, 0.001) - this.fps) * 0.06;
    const w = this.world;
    if (w && !this.paused) {
      this.time += dt;
      const controls = this.input.poll();
      if (this.input.take("reset") && w.player && w.phase === "running") w.resetCar(w.player);
      if (this.input.take("use")) this.roam?.use();
      this.left += dt;
      let n = 0;
      while (this.left >= STEP && n < MAX_STEPS) {
        w.step(controls);
        this.left -= STEP;
        n++;
        if (w.events.length) {
          for (const e of w.events.splice(0)) this.emit(e);
        }
      }
      // Too slow to keep up: run in slow motion instead of skipping.
      if (n === MAX_STEPS) this.left = 0;
      this.alpha = this.left / STEP;
    }
    this.onFrame.forEach((f) => f(dt));
  }
}

export const runtime = new Runtime();
