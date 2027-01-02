"use client";

import { useGame } from "@/game/state/store";
import { cityName } from "@/game/content/cities";
import { runtime } from "@/game/runtime";
import { openMap, resumeGame } from "./useMenuInput";

export default function Pause() {
  const event = useGame((s) => s.event);
  const town = useGame((s) => s.town);
  const { go, replay, roam } = useGame.getState();
  const roaming = !!runtime.roam;
  return (
    <section className="screen screen-left">
      <h1 className="title">Paused</h1>
      <div className="mt-10 flex flex-col items-start gap-0.5">
        <button className="item" data-first onClick={resumeGame}>
          Resume
        </button>
        {roaming ? (
          <button className="item" onClick={openMap}>
            Map
          </button>
        ) : (
          <button className="item" onClick={replay}>
            Restart
          </button>
        )}
        {roaming && (
          <button className="item" onClick={() => go("garage")}>
            Garage
          </button>
        )}
        <button className="item" onClick={() => go("settings")}>
          Settings
        </button>
        {town && (
          <button className="item" onClick={() => roam(town)}>
            Back to {cityName(town)}
          </button>
        )}
        <button className="item" onClick={() => go(event ? "career" : "menu")}>
          {event ? "Quit to career" : "Quit to main menu"}
        </button>
      </div>
    </section>
  );
}
