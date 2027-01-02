import type { City } from "@/game/sim/city";
import type { Marker } from "@/game/sim/roam";

const charts = new Map<City, HTMLCanvasElement>();

/** Picture of a whole city, one pixel for 2 m, drawn once from the same data the cars drive on. */
export function chart(city: City): HTMLCanvasElement {
  const hit = charts.get(city);
  if (hit) return hit;
  const { cells, road, main, shut, reach, def } = city;
  const c = document.createElement("canvas");
  c.width = c.height = cells;
  const g = c.getContext("2d")!;
  const img = g.createImageData(cells, cells);
  const d = img.data;
  for (let r = 0, i = 0; r < cells; r++) {
    for (let k = 0; k < cells; k++, i++) {
      const x = k * 2 - reach;
      const z = r * 2 - reach;
      const edge = Math.max(Math.abs(x), Math.abs(z)) > def.size;
      const wet = !edge && shut[i] > 0;
      const green = def.green(x, z) > 0.5;
      const t = Math.min(1, Math.max(0, 0.5 - road[i] / 2.4));
      const [a, b, e] = edge ? [22, 26, 31] : wet ? [38, 74, 98] : green ? [43, 58, 46] : [41, 47, 55];
      const [p, q, s] = main[i] ? [243, 241, 234] : [150, 157, 163];
      d[i * 4] = a + (p - a) * t;
      d[i * 4 + 1] = b + (q - b) * t;
      d[i * 4 + 2] = e + (s - e) * t;
      d[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  charts.set(city, c);
  return c;
}

export const MARK: Record<Marker["kind"], { color: string; sign: string }> = {
  race: { color: "#ff5a3a", sign: "R" },
  trial: { color: "#39b8ff", sign: "T" },
  pursuit: { color: "#7a94ff", sign: "P" },
  job: { color: "#58d68d", sign: "D" },
  goal: { color: "#ffc21a", sign: "" },
  camera: { color: "#f3f1ea", sign: "S" },
  card: { color: "#ffe08a", sign: "" },
  sight: { color: "#d9a7ff", sign: "" },
};

/** A letter on a coloured disc, a square for a landmark, a small card for a postcard. */
export function drawMark(g: CanvasRenderingContext2D, kind: Marker["kind"], x: number, y: number, size: number, faded = false) {
  const { color, sign } = MARK[kind];
  g.save();
  g.globalAlpha = faded ? 0.45 : 1;
  g.translate(x, y);
  g.fillStyle = color;
  g.strokeStyle = "#14171c";
  g.lineWidth = Math.max(1.5, size * 0.22);
  g.beginPath();
  if (kind === "card") g.rect(-size * 0.6, -size * 0.42, size * 1.2, size * 0.84);
  else if (kind === "sight") {
    g.moveTo(0, -size);
    g.lineTo(size * 0.8, size * 0.7);
    g.lineTo(-size * 0.8, size * 0.7);
    g.closePath();
  } else g.arc(0, 0, kind === "camera" ? size * 0.75 : size, 0, Math.PI * 2);
  g.stroke();
  g.fill();
  if (sign) {
    g.fillStyle = "#14171c";
    g.font = `700 ${size * (kind === "camera" ? 1.1 : 1.45)}px "Arial Narrow", Arial, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(sign, 0, size * 0.08);
  }
  g.restore();
}

export function drawRoute(g: CanvasRenderingContext2D, route: [number, number][], width: number) {
  if (route.length < 2) return;
  g.beginPath();
  route.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
  g.strokeStyle = "#ffc21a";
  g.lineWidth = width;
  g.lineJoin = g.lineCap = "round";
  g.stroke();
}

/** Arrow for the car, pointing up when `turn` is 0. */
export function drawCar(g: CanvasRenderingContext2D, x: number, y: number, turn: number, size: number, color: string) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.beginPath();
  g.moveTo(0, -size);
  g.lineTo(size * 0.72, size * 0.8);
  g.lineTo(0, size * 0.42);
  g.lineTo(-size * 0.72, size * 0.8);
  g.closePath();
  g.fillStyle = color;
  g.strokeStyle = "#14171c";
  g.lineWidth = size * 0.28;
  g.stroke();
  g.fill();
  g.restore();
}
