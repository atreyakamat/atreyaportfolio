export function clock(t: number, digits = 2) {
  if (!Number.isFinite(t) || t <= 0) return "--:--." + "-".repeat(digits);
  const scale = 10 ** digits;
  const total = Math.floor(t * scale + 1e-6);
  const m = Math.floor(total / scale / 60);
  const s = Math.floor(total / scale) % 60;
  const f = total % scale;
  return `${m}:${String(s).padStart(2, "0")}.${String(f).padStart(digits, "0")}`;
}

export const cash = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
