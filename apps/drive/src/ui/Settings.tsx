"use client";

import { useEffect, useState } from "react";
import { ACTIONS, DEFAULT_KEYS, keyName, type Action } from "@/game/input/input";
import { STYLES } from "@/game/render/styles";
import { rebind, type Settings as Values } from "@/game/state/settings";
import { useGame } from "@/game/state/store";
import StylePicker from "./StylePicker";

const TABS = ["Graphics", "Sound", "Race", "Controls"] as const;

function Choice<T extends string | number | boolean>(props: {
  label: string;
  value: T;
  options: { value: T; name: string }[];
  onPick: (v: T) => void;
  hint?: string;
}) {
  return (
    <fieldset>
      <legend className="label mb-2">{props.label}</legend>
      <div className="flex flex-wrap gap-2">
        {props.options.map((o) => (
          <button
            key={String(o.value)}
            className={`option ${o.value === props.value ? "option-on" : ""}`}
            aria-pressed={o.value === props.value}
            onClick={() => props.onPick(o.value)}
          >
            {o.name}
          </button>
        ))}
      </div>
      {props.hint && <p className="mt-2 text-base text-chalk">{props.hint}</p>}
    </fieldset>
  );
}

const SWITCHES = [
  { key: "reflections", name: "Reflections" },
  { key: "fog", name: "Mist and light beams" },
  { key: "occlusion", name: "Ambient occlusion" },
  { key: "shadows", name: "Shadows" },
] as const;

/** Effects that can be turned off one by one. */
function Switches() {
  const s = useGame((g) => g.settings);
  const set = useGame((g) => g.set);
  const why =
    s.style === "retro"
      ? "Retro low-poly never uses these."
      : s.quality === "low" || s.quality === "minimum"
        ? "Low quality already leaves these out."
        : s.quality === "medium"
          ? "Medium uses shadows only. High uses all four."
          : "Turn off what your PC finds hard.";
  return (
    <fieldset>
      <legend className="label mb-2">Effects</legend>
      <div className="flex flex-wrap gap-2">
        {SWITCHES.map(({ key, name }) => (
          <button key={key} role="switch" aria-checked={s[key]} className={`option ${s[key] ? "option-on" : ""}`} onClick={() => set({ [key]: !s[key] })}>
            {name}: {s[key] ? "on" : "off"}
          </button>
        ))}
      </div>
      <p className="mt-2 text-base text-chalk">{why}</p>
    </fieldset>
  );
}

function Slider(props: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="grid max-w-md gap-1">
      <span className="label flex justify-between">
        {props.label} <span className="tabular-nums">{Math.round(props.value * 100)}%</span>
      </span>
      <input type="range" min={0} max={1} step={0.05} value={props.value} onChange={(e) => props.onChange(Number(e.target.value))} />
    </label>
  );
}

function Keys() {
  const keys = useGame((s) => s.settings.keys);
  const set = useGame((s) => s.set);
  const [wait, setWait] = useState<{ action: Action; slot: number } | null>(null);

  useEffect(() => {
    if (!wait) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code !== "Escape") set({ keys: rebind(useGame.getState().settings.keys, wait.action, wait.slot, e.code) });
      setWait(null);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [wait, set]);

  return (
    <>
      <table className="w-full border-collapse text-lg">
        <thead>
          <tr className="text-left text-base text-chalk">
            <th className="py-1 font-normal">Action</th>
            <th className="font-normal" colSpan={2}>
              Keyboard
            </th>
            <th className="font-normal">Gamepad</th>
          </tr>
        </thead>
        <tbody>
          {ACTIONS.map((a) => (
            <tr key={a.id} className="border-t border-seam">
              <td className="py-1 pr-2">{a.name}</td>
              {[0, 1].map((slot) => {
                const on = wait?.action === a.id && wait.slot === slot;
                return (
                  <td key={slot} className="w-28 py-1 pr-2">
                    <button
                      className={`option !min-h-9 w-full !py-1 ${on ? "option-on" : ""}`}
                      aria-label={`${a.name}, key ${slot + 1}: ${keyName(keys[a.id][slot]) || "not set"}`}
                      onClick={() => setWait({ action: a.id, slot })}
                    >
                      {on ? "Press a key" : keyName(keys[a.id][slot]) || <span className="opacity-40">None</span>}
                    </button>
                  </td>
                );
              })}
              <td className="py-1 text-chalk">{a.pad}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="option self-start" onClick={() => set({ keys: DEFAULT_KEYS })}>
        Reset keys
      </button>
    </>
  );
}

export default function Settings() {
  const s = useGame((g) => g.settings);
  const { set, back, wipe } = useGame.getState();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Graphics");
  const [sure, setSure] = useState(false);
  const on = <K extends keyof Values>(k: K) => (v: Values[K]) => set({ [k]: v } as Partial<Values>);
  return (
    <section className="screen screen-left flex flex-col">
      <h1 className="title">Settings</h1>
      <div role="tablist" aria-label="Settings" className="mt-6 flex flex-wrap gap-x-5">
        {TABS.map((t, i) => (
          <button
            key={t}
            role="tab"
            data-first={i === 0 || undefined}
            aria-selected={t === tab}
            className={`tab ${t === tab ? "tab-on" : ""}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="mt-6 flex shrink-0 flex-col gap-6">
        {tab === "Graphics" && (
          <>
            <div>
              <StylePicker />
              <p className="mt-2 text-base text-chalk">{STYLES[s.style].blurb}</p>
            </div>
            <Choice
              label="Quality"
              value={s.quality}
              onPick={on("quality")}
              hint={s.quality === "auto" ? "Lowers resolution, then effects, to hold 60 fps." : undefined}
              options={[
                { value: "auto", name: "Auto" },
                { value: "minimum", name: "Very low" },
                { value: "low", name: "Low" },
                { value: "medium", name: "Medium" },
                { value: "high", name: "High" },
              ]}
            />
            <Switches />
            <Slider label="Camera shake" value={s.shake} onChange={on("shake")} />
            <Choice
              label="Speed"
              value={s.units}
              onPick={on("units")}
              options={[
                { value: "kmh", name: "km/h" },
                { value: "mph", name: "mph" },
              ]}
            />
            <Choice
              label="Frame rate counter"
              value={s.showFps}
              onPick={on("showFps")}
              options={[
                { value: true, name: "Show" },
                { value: false, name: "Hide" },
              ]}
            />
          </>
        )}
        {tab === "Sound" && (
          <>
            <Slider label="Everything" value={s.master} onChange={on("master")} />
            <Slider label="Music" value={s.music} onChange={on("music")} />
            <Slider label="Cars and effects" value={s.effects} onChange={on("effects")} />
          </>
        )}
        {tab === "Race" && (
          <>
            <Choice
              label="Rivals and police"
              value={s.difficulty}
              onPick={on("difficulty")}
              hint="Harder drivers pay bigger prizes."
              options={[
                { value: "easy", name: "Easy" },
                { value: "normal", name: "Normal" },
                { value: "hard", name: "Hard" },
              ]}
            />
            <Choice label="Laps" value={s.laps} onPick={on("laps")} options={[1, 2, 3, 5].map((n) => ({ value: n, name: String(n) }))} />
            <Choice
              label="Traffic"
              value={s.traffic}
              onPick={on("traffic")}
              options={[
                { value: true, name: "On" },
                { value: false, name: "Off" },
              ]}
            />
            <Choice
              label="Car damage"
              value={s.damage}
              onPick={on("damage")}
              hint="Repairs between events are free."
              options={[
                { value: "looks", name: "Looks only" },
                { value: "full", name: "Affects handling" },
                { value: "off", name: "Off" },
              ]}
            />
            <Choice
              label="Ghost of your best lap"
              value={s.ghost}
              onPick={on("ghost")}
              hint="For time trials. One is kept for each track, direction and class."
              options={[
                { value: true, name: "On" },
                { value: false, name: "Off" },
              ]}
            />
            <p className="text-base text-chalk">Changes apply from the next start.</p>
            <div>
              <button
                className="option"
                onClick={() => {
                  if (sure) wipe();
                  setSure(!sure);
                }}
                onBlur={() => setSure(false)}
              >
                {sure ? "Press again to erase all cars and cash" : "Erase saved game"}
              </button>
            </div>
          </>
        )}
        {tab === "Controls" && <Keys />}
      </div>
      <button className="item mt-8 self-start" onClick={back}>
        Back
      </button>
    </section>
  );
}
