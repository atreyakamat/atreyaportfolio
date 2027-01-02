"use client";

import { useGame } from "@/game/state/store";
import { cityName } from "@/game/content/cities";
import { cash } from "./format";

export default function Results() {
  const result = useGame((s) => s.result);
  const total = useGame((s) => s.save.cash);
  const replay = useGame((s) => s.replay);
  const go = useGame((s) => s.go);
  const town = useGame((s) => s.town);
  const roam = useGame((s) => s.roam);
  if (!result) return null;
  return (
    <section className="screen screen-left">
      <h1 className="title">{result.title}</h1>
      {result.career?.quote && (
        <blockquote className="mt-4 border-l-4 border-paint pl-4 text-xl leading-snug">
          <p>“{result.career.quote.text}”</p>
          <footer className="text-base text-chalk">{result.career.quote.who}</footer>
        </blockquote>
      )}
      {!!result.career?.prizes.length && (
        <div className="mt-4 bg-line px-4 py-2 text-asphalt">
          <h2 className="text-base font-bold">You won</h2>
          <ul className="text-xl leading-snug font-bold italic">
            {result.career.prizes.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {result.newRecord && result.mode !== "trial" && (
        <p className="mt-3 w-fit bg-line px-3 py-0.5 text-xl font-bold text-asphalt italic">
          {result.mode === "race" ? "New lap record" : "Your biggest bounty yet"}
        </p>
      )}
      {result.table.length > 0 && (
        <table className="mt-6 w-full border-collapse text-xl tabular-nums">
          <tbody>
            {result.table.map((r) => (
              <tr key={r.name} className={r.you ? "bg-paint text-asphalt" : "border-b border-seam"}>
                <td className="py-2 pr-2 pl-3 font-bold italic">{r.place}</td>
                <td className="py-2">{r.name}</td>
                <td className={`py-2 ${r.you ? "" : "text-chalk"}`}>{r.car}</td>
                <td className="py-2 pr-3 text-right">{r.time}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-2 text-xl">
        {result.lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-4 border-b border-seam pb-1">
            <dt className="text-chalk">{l.label}</dt>
            <dd className="tabular-nums">{l.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xl">
        You now have <strong className="text-line">{cash(total)}</strong>
      </p>
      <div className="mt-8 flex flex-col items-start gap-1">
        {result.career?.won && (
          <button className="item" data-first onClick={() => go("career")}>
            Next event
          </button>
        )}
        {town && (
          <button className="item" data-first onClick={() => roam(town)}>
            Back to {cityName(town)}
          </button>
        )}
        <button className="item" data-first={(!town && !result.career?.won) || undefined} onClick={replay}>
          {result.career && !result.career.won ? "Try again" : "Go again"}
        </button>
        <button className="item" onClick={() => go("garage")}>
          Garage
        </button>
        {result.career && !result.career.won && (
          <button className="item" onClick={() => go("career")}>
            Career
          </button>
        )}
        <button className="item" onClick={() => go("menu")}>
          Main menu
        </button>
      </div>
    </section>
  );
}
