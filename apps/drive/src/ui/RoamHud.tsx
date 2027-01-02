"use client";

import { useEffect, useRef } from "react";
import { keyName } from "@/game/input/input";
import { runtime } from "@/game/runtime";
import type { City } from "@/game/sim/city";
import { useGame } from "@/game/state/store";
import { chart, drawCar, drawMark, drawRoute } from "./cityChart";
import { cash } from "./format";

const SIZE = 216;
const VERB: Record<string, string> = { race: "enter the street race", trial: "start the time trial", pursuit: "start a police chase", job: "take the delivery" };

/** Round map that turns with the car, plus prompts and goals for the open city. */
export default function RoamHud({ city }: { city: City }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const prompt = useRef<HTMLParagraphElement>(null);
  const key = useRef<HTMLElement>(null);
  const what = useRef<HTMLSpanElement>(null);
  const goal = useRef<HTMLParagraphElement>(null);
  const place = useRef<HTMLParagraphElement>(null);
  const money = useRef<HTMLSpanElement>(null);
  const keys = useGame((s) => s.settings.keys);

  useEffect(() => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const c = canvas.current;
    if (!c) return;
    c.width = c.height = SIZE * ratio;
    const g = c.getContext("2d")!;
    const picture = chart(city);
    const text = (el: HTMLElement | null, v: string) => {
      if (el && el.textContent !== v) el.textContent = v;
    };
    let wait = 0;
    let zoom = 0.62;
    return runtime.frames((dt) => {
      wait -= dt;
      if (wait > 0) return;
      wait = 1 / 40;
      const w = runtime.roam;
      if (!w) return;
      const me = w.player!.vehicle;
      const { roam } = w;
      // Look further ahead at speed.
      zoom += ((me.speed > 28 ? 0.42 : 0.62) - zoom) * 0.05;
      const half = SIZE / 2;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, SIZE, SIZE);
      g.save();
      g.beginPath();
      g.arc(half, half, half - 3, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = "#161a1f";
      g.fillRect(0, 0, SIZE, SIZE);
      g.save();
      g.translate(half, half * 1.25);
      // Heading 0 is down on the map, so half a turn puts it up.
      g.rotate(me.heading + Math.PI);
      g.scale(zoom, zoom);
      g.translate(-me.x, -me.z);
      g.drawImage(picture, -city.reach, -city.reach, city.cells * 2, city.cells * 2);
      drawRoute(g, roam.route, 7);
      for (const e of w.entities) {
        if (!e.active || e.kind === "player") continue;
        g.beginPath();
        g.arc(e.vehicle.x, e.vehicle.z, e.kind === "cop" ? 8 : 4, 0, Math.PI * 2);
        g.fillStyle = e.kind === "cop" ? "#ff3b2f" : "#5f6a75";
        g.fill();
      }
      g.restore();
      const s = Math.sin(me.heading + Math.PI);
      const k = Math.cos(me.heading + Math.PI);
      const at = (x: number, z: number, stick: boolean) => {
        const dx = (x - me.x) * zoom;
        const dz = (z - me.z) * zoom;
        let px = k * dx - s * dz;
        let py = s * dx + k * dz + half * 0.25;
        const d = Math.hypot(px, py);
        if (d > half - 14) {
          if (!stick) return null;
          px *= (half - 14) / d;
          py *= (half - 14) / d;
        }
        return [half + px, half + py] as const;
      };
      for (const m of roam.markers) {
        if (m.kind === "camera" || (m.kind === "card" && Math.hypot(m.x - me.x, m.z - me.z) > 130)) continue;
        const p = at(m.x, m.z, false);
        if (p) drawMark(g, m.kind, p[0], p[1], m.kind === "card" || m.kind === "sight" ? 6 : 8);
      }
      const to = roam.job ?? roam.goal;
      if (to) {
        const p = at(to.x, to.z, true)!;
        drawMark(g, "goal", p[0], p[1], 8);
      }
      drawCar(g, half, half * 1.25, 0, 10, "#ffc21a");
      g.restore();
      g.beginPath();
      g.arc(half, half, half - 2.5, 0, Math.PI * 2);
      g.lineWidth = 4;
      g.strokeStyle = w.pursuit ? "#e5322d" : "#14171c";
      g.stroke();

      if (prompt.current) prompt.current.style.opacity = roam.at ? "1" : "0";
      if (roam.at) {
        const tap = !!document.querySelector("main[data-touch]");
        text(key.current, tap ? "Enter" : runtime.input.usingPad ? "D-pad up" : keyName(keys.use.find(Boolean) ?? ""));
        text(what.current, ` to ${VERB[roam.at.kind]}`);
      }
      const left = to ? Math.hypot(to.x - me.x, to.z - me.z) : 0;
      const far = left > 950 ? `${(left / 1000).toFixed(1)} km` : `${Math.round(left / 10) * 10} m`;
      text(goal.current, roam.job ? `${roam.job.name}  ${Math.ceil(roam.job.left)} s  ${far}` : roam.goal ? `${roam.goal.name}  ${far}` : "");
      if (goal.current) goal.current.style.color = roam.job && roam.job.left < 10 ? "#ff8a7a" : "";
      text(place.current, roam.quarter);
      text(money.current, cash(useGame.getState().save.cash));
    });
  }, [city, keys]);

  return (
    <>
      <div className="hud-place absolute top-6 left-8">
        <p className="text-3xl leading-none font-bold italic">{city.def.name}</p>
        <p ref={place} className="mt-1 text-xl" />
      </div>
      <p className="hud-timer absolute top-6 right-8 text-3xl leading-none font-bold text-line italic tabular-nums">
        <span ref={money} />
      </p>
      <p ref={goal} className="roam-goal absolute bottom-[15.6rem] left-7 text-xl font-bold tabular-nums" />
      <canvas ref={canvas} className="roam-map absolute bottom-6 left-7" style={{ width: SIZE, height: SIZE }} />
      <p ref={prompt} className="roam-prompt absolute inset-x-0 bottom-10 mx-auto w-fit text-3xl font-bold italic opacity-0 transition-opacity">
        Press <strong ref={key} className="text-line" />
        <span ref={what} />
      </p>
    </>
  );
}
