"use client";

import { useState } from "react";
import { BODIES, bodyInfo, CLASSES, DRIVE_NAMES, specFor, statBars, type BodyId, type CarClass, type Drive } from "@/game/content/cars";
import { useGame } from "@/game/state/store";
import { cash } from "./format";

const DRIVES: Drive[] = ["front", "rear", "all"];
const SHORT: Record<Drive, string> = { front: "Front", rear: "Rear", all: "All" };

function Chip({ on, onPick, children, label }: { on: boolean; onPick: () => void; children: React.ReactNode; label?: string }) {
  return (
    <button className={`chip ${on ? "chip-on" : ""}`} aria-pressed={on} aria-label={label} onClick={onPick}>
      {children}
    </button>
  );
}

/** Every car, with filters. Works with mouse, arrows and gamepad like any other menu. */
export default function CarGrid({ onPeek }: { onPeek: (id: BodyId | null) => void }) {
  const save = useGame((s) => s.save);
  const preview = useGame((s) => s.preview);
  const { selectCar, buy } = useGame.getState();
  const [cls, setCls] = useState<CarClass | null>(null);
  const [drive, setDrive] = useState<Drive | null>(null);
  const [mine, setMine] = useState(false);
  const shown = preview ?? save.current;
  const list = BODIES.filter((b) => (!cls || b.cls === cls) && (!drive || b.base.drive === drive) && (!mine || save.cars.includes(b.id)));
  const offer = preview ? bodyInfo(preview) : null;
  const short = offer ? offer.price - save.cash : 0;

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Filter cars" className="flex flex-wrap gap-x-4 gap-y-2">
        <div className="flex gap-1">
          <Chip on={!cls} onPick={() => setCls(null)} label="All classes">All</Chip>
          {CLASSES.map((c) => (
            <Chip key={c} on={cls === c} onPick={() => setCls(cls === c ? null : c)} label={`Class ${c}`}>{c}</Chip>
          ))}
        </div>
        <div className="flex gap-1">
          {DRIVES.map((d) => (
            <Chip key={d} on={drive === d} onPick={() => setDrive(drive === d ? null : d)} label={DRIVE_NAMES[d]}>{SHORT[d]}</Chip>
          ))}
        </div>
        <Chip on={mine} onPick={() => setMine(!mine)}>Owned</Chip>
      </div>
      {offer && (
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-tarmac px-3 py-2 outline outline-seam" role="status">
          <p className="text-lg leading-tight">
            {offer.chapter > 0
              ? `Beat chapter ${offer.chapter} of the career to win this car.`
              : short > 0
                ? `You need ${cash(short)} more for this car.`
                : `${offer.name} is yours for ${cash(offer.price)}.`}
          </p>
          {offer.chapter === 0 && short <= 0 && (
            <button className="option option-on shrink-0 font-bold" onClick={() => buy(offer.id)}>
              Buy {offer.name}
            </button>
          )}
        </div>
      )}
      <ul className="car-grid" onPointerLeave={() => onPeek(null)}>
        {list.map((b) => {
          const own = save.cars.includes(b.id);
          const s = statBars(specFor(save.garage[b.id]));
          const state = own ? (b.id === save.current ? "Driving" : "Owned") : b.chapter > 0 ? `Career ${b.chapter}` : cash(b.price);
          return (
            <li key={b.id}>
              <button
                className={`car-card ${shown === b.id ? "car-card-on" : ""}`}
                aria-pressed={shown === b.id}
                aria-label={`${b.name}, ${b.kind}, class ${b.cls}, ${DRIVE_NAMES[b.base.drive]}, ${state}`}
                onClick={() => {
                  selectCar(b.id);
                  onPeek(null);
                }}
                onFocus={() => onPeek(b.id)}
                onPointerEnter={() => onPeek(b.id)}
              >
                <span className="flex w-full items-baseline justify-between gap-2">
                  <span className="truncate text-xl font-bold italic">{b.name}</span>
                  <span className="car-class" data-class={b.cls}>{b.cls}</span>
                </span>
                <span className="car-bars" aria-hidden>
                  {([["speed", "Speed"], ["accel", "Accel"], ["grip", "Grip"], ["brake", "Brake"]] as const).map(([k, name]) => (
                    <span key={k}>
                      <small>{name}</small>
                      <i><b style={{ width: `${s[k] * 100}%` }} /></i>
                    </span>
                  ))}
                </span>
                <span className="flex w-full justify-between gap-2 text-sm">
                  <span className="opacity-75">{SHORT[b.base.drive]} drive</span>
                  <span className={own ? "opacity-75" : save.cash >= b.price && b.chapter === 0 ? "car-price" : "car-locked"}>{state}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!list.length && <p className="text-lg text-chalk">No car matches these filters.</p>}
    </div>
  );
}
