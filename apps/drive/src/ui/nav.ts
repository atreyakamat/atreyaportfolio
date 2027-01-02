/** Moves focus between controls with arrows, the way a console menu does. */
export type Dir = "up" | "down" | "left" | "right";

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Index of the best control in a direction, or -1. Pure, so it can be tested. */
export function pickNext(from: Box, boxes: Box[], dir: Dir): number {
  const mid = (b: Box) => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });
  const a = mid(from);
  let best = -1;
  let bestScore = Infinity;
  boxes.forEach((b, i) => {
    const m = mid(b);
    const vertical = dir === "up" || dir === "down";
    const sign = dir === "up" || dir === "left" ? -1 : 1;
    const ahead = vertical ? (m.y - a.y) * sign : (m.x - a.x) * sign;
    if (ahead < 3) return;
    // Zero when the two overlap on the other axis.
    const aside = vertical
      ? Math.max(0, b.left - from.right, from.left - b.right)
      : Math.max(0, b.top - from.bottom, from.top - b.bottom);
    if (!vertical && aside > 0) return;
    const drift = vertical ? Math.abs(b.left - from.left) * 0.05 : Math.abs(m.y - a.y) * 0.5;
    const score = ahead + aside * 2.5 + drift;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

const SELECTOR = "button:not(:disabled), input:not(:disabled)";

const controls = () =>
  [...document.querySelectorAll<HTMLElement>(SELECTOR)].filter((e) => e.offsetParent !== null);

export function focusFirst() {
  const list = controls();
  (list.find((e) => e.dataset.first !== undefined) ?? list[0])?.focus({ preventScroll: true });
}

export function moveFocus(dir: Dir) {
  const list = controls();
  const now = document.activeElement as HTMLElement | null;
  if (!now || !list.includes(now)) return focusFirst();
  if (now instanceof HTMLInputElement && now.type === "range" && (dir === "left" || dir === "right")) {
    const step = Number(now.step) || 0.1;
    // React listens for the native setter plus an input event.
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    set?.call(now, String(Number(now.value) + (dir === "right" ? step : -step)));
    now.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  const others = list.filter((e) => e !== now);
  const i = pickNext(now.getBoundingClientRect(), others.map((e) => e.getBoundingClientRect()), dir);
  if (i < 0) return;
  others[i].focus();
  others[i].scrollIntoView({ block: "nearest" });
}

/** A ring is drawn round the focused control while keys or pad are in use. */
export function markKeyboard(on: boolean) {
  document.documentElement.toggleAttribute("data-keys", on);
}
