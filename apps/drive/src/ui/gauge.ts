import type { Vehicle } from "@/game/sim/vehicle";

const A0 = Math.PI * 0.78;
const A1 = Math.PI * 2.02;

/** Rev counter with a painted kerb for a redline and nitro as the inner ring. */
export function drawGauge(g: CanvasRenderingContext2D, size: number, car: Vehicle, speed: number, unit: string) {
  const c = size / 2;
  const R = size * 0.44;
  g.clearRect(0, 0, size, size);
  g.lineCap = "butt";

  const disc = g.createRadialGradient(c, c, R * 0.2, c, c, R * 1.12);
  disc.addColorStop(0, "rgba(14,17,21,.78)");
  disc.addColorStop(0.85, "rgba(14,17,21,.6)");
  disc.addColorStop(1, "rgba(14,17,21,0)");
  g.fillStyle = disc;
  g.beginPath();
  g.arc(c, c, R * 1.12, 0, Math.PI * 2);
  g.fill();

  const at = (t: number) => A0 + (A1 - A0) * t;
  g.lineWidth = R * 0.1;
  g.strokeStyle = "rgba(243,241,234,.2)";
  g.beginPath();
  g.arc(c, c, R, A0, at(0.82));
  g.stroke();
  for (let i = 0; i < 6; i++) {
    g.strokeStyle = i % 2 ? "#f3f1ea" : "#e5322d";
    g.beginPath();
    g.arc(c, c, R, at(0.82 + i * 0.03), at(0.82 + (i + 1) * 0.03));
    g.stroke();
  }
  const rpm = Math.min(1, Math.max(0, car.rpm));
  g.strokeStyle = rpm > 0.84 ? "#ffc21a" : "#f3f1ea";
  g.beginPath();
  g.arc(c, c, R, A0, at(rpm));
  g.stroke();

  g.fillStyle = "#aeb4b8";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `600 ${R * 0.13}px "Arial Narrow", Arial, sans-serif`;
  for (let i = 0; i <= 8; i++) {
    const a = at(i / 8);
    g.fillText(String(i), c + Math.cos(a) * R * 0.84, c + Math.sin(a) * R * 0.84);
  }

  // Nitro ring.
  g.lineWidth = R * 0.075;
  g.strokeStyle = "rgba(57,184,255,.2)";
  g.beginPath();
  g.arc(c, c, R * 0.68, A0, A1);
  g.stroke();
  g.strokeStyle = car.nitroOn ? "#c9ecff" : "#39b8ff";
  g.beginPath();
  g.arc(c, c, R * 0.68, A0, at(Math.max(0.001, car.nitro)));
  g.stroke();

  g.fillStyle = "#f3f1ea";
  g.font = `italic 700 ${R * 0.62}px "Arial Narrow", Arial, sans-serif`;
  g.fillText(String(Math.round(speed)), c - R * 0.03, c + R * 0.02);
  g.fillStyle = "#aeb4b8";
  g.font = `500 ${R * 0.15}px "Arial Narrow", Arial, sans-serif`;
  g.fillText(unit, c, c + R * 0.38);
  g.fillStyle = rpm > 0.9 ? "#ffc21a" : "#f3f1ea";
  g.font = `italic 700 ${R * 0.36}px "Arial Narrow", Arial, sans-serif`;
  g.fillText(car.gear < 0 ? "R" : String(car.gear), c + R * 0.62, c + R * 0.6);
}
