"use client";

import { useEffect, useState, type PointerEvent } from "react";
import type { Action } from "@/game/input/input";
import { clamp } from "@/game/sim/math";
import { runtime } from "@/game/runtime";
import { useGame } from "@/game/state/store";
import { openMap, pauseGame } from "./useMenuInput";

type Held = "throttle" | "brake" | "handbrake" | "nitro";

const capture = (e: PointerEvent<HTMLElement>) => {
  e.preventDefault();
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // The finger may already be gone.
  }
};

function hold(what: Held, on: boolean) {
  const t = runtime.input.touch;
  if (what === "throttle" || what === "brake") t[what] = on ? 1 : 0;
  else t[what] = on;
}

function Pedal({ what, name }: { what: Held; name: string }) {
  const [down, setDown] = useState(false);
  const set = (on: boolean) => {
    setDown(on);
    hold(what, on);
  };
  return (
    <button
      className={`pad pad-${what} ${down ? "pad-down" : ""}`}
      onPointerDown={(e) => {
        capture(e);
        set(true);
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
    >
      {name}
    </button>
  );
}

/** One wide strip: the further the thumb from its middle, the harder the turn. */
function Steer() {
  const [at, setAt] = useState(0);
  const turn = (v: number) => {
    setAt(v);
    runtime.input.touch.steer = v;
  };
  const from = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    turn(clamp((e.clientX - (box.left + box.width / 2)) / (box.width * 0.36), -1, 1));
  };
  return (
    <div
      className="steer"
      onPointerDown={(e) => {
        capture(e);
        from(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && from(e)}
      onPointerUp={() => turn(0)}
      onPointerCancel={() => turn(0)}
      onLostPointerCapture={() => turn(0)}
    >
      <span aria-hidden>◀</span>
      <i style={{ transform: `translateX(${at * 3.5}rem)` }} />
      <span aria-hidden>▶</span>
    </div>
  );
}

const tap = (a: Action) => () => runtime.input.press(a);

function Driving() {
  const mode = useGame((s) => s.mode);
  // Let go of everything when the buttons leave the screen.
  useEffect(() => () => runtime.input.releaseTouch(), []);
  return (
    <div className="touch-layer">
      <div className="touch-top">
        <button className="pad pad-small" onClick={pauseGame}>Pause</button>
        <button className="pad pad-small" onClick={tap("camera")}>View</button>
        <button className="pad pad-small" onClick={tap("reset")}>Reset</button>
        {mode === "drive" && (
          <>
            <button className="pad pad-small" onClick={openMap}>Map</button>
            <button className="pad pad-small" onClick={tap("use")}>Enter</button>
          </>
        )}
      </div>
      <Steer />
      <div className="pedals">
        <Pedal what="nitro" name="Nitro" />
        <Pedal what="handbrake" name="Drift" />
        <Pedal what="brake" name="Brake" />
        <Pedal what="throttle" name="Gas" />
      </div>
    </div>
  );
}

/** On-screen driving controls, and the nudge to turn a phone sideways. */
export default function TouchControls() {
  const screen = useGame((s) => s.screen);
  const [tall, setTall] = useState(() => window.matchMedia("(orientation: portrait)").matches);
  useEffect(() => {
    const m = window.matchMedia("(orientation: portrait)");
    const change = () => setTall(m.matches);
    m.addEventListener("change", change);
    return () => m.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (tall && screen === "game") pauseGame();
  }, [tall, screen]);
  if (tall && (screen === "paused" || screen === "game")) {
    return (
      <p className="turn" role="status">
        Turn your phone sideways to drive
      </p>
    );
  }
  return screen === "game" ? <Driving /> : null;
}
