"use client";

import { useState } from "react";
import { carsFor, chapterOpen, currentChapter, eventOpen, goalText, winsIn } from "@/game/career";
import { CHAPTERS, WINS_FOR_DUEL, type CareerEvent } from "@/game/content/career";
import { bodyInfo, PARTS } from "@/game/content/cars";
import { trackLabel } from "@/game/sim/track";
import { useGame } from "@/game/state/store";
import { cash, clock } from "./format";

const KIND: Record<CareerEvent["kind"], string> = { race: "Race", trial: "Time trial", pursuit: "Police escape", duel: "Rival race" };

export default function Career() {
  const save = useGame((s) => s.save);
  const difficulty = useGame((s) => s.settings.difficulty);
  const entry = useGame((s) => s.entry);
  const { go, playEvent } = useGame.getState();
  const [n, setN] = useState(() => currentChapter(save));
  const chapter = CHAPTERS[n - 1];
  const cars = carsFor(save, chapter.cls, chapter.loan);
  const [pick, setPick] = useState(entry ?? save.current);
  const car = cars.find((c) => c.id === pick) ?? cars[0];
  const { rival } = chapter;
  const wins = winsIn(save, n);
  const duel = chapter.events.find((e) => e.kind === "duel")!;
  const beaten = save.career.includes(duel.id);

  return (
    <>
      <section className="screen screen-left flex flex-col gap-5">
        <h1 className="title">Career</h1>
        <div role="group" aria-label="Chapter" className="flex flex-wrap gap-x-6">
          {CHAPTERS.map((c) => {
            const open = chapterOpen(save, c.n);
            return (
              <button key={c.n} className={`tab ${c.n === n ? "tab-on" : ""} ${open ? "" : "opacity-45"}`} aria-pressed={c.n === n} onClick={() => setN(c.n)}>
                {c.n}
                <span className="sr-only">{open ? ` ${c.title}` : ` ${c.title}, locked`}</span>
              </button>
            );
          })}
        </div>
        <div>
          <h2 className="text-3xl leading-tight font-bold italic">{chapter.title}</h2>
          <p className="text-lg text-chalk">
            {chapterOpen(save, n) ? `Class ${chapter.cls}. ${chapter.intro}` : `Beat ${CHAPTERS[n - 2].rival.name} to open this chapter.`}
          </p>
        </div>
        {chapterOpen(save, n) && (
          <fieldset>
            <legend className="label mb-2">Your car</legend>
            <div className="flex flex-wrap gap-2">
              {cars.map((c) => (
                <button key={c.id} className={`option ${c.id === car.id ? "option-on" : ""}`} aria-pressed={c.id === car.id} onClick={() => setPick(c.id)}>
                  {bodyInfo(c.id).name}
                  {c.loan && <span className="text-sm opacity-75">On loan, free</span>}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <ul className="flex flex-col gap-2">
          {chapter.events.map((e, i) => {
            const open = eventOpen(save, e);
            const won = save.career.includes(e.id);
            const next = open && !won && chapter.events.findIndex((x) => eventOpen(save, x) && !save.career.includes(x.id)) === i;
            const part = e.part && PARTS.find((p) => p.id === e.part!.id)!;
            const prize = e.kind === "duel" ? `${cash(e.cash)} and the ${bodyInfo(rival.car).name}` : `${cash(e.cash)}${part ? ` and ${part.name.toLowerCase()} level ${e.part!.level}` : ""}`;
            return (
              <li key={e.id}>
                <button className="option w-full disabled:cursor-default disabled:opacity-45" disabled={!open} data-first={next || undefined} onClick={() => playEvent(e.id, car.id)}>
                  <span className="flex w-full items-baseline justify-between gap-4">
                    <span className="text-xl font-bold italic">{e.name}</span>
                    <span className={won ? "font-bold text-[#7be08a]" : "text-line tabular-nums"}>{won ? "Won" : prize}</span>
                  </span>
                  <span className="text-base text-chalk">
                    {KIND[e.kind]} on {trackLabel(e.track, e.reverse)}. {goalText(e, difficulty, clock)}.
                  </span>
                  {!open && e.kind === "duel" && chapterOpen(save, n) && (
                    <span className="text-base text-chalk">
                      Win {WINS_FOR_DUEL - wins} more {WINS_FOR_DUEL - wins === 1 ? "event" : "events"} first.
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <button className="item self-start" onClick={() => go("menu")}>
          Back
        </button>
      </section>
      <aside className="absolute right-8 bottom-8 hidden w-[25rem] bg-asphalt/85 p-5 lg:block" aria-label="Rival">
        <p className="label">{beaten ? "Beaten" : "Rival"}</p>
        <h2 className="text-3xl leading-tight font-bold italic">{rival.name}</h2>
        <p className="mt-1 flex items-center gap-2 text-lg">
          <span className="inline-block h-4 w-8" style={{ background: bodyInfo(rival.car).look.paint }} />
          {bodyInfo(rival.car).name}, {bodyInfo(rival.car).kind.toLowerCase()}
        </p>
        <p className="mt-2 text-lg leading-snug text-chalk">{rival.about}</p>
        <p className="mt-3 border-l-4 border-paint pl-3 text-xl leading-snug">“{beaten ? rival.beaten : rival.before}”</p>
      </aside>
    </>
  );
}
