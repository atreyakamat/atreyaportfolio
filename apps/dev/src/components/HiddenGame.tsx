"use client";

import { useEffect, useRef } from "react";

// The hidden game. It is built from apps/drive. NEXT_PUBLIC_GAME_URL overrides the address; empty means off.
const GAME_URL: string = process.env.NEXT_PUBLIC_GAME_URL ?? "/drive/";

const WORD = "drive";
const TAPS = 5;
const TAP_WINDOW_MS = 3000;

function open() {
  if (GAME_URL) window.location.href = GAME_URL;
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/** Two quiet ways in: type the word anywhere, or tap the wrapped mark five times. */
export function HiddenGame({ children }: { children: React.ReactNode }) {
  const taps = useRef<number[]>([]);

  useEffect(() => {
    let typed = "";
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || isTyping(e.target)) {
        typed = "";
        return;
      }
      typed = (typed + e.key.toLowerCase()).slice(-WORD.length);
      if (typed === WORD) {
        typed = "";
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onClick = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < TAP_WINDOW_MS), now];
    if (taps.current.length >= TAPS) {
      taps.current = [];
      open();
    }
  };

  return (
    <span onClick={onClick} className="inline-block touch-manipulation select-none">
      {children}
    </span>
  );
}
