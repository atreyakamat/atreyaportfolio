"use client";

import { useEffect } from "react";
import { runtime } from "@/game/runtime";
import { currentBuild, useGame } from "@/game/state/store";
import { focusFirst, markKeyboard, moveFocus, type Dir } from "./nav";

const ARROWS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

export function pauseGame() {
  const s = useGame.getState();
  if (s.screen !== "game" || runtime.world?.phase === "over") return;
  runtime.paused = true;
  parkCar();
  s.go("paused");
}

/** Save where the car stands in the open city. */
export function parkCar() {
  const w = runtime.roam;
  if (!w || w.pursuit) return;
  const { x, z, heading } = w.player!.vehicle;
  useGame.getState().park(w.city.def.id, { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, heading: Math.round(heading * 100) / 100 });
}

export function openMap() {
  if (!runtime.roam) return;
  runtime.paused = true;
  useGame.getState().go("map");
}

export function resumeGame() {
  const s = useGame.getState();
  const w = runtime.roam;
  // Back from the garage in another car: carry on from the same spot in it.
  if (w && !w.pursuit && w.player!.build !== currentBuild(s)) {
    parkCar();
    s.roam(w.city.def.id);
    return;
  }
  runtime.paused = false;
  runtime.input.flush();
  useGame.getState().go("game");
}

function goBack() {
  const s = useGame.getState();
  if (s.screen === "game") pauseGame();
  else if (s.screen === "paused" || s.screen === "map") resumeGame();
  else if (s.screen === "garage" || s.screen === "settings") s.back();
  else if (s.screen === "results") {
    if (s.town) s.roam(s.town);
    else s.go(s.event ? "career" : "menu");
  }
  else if (s.screen === "career" || s.screen === "cities") s.go("menu");
}

/** Keyboard and gamepad for every screen that is not the race itself. */
export function useMenuInput() {
  const screen = useGame((s) => s.screen);

  useEffect(() => {
    if (screen === "game") return;
    const t = setTimeout(focusFirst, 30);
    return () => clearTimeout(t);
  }, [screen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The key-binding screen takes the next key for itself.
      if (e.defaultPrevented) return;
      const s = useGame.getState();
      const isPause = e.code === "Escape" || (s.settings.keys.pause.includes(e.code) && (s.screen === "game" || s.screen === "paused"));
      if (isPause) {
        e.preventDefault();
        if (!e.repeat) goBack();
        return;
      }
      if (s.screen === "game") {
        // Stop the page from scrolling or clicking while driving.
        if (e.code === "Space" || e.code === "Tab" || e.code in ARROWS) e.preventDefault();
        return;
      }
      if (s.screen === "map" && s.settings.keys.map.includes(e.code)) {
        e.preventDefault();
        if (!e.repeat) resumeGame();
        return;
      }
      if (e.code in ARROWS) {
        e.preventDefault();
        markKeyboard(true);
        moveFocus(ARROWS[e.code]);
      } else if (e.code === "Tab") markKeyboard(true);
    };
    const onPointer = () => markKeyboard(false);
    const onHide = () => {
      if (document.hidden) pauseGame();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", onPointer);
    window.addEventListener("blur", pauseGame);
    document.addEventListener("visibilitychange", onHide);
    const off = runtime.frames(() => {
      for (const n of runtime.input.pollNav(performance.now())) {
        const s = useGame.getState().screen;
        if (s === "game") {
          if (n === "pause") pauseGame();
          else if (n === "camera") runtime.input.press("camera");
          else if (n === "reset") runtime.input.press("reset");
          else if (n === "use") runtime.input.press("use");
          else if (n === "map") runtime.input.press("map");
          continue;
        }
        markKeyboard(true);
        if (n === "accept") (document.activeElement as HTMLElement | null)?.click();
        else if (n === "back" || n === "pause") goBack();
        else if (n !== "camera" && n !== "reset" && n !== "use" && n !== "map") moveFocus(n);
      }
      if (useGame.getState().screen === "game" && runtime.input.take("map")) openMap();
    });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("blur", pauseGame);
      document.removeEventListener("visibilitychange", onHide);
      off();
    };
  }, []);
}
