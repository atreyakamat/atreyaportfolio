"use client";

import { useEffect, useRef, useState } from "react";
import { explored } from "@/game/cityLog";
import { CITIES } from "@/game/content/cities";
import { getCity, type CityDef } from "@/game/sim/city";
import { CARDS } from "@/game/sim/roam";
import { HOME, TRACKS } from "@/game/sim/track";
import { cityLog } from "@/game/state/save";
import { useGame } from "@/game/state/store";
import { chart } from "./cityChart";
import StylePicker from "./StylePicker";

/** Where to drive. The city under the cursor plays behind the menu. */
export default function Cities() {
  const save = useGame((s) => s.save);
  const track = useGame((s) => s.settings.track);
  const { go, roam, set, play } = useGame.getState();
  const first = CITIES.find((c) => c.id === track)?.id ?? CITIES[0].id;
  const [shown, setShown] = useState(first);
  const def = CITIES.find((c) => c.id === shown)!;
  return (
    <>
      <section className="screen screen-left flex flex-col gap-5">
        <h1 className="title">Open world</h1>
        <ul className="flex flex-col gap-2">
          {CITIES.map((c) => (
            <li key={c.id}>
              <button className={`option w-full ${c.id === shown ? "border-line!" : ""}`} data-first={c.id === first || undefined} onFocus={() => setShown(c.id)} onPointerEnter={() => setShown(c.id)} onClick={() => roam(c.id)}>
                <span className="flex w-full items-baseline justify-between gap-4">
                  <span className="text-2xl font-bold italic">
                    {c.name}
                    {c.country !== c.name && <span className="ml-2 text-base font-normal text-chalk not-italic">{c.country}</span>}
                  </span>
                  <span className="text-line tabular-nums">{Math.floor(explored(save, c) * 100)}%</span>
                </span>
                <span className="text-base text-chalk">{c.blurb}</span>
              </button>
            </li>
          ))}
        </ul>
        <div>
          <p className="label mb-2">Or drive a closed road</p>
          <div className="flex flex-wrap gap-2">
            {TRACKS.filter((t) => HOME.includes(t.id)).map((t) => (
              <button
                key={t.id}
                className="option"
                onClick={() => {
                  set({ track: t.id });
                  play("drive");
                }}
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>
        <button className="item self-start" onClick={() => go("menu")}>
          Back
        </button>
      </section>
      <aside className="absolute right-8 bottom-8 hidden w-[25rem] flex-col gap-4 bg-asphalt/85 p-5 lg:flex">
        <Preview def={def} />
        <StylePicker />
      </aside>
    </>
  );
}

function Preview({ def }: { def: CityDef }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const log = useGame((s) => cityLog(s.save, def.id));
  useEffect(() => {
    // Building a city takes a moment, so let the list react first.
    const t = setTimeout(() => {
      const g = canvas.current?.getContext("2d");
      if (!g) return;
      const city = getCity(def.id);
      const k = 720 / (def.size * 2);
      g.imageSmoothingQuality = "high";
      g.drawImage(chart(city), (-city.reach + def.size) * k, (-city.reach + def.size) * k, city.cells * 2 * k, city.cells * 2 * k);
    }, 60);
    return () => clearTimeout(t);
  }, [def]);
  return (
    <div>
      <canvas ref={canvas} width={720} height={720} className="aspect-square w-full bg-tarmac" role="img" aria-label={`Map of ${def.name}`} />
      <dl className="mt-3 grid grid-cols-3 text-center tabular-nums">
        {[["Postcards", `${log.cards.length}/${CARDS}`], ["Landmarks", `${log.sights.length}/${def.landmarks.length}`], ["Deliveries", String(log.jobs)]].map(([k, v]) => (
          <div key={k}>
            <dt className="label">{k}</dt>
            <dd className="text-2xl font-bold italic">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
