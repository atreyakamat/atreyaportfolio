"use client";

import { useEffect, useRef } from "react";
import { runtime } from "@/game/runtime";
import { CARDS, starsFor, type Marker } from "@/game/sim/roam";
import { cityLog } from "@/game/state/save";
import { useGame } from "@/game/state/store";
import { chart, drawCar, drawMark, drawRoute, MARK } from "./cityChart";
import { resumeGame } from "./useMenuInput";

const GROUPS: [Marker["kind"], string][] = [["race", "Street race"], ["trial", "Time trial"], ["pursuit", "Police chase"], ["job", "Nearest delivery"], ["camera", "Nearest speed camera"]];

/** The whole city. Pick a place to be led to, or go straight to a landmark already seen. */
export default function CityMap() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const w = runtime.roam;
  const log = useGame((s) => cityLog(s.save, w?.city.def.id ?? ""));

  useEffect(() => {
    const c = canvas.current;
    const w = runtime.roam;
    if (!c || !w) return;
    const { city, roam } = w;
    const size = 1100;
    c.width = c.height = size;
    const g = c.getContext("2d")!;
    const k = size / (city.def.size * 2);
    g.setTransform(k, 0, 0, k, size / 2, size / 2);
    g.imageSmoothingQuality = "high";
    g.drawImage(chart(city), -city.reach, -city.reach, city.cells * 2, city.cells * 2);
    drawRoute(g, roam.route, 12);
    const at = (v: number) => v * k + size / 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.font = '700 21px "Arial Narrow", Arial, sans-serif';
    g.textAlign = "center";
    g.lineWidth = 6;
    g.lineJoin = "round";
    g.strokeStyle = "#14171c";
    for (const q of city.def.quarters) {
      g.fillStyle = "#aeb4b8";
      g.strokeText(q.name, at(q.x), at(q.z));
      g.fillText(q.name, at(q.x), at(q.z));
    }
    // Postcards stay a secret until you are close.
    const me = w.player!.vehicle;
    for (const m of roam.markers) if (m.kind !== "card" || Math.hypot(m.x - me.x, m.z - me.z) < 220) drawMark(g, m.kind, at(m.x), at(m.z), m.kind === "card" ? 11 : 14, m.kind === "sight" && !log.sights.includes(m.id));
    const to = roam.job ?? roam.goal;
    if (to) drawMark(g, "goal", at(to.x), at(to.z), 15);
    drawCar(g, at(me.x), at(me.z), Math.PI - me.heading, 20, "#ffc21a");
  }, [log]);

  if (!w) return null;
  const { city, roam } = w;
  const me = w.player!.vehicle;
  const nearest = (kind: Marker["kind"]) => roam.markers.filter((m) => m.kind === kind).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
  const lead = (m: { x: number; z: number; name: string }) => {
    // Lead to the road beside it, not into the building.
    const s = city.locate(m.x, m.z);
    const p = s.chain.at(s.s);
    w.setGoal({ x: p.x, z: p.z, name: m.name });
    resumeGame();
  };
  const busy = !!w.pursuit || !!roam.job;
  const stars = log.cameras.reduce((a, v) => a + starsFor(v), 0);
  return (
    <section className="screen flex flex-col gap-8 bg-asphalt/95 lg:flex-row">
      <div className="flex w-full shrink-0 flex-col gap-5 lg:w-[25rem]">
        <div>
          <h1 className="title">{city.def.name}</h1>
          <p className="mt-2 text-lg text-chalk tabular-nums">
            {log.cards.length} of {CARDS} postcards, {stars} of 15 camera stars, {log.jobs} {log.jobs === 1 ? "delivery" : "deliveries"}
          </p>
        </div>
        <div>
          <h2 className="label mb-2">Show me the way to</h2>
          <div className="flex flex-col gap-2">
            {GROUPS.map(([kind, name], i) => {
              const m = nearest(kind);
              return (
                m && (
                  <button key={kind} className="option w-full disabled:opacity-45" data-first={i === 0 || undefined} disabled={!!roam.job} onClick={() => lead(m)}>
                    <span className="flex items-center gap-3 text-xl">
                      <span className="grid h-6 w-6 place-items-center rounded-full text-base font-bold text-asphalt" style={{ background: MARK[kind].color }} aria-hidden>
                        {MARK[kind].sign}
                      </span>
                      {name}
                    </span>
                  </button>
                )
              );
            })}
          </div>
        </div>
        <div>
          <h2 className="label mb-2">Landmarks</h2>
          <ul className="flex flex-col gap-2">
            {city.def.landmarks.map((l) => (
              <li key={l.id} className="flex gap-2">
                <button className="option grow disabled:opacity-45" disabled={!!roam.job} onClick={() => lead(l)}>
                  <span className="text-lg">{l.name}</span>
                </button>
                {log.sights.includes(l.id) && (
                  <button
                    className="option disabled:opacity-45"
                    disabled={busy}
                    onClick={() => {
                      w.travel(l.x, l.z);
                      resumeGame();
                    }}
                  >
                    <span className="text-lg">
                      Go now<span className="sr-only"> to {l.name}</span>
                    </span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
        <button className="item self-start" onClick={resumeGame}>
          Back to the road
        </button>
      </div>
      <div className="flex grow items-start justify-center lg:sticky lg:top-0">
        <canvas ref={canvas} className="aspect-square max-h-[88vh] w-full max-w-[88vh]" role="img" aria-label={`Map of ${city.def.name}`} />
      </div>
    </section>
  );
}
