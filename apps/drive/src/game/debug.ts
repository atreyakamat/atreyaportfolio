import { advance } from "@react-three/fiber";
import { PerspectiveCamera } from "three";
import { Driver } from "./sim/ai";
import { makeRng } from "./sim/math";
import { Path } from "./sim/path";
import { STEP } from "./sim/world";
import type { Stage } from "./render/stage";
import { sound } from "./audio/sound";
import { runtime } from "./runtime";
import { useGame } from "./state/store";
import { focusGarage } from "../ui/garageFocus";

/** The stage on screen, for screenshots only. */
export const debugStage: { current: Stage | null } = { current: null };

/**
 * Hook for the browser check in scripts/shot.mjs. Open the game with ?manual
 * and nothing moves until `frame` is called, so slow machines still get
 * correct pictures. Not used by the game itself.
 */
export function exposeDebug() {
  if (!new URLSearchParams(window.location.search).has("manual")) return;
  const bot = new Driver(makeRng(2));
  let clock = 0;
  let trip: { world: unknown; path: Path } | null = null;
  const api = {
    runtime,
    sound,
    useGame,
    /** Draw one frame, `dt` seconds after the last. */
    frame(dt = 1 / 60) {
      clock += dt;
      const info = debugStage.current?.gl.info;
      if (info) {
        info.autoReset = false;
        info.reset();
      }
      advance(clock, true);
    },
    info() {
      const r = debugStage.current?.gl.info;
      return { calls: r?.render.calls, triangles: r?.render.triangles, programs: r?.programs?.length, toneMapping: debugStage.current?.gl.toneMapping, memory: { ...r?.memory } };
    },
    /** The stage and a spare camera, for timing. */
    stage() {
      return { stage: debugStage.current, cam: new PerspectiveCamera() };
    },
    /** Look at the player's car from an angle around it, in degrees. */
    orbit(deg: number | null, dist = 6, height = 1.6, fov = 40) {
      const rig = debugStage.current?.rig;
      if (!rig) return;
      rig.override =
        deg === null
          ? null
          : (cam, p) => {
              const a = p.heading + (deg * Math.PI) / 180;
              cam.position.set(p.x + Math.sin(a) * dist, p.y + height, p.z + Math.cos(a) * dist);
              cam.fov = fov;
              cam.lookAt(p.x, p.y + 0.55, p.z);
              cam.updateProjectionMatrix();
            };
    },
    /** Point the garage camera. */
    garage: focusGarage,
    /** Look from one place to another, in world metres. */
    look(from: [number, number, number] | null, to: [number, number, number] = [0, 0, 0], fov = 60) {
      const rig = debugStage.current?.rig;
      if (!rig) return;
      rig.override = from
        ? (cam) => {
            cam.position.set(...from);
            cam.fov = fov;
            cam.lookAt(...to);
            cam.updateProjectionMatrix();
          }
        : null;
    },
    /** Let the AI drive the player's car for a while, without drawing. */
    autopilot(seconds: number) {
      const w = runtime.world;
      const p = w?.player;
      if (!w || !p) return;
      const town = runtime.roam;
      for (let t = 0; t < seconds; t += STEP) {
        if (town) {
          // In a city it follows the marked route, or drives to a far junction.
          const v = p.vehicle;
          if (trip?.world !== w || trip.path.left < 20) {
            const { net } = town.city;
            const to = town.roam.job ?? town.roam.goal ?? net.nodes[Math.floor((v.x * 7 + v.z * 13 + 1e5) % net.nodes.length)];
            trip = { world: w, path: new Path([[v.x, v.z], ...net.route(v.x, v.z, to.x, to.z)], town.city.def.drive === "left" ? -2.4 : 2.4) };
          }
          const at = trip.path.follow(v, 8);
          w.step(bot.steerTo(v, at.x, at.z, Math.min(28, at.limit), STEP));
          for (const e of w.events.splice(0)) runtime.emit(e);
          if (runtime.world !== w) return;
          continue;
        }
        const c = w.phase === "running" ? bot.race(p.vehicle, w.track, w.entities, STEP, true) : bot.controls;
        w.step(c);
        for (const e of w.events.splice(0)) runtime.emit(e);
      }
    },
  };
  (window as unknown as { kerbline: typeof api }).kerbline = api;
}
