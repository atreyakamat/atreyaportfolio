"use client";

import { useEffect, useState } from "react";
import {
  bodyInfo,
  FINISHES,
  GLOWS,
  PAINTS,
  PARTS,
  SPOILERS,
  specFor,
  statBars,
  STRIPES,
  WHEELS,
  type CarBuild,
  type StatBars,
} from "@/game/content/cars";
import type { GarageFocus } from "@/game/render/garageStage";
import { partCost } from "@/game/state/save";
import { shownBuild, useGame } from "@/game/state/store";
import CarGrid from "./CarGrid";
import { cash } from "./format";
import { focusGarage } from "./garageFocus";

const TABS: { id: string; name: string; focus: GarageFocus }[] = [
  { id: "body", name: "Car", focus: "car" },
  { id: "paint", name: "Paint", focus: "front" },
  { id: "stripe", name: "Stripes", focus: "side" },
  { id: "spoiler", name: "Spoiler", focus: "rear" },
  { id: "wheels", name: "Wheels", focus: "wheels" },
  { id: "glow", name: "Glow", focus: "side" },
  { id: "parts", name: "Parts", focus: "car" },
];

function Option(props: { on: boolean; onPick: () => void; onPeek?: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      className={`option ${props.on ? "option-on" : ""}`}
      aria-pressed={props.on}
      onClick={props.onPick}
      onFocus={props.onPeek}
      onPointerEnter={props.onPeek}
      aria-disabled={props.disabled}
    >
      {props.children}
    </button>
  );
}

function Swatches({ value, colors, onPick, label }: { value: string; colors: string[]; onPick: (c: string) => void; label: string }) {
  return (
    <fieldset>
      <legend className="label mb-2">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {colors.map((c) => (
          <button
            key={c}
            aria-label={c === "off" ? "Off" : `Colour ${c}`}
            aria-pressed={value === c}
            className="swatch"
            style={{ background: c === "off" ? "linear-gradient(135deg,#39414b 46%,#e5322d 47% 53%,#39414b 54%)" : c }}
            onClick={() => onPick(c)}
          />
        ))}
        {!colors.includes("off") && (
          <input
            type="color"
            aria-label={`${label}, any colour`}
            className="swatch cursor-pointer p-0"
            value={value}
            onChange={(e) => onPick(e.target.value)}
          />
        )}
      </div>
    </fieldset>
  );
}

function Bars({ now, next }: { now: StatBars; next: StatBars }) {
  const rows: [keyof StatBars, string][] = [
    ["speed", "Top speed"],
    ["accel", "Acceleration"],
    ["grip", "Grip"],
    ["brake", "Brakes"],
    ["nitro", "Nitro"],
  ];
  return (
    <dl className="grid gap-2">
      {rows.map(([k, name]) => {
        const lo = Math.min(now[k], next[k]);
        const hi = Math.max(now[k], next[k]);
        const up = next[k] > now[k];
        return (
          <div key={k} className="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-3">
            <dt className="text-lg text-chalk">{name}</dt>
            <dd className="relative h-4 bg-seam" aria-label={`${Math.round(next[k] * 100)} of 100`}>
              <span className="absolute inset-y-0 left-0 bg-paint transition-[width]" style={{ width: `${lo * 100}%` }} />
              <span
                className="absolute inset-y-0 transition-[left,width]"
                style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%`, background: up ? "var(--color-good)" : "var(--color-kerb)" }}
              />
            </dd>
            <dd className="text-right text-lg tabular-nums" aria-hidden>
              {Math.round(next[k] * 100)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export default function Garage() {
  const save = useGame((s) => s.save);
  const build = useGame(shownBuild);
  const canSave = useGame((s) => s.canSave);
  const preview = useGame((s) => s.preview);
  const { selectCar, style, fit, back } = useGame.getState();
  const [tab, setTab] = useState("body");
  const [peek, setPeek] = useState<Partial<CarBuild> | null>(null);
  const [short, setShort] = useState(false);
  const info = bodyInfo(build.body);

  useEffect(() => focusGarage(TABS.find((t) => t.id === tab)!.focus), [tab]);

  const now = statBars(specFor(build));
  const next = statBars(specFor({ ...build, ...peek }));
  const open = (id: string) => {
    // Only cars you own can be changed.
    if (id !== "body" && preview) selectCar(save.current);
    setTab(id);
    setPeek(null);
    setShort(false);
  };

  return (
    <>
      <section className="screen screen-left screen-garage flex flex-col" onPointerLeave={() => setPeek(null)}>
        <header className="flex items-end justify-between gap-6">
          <h1 className="title">{info.name}</h1>
          <p className="text-3xl font-bold text-line italic tabular-nums">{cash(save.cash)}</p>
        </header>
        <p className="garage-blurb mt-2 text-xl text-chalk">
          {info.kind}. {info.blurb}
        </p>

        <div role="tablist" aria-label="Garage" className="mt-6 flex flex-wrap gap-x-5 gap-y-1">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              role="tab"
              data-first={i === 0 || undefined}
              aria-selected={tab === t.id}
              className={`tab ${tab === t.id ? "tab-on" : ""}`}
              onClick={() => open(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>

        <div className="mt-5 flex min-h-56 shrink-0 flex-col gap-5">
          {tab === "body" && (
            <>
              <CarGrid onPeek={(id) => setPeek(id ? save.garage[id] : null)} />
              {build.body === "walrus" && !preview && (
                <button className={`option ${build.six ? "option-on" : ""}`} role="switch" aria-checked={!!build.six} onClick={() => style({ six: !build.six })}>
                  Six wheels: heavier, longer, more traction
                </button>
              )}
            </>
          )}
          {tab === "paint" && (
            <>
              <Swatches label="Body colour" value={build.paint} colors={PAINTS} onPick={(paint) => style({ paint })} />
              <div className="grid grid-cols-4 gap-2">
                {FINISHES.map((f) => (
                  <Option key={f.id} on={build.finish === f.id} onPick={() => style({ finish: f.id })}>
                    {f.name}
                  </Option>
                ))}
              </div>
              <label className="grid gap-2">
                <span className="label">Window tint</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.1}
                  value={build.tint}
                  onChange={(e) => style({ tint: Number(e.target.value) })}
                />
              </label>
            </>
          )}
          {tab === "stripe" && (
            <>
              <div className="grid grid-cols-5 gap-2">
                {STRIPES.map((s) => (
                  <Option key={s.id} on={build.stripe === s.id} onPick={() => style({ stripe: s.id })}>
                    {s.name}
                  </Option>
                ))}
              </div>
              {build.stripe !== "none" && build.stripe !== "kerb" && (
                <Swatches label="Stripe colour" value={build.stripeColor} colors={PAINTS} onPick={(stripeColor) => style({ stripeColor })} />
              )}
            </>
          )}
          {tab === "spoiler" && (
            <div className="grid grid-cols-2 gap-2">
              {SPOILERS.map((s) => (
                <Option
                  key={s.id}
                  on={build.spoiler === s.id}
                  onPick={() => style({ spoiler: s.id })}
                  onPeek={() => setPeek({ spoiler: s.id })}
                >
                  <span className="text-xl font-bold italic">{s.name}</span>
                  <span className="text-base opacity-75">
                    {s.grip ? `Grip +${(s.grip * 100).toFixed(1)}%` : "No change"}
                    {s.drag ? `, speed -${(s.drag * 100).toFixed(1)}%` : ""}
                  </span>
                </Option>
              ))}
            </div>
          )}
          {tab === "wheels" && (
            <>
              <div className="grid grid-cols-3 gap-2">
                {WHEELS.map((w) => (
                  <Option key={w.id} on={build.wheels === w.id} onPick={() => style({ wheels: w.id })}>
                    {w.name}
                  </Option>
                ))}
              </div>
              <Swatches
                label="Rim colour"
                value={build.rimColor}
                colors={["#c9ced4", "#1b1d20", "#c79a3a", "#f3f1ea", "#c8241c", "#1f5fbf"]}
                onPick={(rimColor) => style({ rimColor })}
              />
            </>
          )}
          {tab === "glow" && <Swatches label="Light under the car" value={build.underglow} colors={GLOWS} onPick={(underglow) => style({ underglow })} />}
          {tab === "parts" && (
            <div className="grid gap-3">
              {PARTS.map((p) => {
                const owned = save.owned[build.body][p.id];
                return (
                  <div key={p.id} className="grid grid-cols-[7rem_1fr] items-center gap-3">
                    <div>
                      <p className="text-xl leading-tight font-bold italic">{p.name}</p>
                      <p className="text-sm leading-tight text-chalk">{p.effect}</p>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {p.levels.map((name, l) => {
                        const cost = partCost(save, build.body, p.id, l);
                        const parts = { ...build.parts, [p.id]: l };
                        return (
                          <Option
                            key={name}
                            on={build.parts[p.id] === l}
                            disabled={cost > save.cash}
                            onPeek={() => setPeek({ parts })}
                            onPick={() => {
                              setShort(!fit(p.id, l));
                            }}
                          >
                            <span className="text-base leading-tight">{name}</span>
                            <span className={`text-sm tabular-nums ${cost > save.cash ? "text-kerb" : "opacity-75"}`}>
                              {l <= owned ? "Owned" : cash(cost)}
                            </span>
                          </Option>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-6 lg:hidden">
          <Bars now={now} next={next} />
        </div>
        <p role="status" className="mt-3 min-h-7 text-lg text-line">
          {short && "Not enough cash. Win races or escape the police to earn more."}
          {!canSave && "This browser is blocking storage, so changes will be lost when you close the page."}
        </p>
        <button className="item mt-2 self-start" onClick={back}>
          Done
        </button>
      </section>
      <aside className="pointer-events-none absolute right-10 bottom-8 hidden w-[26rem] lg:block">
        <div className="bg-asphalt/85 p-5">
          <Bars now={now} next={next} />
          <p className="label mt-4">Drag to turn the car, scroll to zoom</p>
        </div>
      </aside>
    </>
  );
}
