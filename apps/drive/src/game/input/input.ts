import { clamp } from "../sim/math";
import { idleControls, type Controls } from "../sim/vehicle";

export type Action =
  | "throttle"
  | "brake"
  | "left"
  | "right"
  | "handbrake"
  | "nitro"
  | "camera"
  | "lookBack"
  | "reset"
  | "use"
  | "map"
  | "pause";

export type KeyMap = Record<Action, string[]>;

export const ACTIONS: { id: Action; name: string; pad: string }[] = [
  { id: "throttle", name: "Accelerate", pad: "RT" },
  { id: "brake", name: "Brake / reverse", pad: "LT" },
  { id: "left", name: "Steer left", pad: "Left stick" },
  { id: "right", name: "Steer right", pad: "Left stick" },
  { id: "handbrake", name: "Handbrake / drift", pad: "A" },
  { id: "nitro", name: "Nitro", pad: "B or RB" },
  { id: "camera", name: "Change camera", pad: "Y" },
  { id: "lookBack", name: "Look back", pad: "LB" },
  { id: "reset", name: "Put car back on road", pad: "Back" },
  { id: "use", name: "Enter event (open world)", pad: "D-pad up" },
  { id: "map", name: "Map (open world)", pad: "D-pad down" },
  { id: "pause", name: "Pause", pad: "Start" },
];

export const DEFAULT_KEYS: KeyMap = {
  throttle: ["KeyW", "ArrowUp"],
  brake: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  handbrake: ["Space", ""],
  nitro: ["ShiftLeft", "ShiftRight"],
  camera: ["KeyC", ""],
  lookBack: ["KeyB", ""],
  reset: ["KeyR", ""],
  use: ["KeyE", "Enter"],
  map: ["KeyM", "Tab"],
  pause: ["Escape", "KeyP"],
};

export function keyName(code: string) {
  if (!code) return "";
  const named: Record<string, string> = {
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    ShiftLeft: "Left Shift",
    ShiftRight: "Right Shift",
    ControlLeft: "Left Ctrl",
    ControlRight: "Right Ctrl",
    AltLeft: "Left Alt",
    AltRight: "Right Alt",
    Escape: "Esc",
  };
  return named[code] ?? code.replace(/^Key|^Digit/, "").replace("Numpad", "Num ");
}

const deadzone = (v: number, dz = 0.14) =>
  Math.abs(v) < dz ? 0 : (Math.sign(v) * (Math.abs(v) - dz)) / (1 - dz);

/** Standard gamepad mapping, as plain data so it can be tested. */
export interface PadState {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

export function padControls(pad: PadState): Controls {
  const btn = (i: number) => pad.buttons[i]?.value ?? 0;
  const dpad = btn(15) - btn(14);
  const stick = deadzone(pad.axes[0] ?? 0);
  // A gentle curve gives fine control near the middle.
  const steer = Math.sign(stick) * Math.pow(Math.abs(stick), 1.35);
  return {
    throttle: btn(7),
    brake: btn(6),
    steer: clamp(dpad !== 0 ? dpad : steer, -1, 1),
    handbrake: btn(0) > 0.5,
    nitro: btn(1) > 0.5 || btn(5) > 0.5 || btn(2) > 0.5,
  };
}

export type PadNav = "up" | "down" | "left" | "right" | "accept" | "back" | "pause" | "camera" | "reset" | "use" | "map";

/** Reads keyboard and gamepad. One instance for the whole app. */
export class Input {
  keys: KeyMap = DEFAULT_KEYS;
  readonly controls: Controls = idleControls();
  /** What the on-screen buttons of a phone or tablet are holding. */
  readonly touch: Controls = idleControls();
  lookBack = false;
  /** Used by tests and the browser check to drive without keys. */
  override: Controls | null = null;
  usingPad = false;
  private down = new Set<string>();
  private pressed = new Set<Action>();
  private padHeld: Partial<Record<PadNav, number>> = {};
  private detach: (() => void) | null = null;

  attach(target: Window) {
    this.detach?.();
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      this.usingPad = false;
      this.down.add(e.code);
      for (const a of Object.keys(this.keys) as Action[]) {
        if (this.keys[a].includes(e.code)) this.pressed.add(a);
      }
    };
    const onUp = (e: KeyboardEvent) => this.down.delete(e.code);
    const clear = () => {
      this.down.clear();
      this.releaseTouch();
    };
    target.addEventListener("keydown", onDown);
    target.addEventListener("keyup", onUp);
    target.addEventListener("blur", clear);
    this.detach = () => {
      target.removeEventListener("keydown", onDown);
      target.removeEventListener("keyup", onUp);
      target.removeEventListener("blur", clear);
    };
    return this.detach;
  }

  private held(a: Action) {
    return this.keys[a].some((k) => k !== "" && this.down.has(k));
  }

  releaseTouch() {
    Object.assign(this.touch, idleControls());
  }

  /** True once per press. */
  take(a: Action) {
    return this.pressed.delete(a);
  }

  press(a: Action) {
    this.pressed.add(a);
  }

  flush() {
    this.pressed.clear();
  }

  private pad(): Gamepad | null {
    if (typeof navigator === "undefined" || !navigator.getGamepads) return null;
    for (const p of navigator.getGamepads()) if (p?.connected && p.mapping === "standard") return p;
    return null;
  }

  poll(): Controls {
    const c = this.controls;
    c.throttle = this.held("throttle") ? 1 : 0;
    c.brake = this.held("brake") ? 1 : 0;
    c.steer = (this.held("right") ? 1 : 0) - (this.held("left") ? 1 : 0);
    c.handbrake = this.held("handbrake");
    c.nitro = this.held("nitro");
    this.lookBack = this.held("lookBack");
    const pad = this.pad();
    if (pad) {
      const p = padControls(pad);
      if (p.throttle > 0.05 || p.brake > 0.05 || Math.abs(p.steer) > 0.05 || p.handbrake || p.nitro) this.usingPad = true;
      c.throttle = Math.max(c.throttle, p.throttle);
      c.brake = Math.max(c.brake, p.brake);
      if (Math.abs(p.steer) > Math.abs(c.steer)) c.steer = p.steer;
      c.handbrake ||= p.handbrake;
      c.nitro ||= p.nitro;
      this.lookBack ||= (pad.buttons[4]?.value ?? 0) > 0.5;
    }
    const t = this.touch;
    c.throttle = Math.max(c.throttle, t.throttle);
    c.brake = Math.max(c.brake, t.brake);
    if (Math.abs(t.steer) > Math.abs(c.steer)) c.steer = t.steer;
    c.handbrake ||= t.handbrake;
    c.nitro ||= t.nitro;
    if (this.override) Object.assign(c, this.override);
    return c;
  }

  /** Menu moves from the pad: fires on press, then repeats while held. */
  pollNav(now: number): PadNav[] {
    const pad = this.pad();
    if (!pad) return [];
    const b = (i: number) => (pad.buttons[i]?.value ?? 0) > 0.5;
    const state: Record<PadNav, boolean> = {
      up: b(12) || pad.axes[1] < -0.55,
      down: b(13) || pad.axes[1] > 0.55,
      left: b(14) || pad.axes[0] < -0.55,
      right: b(15) || pad.axes[0] > 0.55,
      accept: b(0),
      back: b(1),
      pause: b(9),
      camera: b(3),
      reset: b(8),
      use: b(12),
      map: b(13),
    };
    const out: PadNav[] = [];
    for (const k of Object.keys(state) as PadNav[]) {
      const next = this.padHeld[k];
      if (!state[k]) delete this.padHeld[k];
      else if (next === undefined) {
        this.padHeld[k] = now + 380;
        out.push(k);
      } else if (now >= next && ["up", "down", "left", "right"].includes(k)) {
        this.padHeld[k] = now + 110;
        out.push(k);
      }
    }
    return out;
  }
}
