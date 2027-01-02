"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ACTIONS, keyName, type Action } from "@/game/input/input";
import { goalText } from "@/game/career";
import { chapterOf, eventInfo } from "@/game/content/career";
import { runtime } from "@/game/runtime";
import { getTrack } from "@/game/sim/track";
import type { Entity } from "@/game/sim/world";
import { timesOn } from "@/game/state/save";
import { activeTrack, useGame } from "@/game/state/store";
import { clock, ordinal } from "./format";
import { drawGauge } from "./gauge";
import RoamHud from "./RoamHud";

const DOTS = 28;
const GAUGE = 232;

interface Note {
  key: number;
  text: string;
  tone: "big" | "good" | "warn";
}

const DOT_COLOR: Record<Entity["kind"], string> = {
  player: "#ffc21a",
  rival: "#f3f1ea",
  cop: "#ff3b2f",
  traffic: "#5f6a75",
};

/** Shown at the side, clear of the car, for the first seconds of the first few runs. */
function Hints({ roaming }: { roaming: boolean }) {
  const keys = useGame((s) => s.settings.keys);
  const session = useGame((s) => s.session);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGone(true), 11000);
    return () => clearTimeout(t);
  }, []);
  if (gone || session > 3) return null;
  const pad = runtime.input.usingPad;
  const show: Action[] = ["throttle", "brake", "left", "right", "handbrake", "nitro", "camera", "reset", ...(roaming ? (["use", "map"] as const) : []), "pause"];
  return (
    <ul className="hud-hints absolute right-8 bottom-[18rem] hidden text-right text-base leading-snug lg:block">
      {ACTIONS.filter((a) => show.includes(a.id)).map((a) => (
        <li key={a.id}>
          <strong className="text-line">{pad ? a.pad : keyName(keys[a.id].find(Boolean) ?? "")}</strong> {a.name}
        </li>
      ))}
    </ul>
  );
}

export default function Hud() {
  const units = useGame((s) => s.settings.units);
  const showFps = useGame((s) => s.settings.showFps);
  const mode = useGame((s) => s.mode);
  const track = useGame((s) => getTrack(activeTrack(s).track, activeTrack(s).reverse));
  const best = useGame((s) => timesOn(s.save, track.key).lap);
  const gauge = useRef<HTMLCanvasElement>(null);
  const place = useRef<HTMLSpanElement>(null);
  const laps = useRef<HTMLSpanElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const last = useRef<HTMLSpanElement>(null);
  const gap = useRef<HTMLSpanElement>(null);
  const eventId = useGame((s) => s.event);
  const difficulty = useGame((s) => s.settings.difficulty);
  const session = useGame((s) => s.session);
  const event = eventId ? eventInfo(eventId) : undefined;
  const goal = event ? goalText(event, difficulty, clock) : "";
  // The rival's line stays up through the countdown and first bend.
  const [quiet, setQuiet] = useState(-1);
  const speech = event?.kind === "duel" && quiet !== session ? chapterOf(event.id).rival : null;
  useEffect(() => {
    const t = setTimeout(() => setQuiet(session), 8000);
    return () => clearTimeout(t);
  }, [session]);
  const hurt = useRef<HTMLParagraphElement>(null);
  const drift = useRef<HTMLDivElement>(null);
  const wrong = useRef<HTMLDivElement>(null);
  const fps = useRef<HTMLDivElement>(null);
  const heat = useRef<HTMLDivElement>(null);
  const police = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const meterBar = useRef<HTMLDivElement>(null);
  const meterText = useRef<HTMLParagraphElement>(null);
  const chaseInfo = useRef<HTMLParagraphElement>(null);
  const dots = useRef<(SVGCircleElement | null)[]>([]);
  const [note, setNote] = useState<Note | null>(null);

  const map = useMemo(() => {
    const t = track;
    let d = "";
    for (let i = 0; i < t.count; i += 5) d += `${i ? "L" : "M"}${t.x[i].toFixed(0)} ${t.z[i].toFixed(0)}`;
    const s = t.pointAt(t.startS);
    // Frame whatever shape the road has, with room for the line.
    const [x0, x1] = [Math.min(...t.x), Math.max(...t.x)];
    const [z0, z1] = [Math.min(...t.z), Math.max(...t.z)];
    return { d: `${d}Z`, start: s, box: `${x0 - 50} ${z0 - 50} ${x1 - x0 + 100} ${z1 - z0 + 100}` };
  }, [track]);

  useEffect(() => {
    let n = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const say = (text: string, tone: Note["tone"], ms = 1100) => {
      setNote({ key: ++n, text, tone });
      clearTimeout(timer);
      timer = setTimeout(() => setNote(null), ms);
    };
    const off = runtime.events((e, w) => {
      const me = w.player?.id;
      if (e.type === "count") say(String(e.n), "big", 950);
      else if (e.type === "go") say("Go!", "big", 900);
      else if (e.type === "nearMiss") say("Near miss, nitro up", "good");
      else if (e.type === "drift") say(`Drift ${e.points}`, "good");
      else if (e.type === "lap" && e.id === me) {
        const final = w.player!.lap === w.laps && !w.player!.finishTime;
        say(final ? `Final lap  ${clock(e.time)}` : `Lap ${e.lap}  ${clock(e.time)}`, "good", 2200);
      } else if (e.type === "chase") say("Police on you", "warn", 1800);
      else if (e.type === "heat") say(`Heat ${e.level}`, "warn", 1600);
      else if (e.type === "takedown") say(`Police car wrecked  +$${e.cash}`, "good", 1600);
      else if (e.type === "roadblock") say("Roadblock ahead", "warn", 1800);
      else if (e.type === "spiked") say("Tyres shredded", "warn", 1800);
      else if (e.type === "lostThem") say("Out of sight, keep going", "good", 1800);
      else if (e.type === "busted") say("Busted", "big", 3000);
      else if (e.type === "escaped") say("Escaped", "big", 3000);
      else if (e.type === "finish" && e.id === me) say(w.mode === "race" ? `${ordinal(e.place)} place` : "Finished", "big", 2600);
    });
    const offNotes = runtime.notes(say);
    return () => {
      off();
      offNotes();
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    let wait = 0;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const c = gauge.current;
    if (c) c.width = c.height = GAUGE * ratio;
    const g = c?.getContext("2d");
    g?.scale(ratio, ratio);
    const text = (el: HTMLElement | null, v: string) => {
      if (el && el.textContent !== v) el.textContent = v;
    };
    return runtime.frames((dt) => {
      wait -= dt;
      if (wait > 0) return;
      wait = 1 / 40;
      const w = runtime.world;
      const p = w?.player;
      if (!w || !p) return;
      const car = p.vehicle;
      if (g) drawGauge(g, GAUGE, car, car.speed * (units === "kmh" ? 3.6 : 2.237), units === "kmh" ? "km/h" : "mph");
      text(place.current, String(p.place));
      text(laps.current, `Lap ${Math.max(1, Math.min(p.lap, w.laps))} of ${w.laps}`);
      const running = p.finishTime > 0 ? p.finishTime : w.time;
      text(time.current, clock(Math.max(0.001, w.mode === "race" ? running : p.lap ? w.time - p.lapStart : w.time)));
      text(last.current, clock(p.bestLap));
      if (gap.current && w.mode === "trial") {
        const g = w.ghostGap;
        const live = !!w.ghost && w.phase === "running" && w.time > 0.5;
        text(gap.current, live ? `Ghost ${g < 0 ? "-" : "+"}${Math.abs(g).toFixed(2)}s` : "");
        gap.current.style.color = g < 0 ? "#7be08a" : "#ff8a7a";
      } else if (gap.current) {
        const other = w.racers.find((r) => r !== p && r.place === (p.place === 1 ? 2 : p.place - 1));
        const metres = other ? Math.abs(other.distance - p.distance) : 0;
        text(gap.current, other ? `${other.name} ${p.place === 1 ? "-" : "+"}${(metres / Math.max(car.speed, 12)).toFixed(1)}s` : "");
      }
      if (hurt.current) {
        const d = w.damageMode === "full" && p.damage ? Math.round(p.damage.total * 100) : 0;
        text(hurt.current, d ? `Damage ${d}%` : "");
      }
      if (drift.current) {
        const on = w.driftRun > 60;
        drift.current.style.opacity = on ? "1" : "0";
        if (on) drift.current.textContent = `Drift ${Math.round(w.driftRun / 10) * 10}`;
      }
      if (wrong.current) wrong.current.style.opacity = w.wrongWay > 1 ? "1" : "0";
      if (fps.current) text(fps.current, `${Math.round(runtime.fps)} fps`);
      const c = w.pursuit;
      if (police.current) police.current.style.opacity = c ? "1" : "0";
      if (c) {
        heat.current?.setAttribute("data-heat", String(c.heat));
        const hiding = c.evade > 0.01 && c.evade >= c.bust;
        const v = Math.max(c.bust, c.evade);
        if (meter.current) {
          meter.current.style.opacity = v > 0.02 ? "1" : "0";
          meter.current.style.color = hiding ? "var(--color-nitro)" : "var(--color-kerb)";
        }
        if (meterBar.current) meterBar.current.style.transform = `scaleX(${v})`;
        text(meterText.current, hiding ? "Losing them" : "Being arrested");
        text(chaseInfo.current, `${c.cops} chasing, ${c.takedowns} wrecked, ${c.left < 999 ? `${Math.max(0, Math.ceil(c.left))} seconds to go` : clock(Math.max(0.1, c.time), 1)}`);
      }
      const list = w.entities;
      for (let i = 0; i < DOTS; i++) {
        const dot = dots.current[i];
        if (!dot) continue;
        // Player last, so it is drawn on top.
        const e: Entity | undefined = i === DOTS - 1 ? p : list[i];
        if (!e || !e.active || (e === p && i !== DOTS - 1)) {
          dot.setAttribute("r", "0");
          continue;
        }
        dot.setAttribute("cx", e.vehicle.x.toFixed(0));
        dot.setAttribute("cy", e.vehicle.z.toFixed(0));
        dot.setAttribute("r", e === p ? "19" : e.kind === "traffic" ? "8" : "14");
        dot.setAttribute("fill", DOT_COLOR[e.kind]);
      }
    });
  }, [units]);

  const land = mode === "drive" ? track.land : null;
  const timed = mode === "race" || mode === "trial";
  return (
    <div className="hud pointer-events-none absolute inset-0 select-none" aria-hidden>
      {timed && (
        <div className="hud-place absolute top-6 left-8">
          {mode === "race" && (
            <div className="flex items-baseline gap-1 leading-none italic">
              <span ref={place} className="text-8xl font-bold tabular-nums" />
              <span className="text-3xl">/4</span>
            </div>
          )}
          <span ref={laps} className="mt-1 block text-2xl" />
          <span ref={gap} className={`block tabular-nums ${mode === "trial" ? "text-2xl font-bold" : "text-lg"}`} />
        </div>
      )}
      {timed && (
        <div className="hud-timer absolute top-6 right-8 text-right tabular-nums">
          <span ref={time} className="block text-5xl leading-none font-bold italic" />
          <p className="mt-2 text-lg">
            Best lap <span ref={last} />
          </p>
          <p className="text-lg">
            Record {clock(best)}
          </p>
        </div>
      )}
      {(mode === "pursuit" || land) && (
        <div ref={police} className="hud-police absolute inset-x-0 top-6 flex flex-col items-center transition-opacity duration-300">
          <div ref={heat} className="heat" data-heat="1">
            {[1, 2, 3, 4, 5].map((n) => (
              <i key={n} />
            ))}
          </div>
          <p ref={chaseInfo} className="mt-2 text-lg tabular-nums" />
          <div ref={meter} className="mt-1 w-72 text-center opacity-0">
            <p ref={meterText} className="text-xl font-bold italic" />
            <div className="h-2.5 bg-asphalt/70">
              <div ref={meterBar} className="h-full origin-left bg-current" />
            </div>
          </div>
        </div>
      )}
      <div className="absolute inset-x-0 top-[24%] flex flex-col items-center gap-3">
        {note && (
          <p key={note.key} className={`note note-${note.tone}`}>
            {note.text}
          </p>
        )}
        <div ref={drift} className="text-3xl font-bold text-line italic opacity-0 tabular-nums" />
        <div ref={wrong} className="bg-kerb px-5 py-1 text-3xl font-bold italic opacity-0">
          Wrong way
        </div>
      </div>
      {land && <RoamHud city={land} />}
      {!land && <svg className="hud-map absolute bottom-6 left-7 h-44 w-56" viewBox={map.box}>
        <path d={map.d} fill="none" stroke="rgba(14,17,21,.75)" strokeWidth="46" strokeLinejoin="round" />
        <path d={map.d} fill="none" stroke="rgba(243,241,234,.75)" strokeWidth="17" strokeLinejoin="round" />
        <rect x="-5" y="-26" width="10" height="52" fill="#e5322d" transform={`translate(${map.start.x} ${map.start.z}) rotate(${90 - (map.start.heading * 180) / Math.PI})`} />
        {Array.from({ length: DOTS }, (_, i) => (
          <circle
            key={i}
            ref={(el) => {
              dots.current[i] = el;
            }}
            r="0"
            stroke="#14171c"
            strokeWidth="5"
          />
        ))}
      </svg>}
      {goal && (
        <div className="hud-goal absolute top-52 left-8 max-w-72 text-lg leading-tight">
          <p className="w-fit bg-asphalt/75 px-3 py-1">{goal}</p>
          {speech && (
            <p className="mt-2 bg-asphalt/75 px-3 py-2">
              “{speech.before}” <span className="block text-base text-chalk">{speech.name}</span>
            </p>
          )}
        </div>
      )}
      <p ref={hurt} className="hud-hurt absolute right-6 bottom-[15.5rem] w-[232px] text-center text-lg text-[#ff8a7a] tabular-nums" />
      <canvas ref={gauge} className="hud-gauge absolute right-6 bottom-4" style={{ width: GAUGE, height: GAUGE }} />
      <Hints roaming={!!land} />
      {showFps && <div ref={fps} className="absolute top-1 left-1/2 -translate-x-1/2 text-sm text-chalk tabular-nums" />}
    </div>
  );
}
