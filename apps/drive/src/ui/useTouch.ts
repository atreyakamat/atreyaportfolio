"use client";

import { useEffect, useState } from "react";

/**
 * True on phones and tablets, and on any screen once it has been touched.
 * A laptop with a touch screen gets the buttons only when a finger is used.
 */
export function useTouch() {
  const [touch, setTouch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  useEffect(() => {
    if (touch) return;
    const onPointer = (e: PointerEvent) => e.pointerType === "touch" && setTouch(true);
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [touch]);
  return touch;
}
