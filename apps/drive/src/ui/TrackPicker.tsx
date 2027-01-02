"use client";

import { getTrack, TRACKS } from "@/game/sim/track";
import { timesOn } from "@/game/state/save";
import { useGame } from "@/game/state/store";
import { clock } from "./format";

/** Which road, and which way round. */
export default function TrackPicker() {
  const { track, reverse } = useGame((s) => s.settings);
  const set = useGame((s) => s.set);
  const lap = useGame((s) => timesOn(s.save, getTrack(track, reverse).key).lap);
  return (
    <fieldset>
      <legend className="label mb-2">Track</legend>
      <div className="flex flex-wrap gap-2">
        {TRACKS.map((t) => (
          <button key={t.id} className={`option ${track === t.id ? "option-on" : ""}`} aria-pressed={track === t.id} title={t.blurb} onClick={() => set({ track: t.id })}>
            {t.name}
          </button>
        ))}
        <button className={`option ${reverse ? "option-on" : ""}`} role="switch" aria-checked={reverse} onClick={() => set({ reverse: !reverse })}>
          Reversed
        </button>
      </div>
      <p className="mt-1.5 text-base text-chalk">
        {TRACKS.find((t) => t.id === track)!.blurb} {lap > 0 && <span className="tabular-nums">Record {clock(lap)}.</span>}
      </p>
    </fieldset>
  );
}
