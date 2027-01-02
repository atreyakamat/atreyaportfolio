"use client";

import { STYLE_LIST } from "@/game/render/styles";
import { useGame } from "@/game/state/store";

export default function StylePicker() {
  const style = useGame((s) => s.settings.style);
  const set = useGame((s) => s.set);
  return (
    <fieldset>
      <legend className="label mb-2">Graphics style</legend>
      <div className="flex flex-wrap gap-2">
        {STYLE_LIST.map((s) => (
          <button
            key={s.id}
            className={`option ${style === s.id ? "option-on" : ""}`}
            aria-pressed={style === s.id}
            title={s.blurb}
            onClick={() => set({ style: s.id })}
          >
            {s.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
