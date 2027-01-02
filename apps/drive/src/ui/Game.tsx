"use client";

import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { exposeDebug } from "@/game/debug";
import { sound } from "@/game/audio/sound";
import { styleFor } from "@/game/render/places";
import { careerBuild, careerWorld } from "@/game/career";
import { eventInfo } from "@/game/content/career";
import { settle, settleCareer } from "@/game/rules";
import { runtime } from "@/game/runtime";
import type { RoamWorld } from "@/game/sim/roam";
import { getTrack } from "@/game/sim/track";
import type { GameEvent } from "@/game/sim/world";
import { cityLog } from "@/game/state/save";
import { ghostKey, unpack } from "@/game/state/ghosts";
import { activeTrack, currentBuild, useGame } from "@/game/state/store";
import GameCanvas from "./GameCanvas";
import Career from "./Career";
import Garage from "./Garage";
import Hud from "./Hud";
import Menu from "./Menu";
import Pause from "./Pause";
import Results from "./Results";
import Settings from "./Settings";
import { cash } from "./format";
import Cities from "./Cities";
import CityMap from "./CityMap";
import Trouble from "./Trouble";
import TouchControls from "./TouchControls";
import { useTouch } from "./useTouch";
import { parkCar, useMenuInput } from "./useMenuInput";

const activeTrackOnly = (s: Parameters<typeof activeTrack>[0]) => {
  const { track, reverse } = activeTrack(s);
  return { track, reverse };
};

/** Starts a world for each session and hands finished ones to the results. */
function useSessions() {
  const session = useGame((s) => s.session);
  const screen = useGame((s) => s.screen);
  const loaded = useGame((s) => s.loaded);
  useEffect(() => {
    const s = useGame.getState();
    const { laps, difficulty, traffic, damage } = s.settings;
    if (session === 0) return;
    const { track, reverse } = activeTrack(s);
    const event = s.event ? eventInfo(s.event) : undefined;
    const build = s.event ? careerBuild(s.save, s.event, s.entry) : currentBuild(s);
    const saved = s.mode === "trial" && s.settings.ghost ? s.ghosts[ghostKey(getTrack(track, reverse).key, build.body)] : undefined;
    const ghost = saved ? unpack(saved) : null;
    const land = s.mode === "drive" ? getTrack(track).land : null;
    const log = land ? cityLog(s.save, land.def.id) : null;
    runtime.start({ found: log?.cards, sights: log?.sights, spot: log?.spot, mode: s.mode, build, track, reverse, laps, difficulty, traffic: traffic && s.mode !== "trial", ghost, damage, seed: 7 + session, ...(event ? careerWorld(event) : null) });
  }, [session]);

  const { track, reverse } = useGame(useShallow(activeTrackOnly));
  // The menu plays over a race between rivals.
  useEffect(() => {
    if (!loaded || (screen !== "menu" && screen !== "career" && screen !== "cities")) return;
    const build = currentBuild(useGame.getState());
    if (runtime.world?.mode === "attract" && runtime.world.entities[0].build === build && runtime.world.track === getTrack(track, reverse)) return;
    runtime.start({ mode: "attract", traffic: true, seed: 3, build, track, reverse });
  }, [screen, loaded, track, reverse]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = runtime.events((e, w) => {
      // Saved lap by lap, so quitting early never loses a good one.
      if (e.type === "lap" && w.newGhost) useGame.getState().keepGhost(w.track.key, w.newGhost);
      if (runtime.roam) return inTown(e, runtime.roam);
      const done = (e.type === "finish" && e.id === w.player?.id) || e.type === "busted" || e.type === "escaped";
      if (!done) return;
      timer = setTimeout(() => {
        if (runtime.world !== w || useGame.getState().screen !== "game") return;
        const { event, save, finish } = useGame.getState();
        const out = event ? settleCareer(w, save, event) : { ...settle(w, save), save };
        finish(out.result, out.records, out.times, out.save);
      }, 3200);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);
}

/** The open city: note what was found, and go to races from the street. */
function inTown(e: GameEvent, w: RoamWorld) {
  const id = w.city.def.id;
  const s = useGame.getState();
  if (e.type === "enter") {
    parkCar();
    s.play(e.mode, id);
    return;
  }
  const out = s.log(id, e);
  const money = out?.cash ? `  ${out.cash > 0 ? "+" : "-"}${cash(Math.abs(out.cash))}` : "";
  if (e.type === "job") {
    if (e.state === "start") runtime.say(`${e.name}: follow the arrows`, "good", 2600);
    else if (e.state === "late") runtime.say("Too late, delivery lost", "warn", 2200);
    else runtime.say(`Delivered${money}`, "good", 2600);
  } else if (e.type === "camera") runtime.say(out?.note ? `${out.note}${money}` : `Speed camera ${e.speed} km/h`, "good", 2200);
  else if (e.type === "bounty") runtime.say(`Bounty${money}`, "good", 2200);
  else if (e.type === "fine") runtime.say(`Fined${money}`, "warn", 2600);
  else if (out?.note) runtime.say(`${out.note}${money}`, "good", 2400);
}

/** Starts audio on the first key or click, then follows the race. */
function useSound() {
  const { master, music, effects } = useGame((s) => s.settings);
  useEffect(() => sound.setLevels({ master, music, effects }), [master, music, effects]);
  useEffect(() => {
    const unlock = () => sound.unlock();
    const click = (e: Event) => {
      if ((e.target as HTMLElement).closest?.("button")) sound.ui("pick");
    };
    const focus = () => sound.ui("move");
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("touchend", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("click", click);
    window.addEventListener("focusin", focus);
    const offEvents = runtime.events((e, w) => sound.onEvent(e, w));
    const offFrames = runtime.frames(() => {
      const s = useGame.getState();
      sound.update(runtime.world, {
        paused: runtime.paused || s.screen === "results",
        garage: s.screen === "garage",
        rain: styleFor(s.settings.style, activeTrack(s).track).rain,
      });
    });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchend", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("click", click);
      window.removeEventListener("focusin", focus);
      offEvents();
      offFrames();
    };
  }, []);
}

/** three.js needs WebGL 2. Without it the page would stay black. */
function canDraw() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

export default function Game() {
  const [drawable] = useState(canDraw);
  const [manual] = useState(() => new URLSearchParams(window.location.search).has("manual"));
  const screen = useGame((s) => s.screen);
  const keys = useGame((s) => s.settings.keys);
  const touch = useTouch();
  useSessions();
  useMenuInput();
  useSound();
  useEffect(() => {
    runtime.input.keys = keys;
  }, [keys]);
  useEffect(() => {
    useGame.getState().load();
    const off = runtime.input.attach(window);
    exposeDebug();
    return off;
  }, []);
  if (!drawable) {
    return <Trouble title="This browser cannot draw the game" text="Kerbline needs WebGL 2. Update your browser, or turn on hardware acceleration in its settings, then reload." />;
  }
  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-black" data-touch={touch || undefined}>
      <GameCanvas manual={manual} />
      {screen === "menu" && <Menu />}
      {screen === "career" && <Career />}
      {screen === "cities" && <Cities />}
      {screen === "game" && <Hud />}
      {touch && <TouchControls />}
      {screen === "map" && <CityMap />}
      {screen === "paused" && <Pause />}
      {screen === "settings" && <Settings />}
      {screen === "results" && <Results />}
      {screen === "garage" && <Garage />}
    </main>
  );
}
