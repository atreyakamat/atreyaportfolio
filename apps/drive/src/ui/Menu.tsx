"use client";

import { useGame } from "@/game/state/store";
import { bodyInfo } from "@/game/content/cars";
import { cash } from "./format";
import Logo from "./Logo";
import StylePicker from "./StylePicker";
import TrackPicker from "./TrackPicker";

export default function Menu() {
  const save = useGame((s) => s.save);
  const { go, play } = useGame.getState();
  return (
    <>
    <section className="screen screen-left flex flex-col">
      <Logo className="menu-logo w-full max-w-md shrink-0" />
      <h1 className="sr-only">Kerbline</h1>
      <nav aria-label="Main menu" className="menu-nav mt-auto flex flex-col items-start gap-0.5 pt-10">
        <button className="item" data-first onClick={() => go("career")}>
          Career
        </button>
        <button className="item" onClick={() => go("cities")}>
          Open world
        </button>
        <button className="item" onClick={() => play("race")}>
          Race
        </button>
        <button className="item" onClick={() => play("pursuit")}>
          Police chase
        </button>
        <button className="item" onClick={() => play("trial")}>
          Time trial
        </button>
        <button className="item" onClick={() => go("garage")}>
          Garage
        </button>
        <button className="item" onClick={() => go("settings")}>
          Settings
        </button>
      </nav>
      <p className="mt-6 text-xl text-chalk">
        {bodyInfo(save.current).name} in the garage, <span className="text-line tabular-nums">{cash(save.cash)}</span> in hand
      </p>
      <div className="mt-6 flex flex-col gap-4 lg:hidden">
        <TrackPicker />
        <StylePicker />
      </div>
    </section>
    <aside className="picker-compact absolute right-6 bottom-6 hidden w-[31rem] flex-col gap-2 bg-asphalt/85 p-3 lg:flex">
      <TrackPicker />
      <StylePicker />
    </aside>
    </>
  );
}
