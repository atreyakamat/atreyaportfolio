import type { Quality, Settings } from "../state/settings";

export interface Tier {
  /** Highest pixel ratio. */
  dpr: number;
  /** Sun shadow maps: 0 for none, 2 adds a sharp one near the car. */
  shadows: number;
  bloom: boolean;
  samples: number;
  rain: number;
  /** Normal and roughness maps, and flake in paint. */
  relief: boolean;
  /** Screen-space occlusion, on top of the baked kind every tier has. */
  ao: boolean;
  /** Edge light on cars. */
  rim: boolean;
  /** Light shining through leaves, awnings and tail lenses. */
  scatter: boolean;
  /** Real reflections in wet road, harbour and garage floor. */
  mirror: boolean;
  /** Longest edge of dented bodywork in metres. Shorter bends more smoothly. */
  dent: number;
  /** How far city streets are drawn, and how far trees and lamps are, in metres. */
  view: number;
  props: number;
  /** Moving light off the harbour onto stone and concrete. */
  caustics: boolean;
  /** Volumetric mist and light beams. Lower tiers keep plain distance fog. */
  fog: boolean;
}

export const TIERS: Tier[] = [
  // Very low: for old laptops and cheap phones, and machines drawing without a graphics card.
  { dpr: 0.6, shadows: 0, bloom: false, samples: 0, rain: 120, relief: false, ao: false, rim: false, scatter: false, mirror: false, caustics: false, fog: false, dent: 0.9, view: 320, props: 60 },
  { dpr: 0.8, shadows: 0, bloom: false, samples: 0, rain: 350, relief: false, ao: false, rim: false, scatter: false, mirror: false, caustics: false, fog: false, dent: 0.6, view: 460, props: 130 },
  { dpr: 1, shadows: 1, bloom: true, samples: 0, rain: 800, relief: true, ao: false, rim: true, scatter: false, mirror: false, caustics: false, fog: false, dent: 0.3, view: 680, props: 210 },
  { dpr: 1.5, shadows: 2, bloom: true, samples: 4, rain: 1400, relief: true, ao: true, rim: true, scatter: true, mirror: true, caustics: true, fog: true, dent: 0.17, view: 960, props: 300 },
];

/** The tier with whatever the player switched off taken out. */
export function withSwitches(t: Tier, s: Pick<Settings, "reflections" | "fog" | "occlusion" | "shadows">): Tier {
  return {
    ...t,
    mirror: t.mirror && s.reflections,
    fog: t.fog && s.fog,
    ao: t.ao && s.occlusion,
    shadows: s.shadows ? t.shadows : 0,
  };
}

export const tierFor = (q: Quality) => (q === "minimum" ? 0 : q === "low" ? 1 : q === "medium" ? 2 : 3);

/** What the browser will say about the machine. Anything may be missing. */
export interface Machine {
  /** Name of whatever draws the picture. */
  renderer?: string;
  /** Gigabytes, as browsers round it. */
  memory?: number;
  cores?: number;
  /** A phone or tablet. */
  touch?: boolean;
}

/**
 * Where "auto" starts, so a weak machine does not have to stutter its way
 * down from the top. Auto only steps down from here, so guess high when unsure.
 */
export function startTier(m: Machine) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(m.renderer ?? "")) return 0;
  if ((m.memory ?? 8) <= 2) return 0;
  if ((m.memory ?? 8) <= 4 || (m.cores ?? 8) <= 2) return 1;
  return m.touch ? 2 : 3;
}

/**
 * Watches frame time and picks a resolution. It drops quickly when frames run
 * long, climbs slowly, and remembers a ceiling that proved too high.
 */
export class Governor {
  scale = 1;
  tier: number;
  private sum = 0;
  private n = 0;
  private calm = 0;
  private ceiling = 1;
  private warmup = 2.5;
  private low = 0;

  constructor(
    tier = 3,
    private readonly floor = 0.6,
  ) {
    this.tier = tier;
  }

  /** Feed one frame. Returns true when the scale or tier changed. */
  feed(dt: number): boolean {
    // Loading and tab switches are not slow frames.
    if (dt > 0.25) return false;
    if (this.warmup > 0) {
      this.warmup -= dt;
      return false;
    }
    this.sum += dt;
    this.n++;
    if (this.sum < 0.75) return false;
    const ms = (this.sum / this.n) * 1000;
    this.sum = 0;
    this.n = 0;
    // Hopelessly slow: small steps would take many seconds, so change tier at once.
    if (ms > 34 && this.tier > 0) {
      // Far too slow: skip a tier on the way down.
      this.tier = Math.max(0, this.tier - (ms > 70 ? 2 : 1));
      this.scale = this.tier ? 0.85 : 1;
      this.ceiling = 1;
      this.calm = this.low = 0;
      this.warmup = 1;
      return true;
    }
    if (ms > 18.6) {
      this.calm = 0;
      // The two lowest tiers may also go blurrier than the rest.
      const floor = this.tier <= 1 ? Math.min(this.floor, 0.5) : this.floor;
      if (this.scale > floor + 0.01) {
        this.ceiling = Math.max(floor, this.scale - 0.05);
        this.scale = Math.max(floor, this.scale * Math.max(0.75, Math.sqrt(16.4 / ms)));
        return true;
      }
      if (++this.low >= 3 && this.tier > 0) {
        this.low = 0;
        this.tier--;
        this.scale = 0.85;
        this.ceiling = 1;
        this.warmup = 1.5;
        return true;
      }
      return false;
    }
    this.low = 0;
    this.calm++;
    if (this.calm >= 8 && this.scale < this.ceiling - 0.01) {
      this.calm = 0;
      this.scale = Math.min(this.ceiling, this.scale + 0.06);
      return true;
    }
    return false;
  }
}
