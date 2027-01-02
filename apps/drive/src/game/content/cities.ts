import type { CityDef, Landmark, Pt, Quarter } from "../sim/city";

/**
 * Six cities to drive. Their shape, water, hills and landmarks take after the
 * real places, but every street, shop and building is invented. On the map x
 * runs east and z runs south.
 */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Metres inside a river of half-width `hw`. */
function river(pts: Pt[], hw: number) {
  // Bends are rounded by sampling a spline once.
  const line: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let k = 0; k < 6; k++) {
      const t = k / 6;
      const f = (n: 0 | 1) => b[n] + 0.5 * t * (c[n] - a[n] + t * (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n] + t * (3 * (b[n] - c[n]) + d[n] - a[n])));
      line.push([f(0), f(1)]);
    }
  }
  line.push(pts[pts.length - 1]);
  return (x: number, z: number) => {
    let best = Infinity;
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1];
      const dx = line[i][0] - ax;
      const dz = line[i][1] - az;
      const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
      const d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2;
      if (d < best) best = d;
    }
    return hw - Math.sqrt(best);
  };
}
const pool = (cx: number, cz: number, r: number) => (x: number, z: number) => r - Math.hypot(x - cx, z - cz);
const bump = (cx: number, cz: number, r: number, h: number) => (x: number, z: number) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
const inside = (parks: [number, number, number][], x: number, z: number) => parks.some(([px, pz, r]) => Math.hypot(px - x, pz - z) < r + 4);

// --- London ------------------------------------------------------------------
const thames = river([[-560, 1500], [-420, 820], [-330, 420], [-300, 120], [-180, -60], [40, -110], [300, -80], [560, 0], [820, 140], [1500, 200]], 58);
const londonParks: [number, number, number][] = [[-590, -480, 120], [560, 640, 100], [-90, 420, 55]];
const brick: Omit<Quarter, "name" | "x" | "z" | "angle"> = {
  a: 92, b: 126, hw: 5.2, floors: [3, 6], kinds: [0, 3, 4], tints: ["#a4654c", "#b98a62", "#d8cdb8", "#e6e0d2", "#8d5747", "#c9b897"],
  roof: "gable", roofs: ["#4b4f55", "#5a5a5e", "#43464c"], width: [11, 19], depth: [12, 17], gap: 0, shops: 0.5, signs: 0.35,
};
const LONDON: CityDef = {
  id: "london", name: "London", country: "England", blurb: "Brick terraces, river bridges and grey skies.",
  size: 820, drive: "left", seed: 11, beach: false, water: thames,
  green: (x, z) => (inside(londonParks, x, z) ? 1 : 0),
  circuit: {
    blurb: "Over the river twice, between the bridge towers and along both banks.",
    points: [[-520, 190, 50], [-90, 190, 70], [60, 88, 80], [380, 130, 120], [560, 150, 45], [560, -210, 50], [240, -250, 200], [-100, -205, 200], [-400, -100, 90], [-520, 30, 70]],
    start: [200, 108],
  },
  roads: [
    { pts: [[60, -480], [62, -250], [62, 90], [100, 300], [150, 570]], hw: 8 },
    { pts: [[-780, -400], [-430, -390], [-100, -470], [250, -490], [560, -430], [780, -440]], hw: 8 },
    { pts: [[-300, 600], [-140, 560], [160, 575], [420, 430], [780, 440]], hw: 7 },
    { pts: [[-690, -780], [-650, -340], [-640, 60], [-680, 420], [-640, 780]], hw: 7 },
    { pts: [[-520, 190], [-650, 200], [-790, 190]], hw: 7 },
    { pts: [[560, -210], [600, -430], [590, -780]], hw: 7 },
    { pts: [[-200, -190], [-230, -430], [-250, -780]], hw: 6.5 },
  ],
  quarters: [
    { ...brick, name: "West End", x: -330, z: -420, angle: 6, floors: [4, 7], shops: 0.8, signs: 0.6, tints: ["#e6e0d2", "#d8cdb8", "#efe9dc", "#c9b897"] },
    { ...brick, name: "Kensal Green", x: -690, z: -80, angle: -8, setback: 5 },
    { ...brick, name: "The City", x: 360, z: -400, angle: 17, a: 78, b: 88, kinds: [1, 2, 3], floors: [5, 11], roof: "flat", tints: ["#d8d2c4", "#c5ccd0", "#e2ddd0", "#b9bfc2"], width: [15, 26], depth: [15, 24], towers: [0.2, 18, 40] },
    { ...brick, name: "Bankside", x: 200, z: 330, angle: -11, floors: [3, 8], shops: 0.6 },
    { ...brick, name: "Docklands", x: 700, z: -260, angle: 4, kinds: [0, 1, 2], floors: [4, 9], roof: "flat", towers: [0.12, 14, 30] },
    { ...brick, name: "Lambeth", x: -160, z: 560, angle: 9 },
    { ...brick, name: "Southwark", x: 620, z: 420, angle: -6 },
    { ...brick, name: "Chelsea", x: -650, z: 520, angle: 12, tints: ["#efe9dc", "#e6e0d2", "#a4654c"] },
  ],
  parks: londonParks,
  landmarks: [
    { id: "clock", name: "The Clock Tower", x: -412, z: 268, turn: 0, r: 62, solid: [[4, -42, 13, 13], [4, 14, 26, 92]] },
    { id: "wheel", name: "The River Wheel", x: -206, z: 92, turn: 82, r: 34, solid: [[0, 0, 8, 10]], near: 68 },
    { id: "bridge", name: "Twin Tower Bridge", x: 560, z: 0, turn: 0, r: 30, solid: [[14.6, -34, 6.4, 13], [-14.6, -34, 6.4, 13], [14.6, 34, 6.4, 13], [-14.6, 34, 6.4, 13]], near: 40 },
    { id: "dome", name: "The Great Dome", x: 170, z: -335, turn: 10, r: 48, solid: [[0, 0, 34, 62], [0, 6, 56, 20]] },
    { id: "spire", name: "The Glass Spire", x: 262, z: 200, turn: 20, r: 40, solid: [[0, 0, 34, 34]] },
    { id: "column", name: "The Admiral's Column", x: -290, z: -230, turn: 0, r: 30, solid: [[0, 0, 7, 7]] },
  ],
  trees: { street: "tree", gap: 19, wild: "tree", count: 420 },
  rides: [["saloon", 5], ["van", 2], ["cab", 5], ["bus", 4]],
  signs: [
    { text: "FOX & BARREL", sub: "public house", color: "#ffcf6a" }, { text: "CHIPS", sub: "fried daily", color: "#58d6ff" }, { text: "HALF PENNY", sub: "books", color: "#ff7a5a" }, { text: "TEA ROOM", color: "#8affc0" },
    { text: "THE DRUM", sub: "music hall", color: "#ff62b0" }, { text: "MARLOW'S", sub: "tailor", color: "#ffe9b0" }, { text: "CURRY MILE", color: "#ff9a3a" }, { text: "OLD KILN", sub: "bakery", color: "#ffd08a" },
    { text: "NIGHT CABS", color: "#ffe45c" }, { text: "RED LION YARD", color: "#ff4a4a" }, { text: "PENROSE", sub: "chemist", color: "#66ffa0" }, { text: "MIND THE CUP", sub: "coffee", color: "#ffffff" },
    { text: "REVUE", sub: "tonight", color: "#ff5ad0", tall: true }, { text: "HOTEL", color: "#ffb13d", tall: true }, { text: "VINYL", color: "#6aa8ff", tall: true }, { text: "BAGELS", color: "#ffe08a", tall: true },
  ],
};

// --- Singapore ---------------------------------------------------------------
const bay = pool(60, 90, 178);
const bayWest = pool(-60, 30, 110);
const channel = river([[70, 100], [200, 330], [330, 560], [460, 900], [600, 1500]], 52);
const creek = river([[-60, 20], [-250, -60], [-430, -190], [-760, -250], [-1500, -260]], 22);
const sgParks: [number, number, number][] = [[520, 330, 105], [-600, -560, 110], [-360, 420, 60]];
const block: Omit<Quarter, "name" | "x" | "z" | "angle"> = {
  a: 118, b: 132, hw: 6.4, floors: [8, 16], kinds: [1, 2, 4], tints: ["#f0eee6", "#dfe7ea", "#e8dfd0", "#cfe0dc", "#f3d9c4"], roof: "flat",
  width: [19, 30], depth: [15, 22], gap: 5, setback: 6, shops: 0.4, signs: 0.5, towers: [0.25, 22, 40],
};
const shophouse: Partial<Quarter> = {
  a: 74, b: 96, hw: 5.2, floors: [2, 3], kinds: [0, 3], tints: ["#f2b8a0", "#a8d8c8", "#f4dc92", "#b8cdf0", "#f0c0d0", "#d8ecc0"], roof: "gable", roofs: ["#b5583c", "#a34e36"], width: [8, 13], depth: [14, 18], gap: 0, setback: 3.4, shops: 0.95, signs: 0.7, towers: undefined,
};
const SINGAPORE: CityDef = {
  id: "singapore", name: "Singapore", country: "Singapore", blurb: "Glass towers round a warm bay, gardens and shophouses.",
  size: 800, drive: "left", seed: 23, beach: false,
  water: (x, z) => Math.max(bay(x, z), bayWest(x, z), channel(x, z), creek(x, z), z - 690),
  green: (x, z) => (inside(sgParks, x, z) ? 1 : 0.12),
  circuit: {
    blurb: "A lap of the bay: creek bridge, long north straight, and home over the channel.",
    points: [[-240, 345, 60], [-250, 60, 200], [-215, -205, 70], [80, -215, 200], [335, -165, 80], [365, 120, 200], [345, 355, 60], [60, 372, 200]],
    start: [-60, 360],
  },
  roads: [
    { pts: [[-780, -390], [-420, -410], [0, -440], [420, -410], [780, -390]], hw: 9 },
    { pts: [[-470, -780], [-450, -410], [-440, 60], [-470, 420], [-450, 650]], hw: 8 },
    { pts: [[620, -780], [600, -400], [640, 0], [650, 430], [620, 660]], hw: 8 },
    { pts: [[-780, 500], [-450, 490], [-150, 530], [100, 545], [340, 520], [640, 540], [780, 545]], hw: 8 },
    { pts: [[-215, -205], [-210, -420], [-190, -780]], hw: 7 },
    { pts: [[220, -200], [230, -420], [250, -780]], hw: 7 },
    { pts: [[365, 60], [520, 30], [780, 20]], hw: 7 },
    { pts: [[-250, 110], [-450, 120], [-780, 130]], hw: 7 },
  ],
  quarters: [
    { ...block, name: "Raffles Quay", x: -330, z: 180, angle: 8, floors: [12, 24], towers: [0.6, 30, 58], kinds: [2, 1], setback: 4.5 },
    { ...block, name: "Kampong Lane", x: 330, z: -480, angle: -14, ...shophouse },
    { ...block, name: "Peranakan Row", x: 720, z: -180, angle: 6, ...shophouse },
    { ...block, name: "Orchard Hill", x: -330, z: -600, angle: 11 },
    { ...block, name: "Marina East", x: 520, z: 180, angle: 3, floors: [10, 20] },
    { ...block, name: "Harbour Estate", x: -560, z: 330, angle: -4 },
    { ...block, name: "Civic Green", x: 40, z: -330, angle: 0, floors: [4, 9], tints: ["#f4f0e4", "#e8e2d2"], towers: [0.3, 18, 34] },
  ],
  parks: sgParks,
  landmarks: [
    { id: "deck", name: "Three Towers and the Sky Deck", x: 455, z: 110, turn: 4, r: 62, solid: [[0, -48, 24, 26], [0, 0, 24, 26], [0, 48, 24, 26]] },
    { id: "giants", name: "The Giant Trees", x: 505, z: 330, turn: 0, r: 58, solid: [[0, 0, 5, 5], [26, 18, 4, 4], [-24, 22, 4, 4], [20, -26, 4, 4], [-22, -20, 4, 4], [2, 40, 4, 4]], near: 116 },
    { id: "bigwheel", name: "The Bay Wheel", x: 258, z: -72, turn: -40, r: 34, solid: [[0, 0, 9, 12]] },
    { id: "shells", name: "The Spiked Shells", x: 30, z: -152, turn: 0, r: 40, solid: [[-20, 0, 30, 26], [20, 0, 30, 26]] },
    { id: "lotus", name: "The Lotus Hall", x: 296, z: 112, turn: 0, r: 30, solid: [[0, 0, 22, 22]] },
  ],
  trees: { street: "palm", gap: 17, wild: "tree", count: 620 },
  rides: [["saloon", 7], ["van", 2], ["cab", 4], ["bus", 2]],
  signs: [
    { text: "KOPI CORNER", color: "#ffb13d" }, { text: "HAWKER HALL", sub: "level 1", color: "#ff5a4a" }, { text: "ORCHID", sub: "florist", color: "#ff7ad8" }, { text: "SATAY CLUB", color: "#ffcf4a" },
    { text: "MERANTI", sub: "gallery", color: "#7dff9a" }, { text: "BLUE TIGER", sub: "bar", color: "#4ab8ff" }, { text: "KAYA & CO", color: "#ffe9a0" }, { text: "TIDEMARK", sub: "bank", color: "#5affd8" },
    { text: "LAKSA HOUSE", color: "#ff8a4a" }, { text: "MONSOON", sub: "records", color: "#a08aff" }, { text: "DURIAN 88", color: "#d8ff5a" }, { text: "LITTLE LAMP", sub: "electrics", color: "#ffffff" },
    { text: "SKYBAR", color: "#ff5ad0", tall: true }, { text: "HOTEL", color: "#5ad8ff", tall: true }, { text: "DIM SUM", color: "#ff5a4a", tall: true }, { text: "ARCADE", color: "#8aff6a", tall: true },
  ],
};

// --- Tokyo -------------------------------------------------------------------
const sumida = river([[520, -1500], [470, -760], [440, -300], [520, 60], [590, 380], [640, 800], [700, 1500]], 42);
const tokyoParks: [number, number, number][] = [[130, -540, 70], [-120, 160, 48]];
const tight: Omit<Quarter, "name" | "x" | "z" | "angle"> = {
  a: 58, b: 74, hw: 4.6, floors: [2, 7], kinds: [1, 3, 4], tints: ["#e4dfd4", "#cfd2d2", "#d8c8b4", "#f0ece2", "#b8bcbc", "#c9b8a8"], roof: "flat",
  width: [8, 15], depth: [9, 14], gap: 0.8, setback: 2.4, shops: 0.6, signs: 0.6,
};
const TOKYO: CityDef = {
  id: "tokyo", name: "Tokyo", country: "Japan", blurb: "Tight blocks, stacked signs and trains overhead.",
  size: 760, drive: "left", seed: 37, beach: false,
  water: (x, z) => Math.max(sumida(x, z), (x + z - 1120) / 1.414),
  green: (x, z) => (inside(tokyoParks, x, z) ? 1 : 0),
  circuit: {
    blurb: "Under the railway, through the big crossing, and a flat-out run past the red tower.",
    points: [[-440, 330, 60], [-440, -60, 300], [-400, -330, 75], [-60, -390, 150], [240, -335, 70], [270, -60, 130], [180, 120, 130], [230, 345, 60], [-100, 390, 250]],
    start: [-440, 120],
  },
  roads: [
    { pts: [[-740, -60], [-440, -60], [-90, -90], [265, -60], [440, -30], [740, -20]], hw: 9 },
    { pts: [[-740, 480], [-300, 520], [40, 540], [420, 420], [590, 400], [720, 330]], hw: 7 },
    { pts: [[-740, -540], [-300, -560], [0, -610], [320, -560], [460, -540], [740, -560]], hw: 7 },
    { pts: [[-90, -740], [-60, -390], [-90, -90], [-110, 390], [-90, 720]], hw: 7 },
    { pts: [[-640, -740], [-620, -300], [-640, 200], [-620, 720]], hw: 7 },
    { pts: [[640, -740], [640, -300], [690, 60], [720, 330]], hw: 6.5 },
    { pts: [[320, -740], [330, -540], [340, -200], [370, 100], [400, 420], [360, 640]], hw: 6.5 },
  ],
  quarters: [
    { ...tight, name: "Kagami Crossing", x: -440, z: -60, angle: 4, floors: [6, 12], shops: 1, signs: 1, a: 66, weight: 0.8, kinds: [1, 2, 4], width: [12, 20], depth: [12, 18], towers: [0.15, 16, 28] },
    { ...tight, name: "Sakuragi", x: -300, z: -500, angle: -12 },
    { ...tight, name: "Hinode Park", x: 160, z: -480, angle: 9 },
    { ...tight, name: "Aka Hill", x: 20, z: 130, angle: 14, floors: [3, 10], towers: [0.12, 18, 36], width: [12, 20], depth: [12, 18], a: 70, b: 84 },
    { ...tight, name: "Kawabata", x: 640, z: -200, angle: -5 },
    { ...tight, name: "Shiokaze", x: 200, z: 560, angle: -8 },
    { ...tight, name: "Yanagi", x: -520, z: 480, angle: 18 },
    { ...tight, name: "Ginza-dori", x: 330, z: 60, angle: 2, floors: [6, 12], shops: 0.9, signs: 0.9, kinds: [1, 2], width: [12, 22], depth: [12, 18], towers: [0.2, 16, 30], a: 72, b: 80 },
  ],
  parks: tokyoParks,
  landmarks: [
    { id: "redtower", name: "The Red Tower", x: 60, z: 225, turn: 45, r: 58, solid: [[22, 22, 7, 7], [-22, 22, 7, 7], [22, -22, 7, 7], [-22, -22, 7, 7], [0, 0, 18, 18]] },
    { id: "needle", name: "The Sky Needle", x: 575, z: -300, turn: 0, r: 40, solid: [[0, 0, 24, 24]] },
    { id: "pagoda", name: "Five Storey Pagoda", x: 130, z: -545, turn: 9, r: 46, solid: [[0, 0, 13, 13], [-26, 14, 20, 14], [8, 40, 3, 3], [-8, 40, 3, 3]] },
    { id: "crossing", name: "The Scramble", x: -440, z: -60, turn: 0, r: 0, solid: [], near: 30 },
  ],
  rail: [[-1200, 40], [-740, 60], [-520, 180], [-260, 240], [-190, 60], [-200, -200], [0, -270], [340, -270], [760, -330], [1300, -400]],
  trees: { street: "tree", gap: 34, wild: "blossom", count: 150 },
  rides: [["saloon", 4], ["van", 3], ["boxcab", 5], ["bus", 1], ["scooter", 1]],
  signs: [
    { text: "ラーメン", sub: "ramen", color: "#ff5a3a" }, { text: "カラオケ", sub: "karaoke", color: "#ff5ad0" }, { text: "すし", sub: "sushi", color: "#ffffff" }, { text: "MOON GAMES", color: "#6affea" },
    { text: "喫茶", sub: "coffee", color: "#ffcf7a" }, { text: "PACHI PACHI", color: "#ffe04a" }, { text: "うどん", sub: "udon", color: "#ff9a4a" }, { text: "NEKO", sub: "radio", color: "#7aa8ff" },
    { text: "本", sub: "books", color: "#aaff8a" }, { text: "24時間", sub: "open", color: "#5affa0" }, { text: "焼肉", sub: "grill", color: "#ff4a4a" }, { text: "KUMO", sub: "cameras", color: "#4ac8ff" },
    { text: "ホテル", color: "#ff7ac0", tall: true }, { text: "居酒屋", color: "#ff5a3a", tall: true }, { text: "ゲーム", color: "#5ad8ff", tall: true }, { text: "カメラ", color: "#ffe04a", tall: true },
  ],
};

// --- Goa ---------------------------------------------------------------------
const goaSea = (x: number, z: number) => (-430 + 46 * Math.sin(z / 210) + 20 * Math.sin(z / 90) - x) * 0.96;
const mandovi = river([[-900, 350], [-380, 335], [-100, 300], [200, 330], [420, 290], [800, 240], [1500, 200]], 46);
const goaParks: [number, number, number][] = [];
const village: Omit<Quarter, "name" | "x" | "z" | "angle"> = {
  a: 150, b: 168, hw: 4.6, skip: 0.2, floors: [1, 2], kinds: [3], tints: ["#f4d35e", "#ee964b", "#7fc8a9", "#f7f4ea", "#e07a5f", "#8ecae6", "#f2a6b0"], roof: "hip", roofs: ["#a5472e", "#b5563a", "#8f3f2a"],
  width: [10, 16], depth: [9, 13], gap: 11, setback: 7, shops: 0.35, signs: 0.6,
};
const GOA: CityDef = {
  id: "goa", name: "Goa", country: "India", blurb: "Beach road, palm shade, bright houses and river bridges.",
  size: 820, drive: "left", seed: 41, beach: true,
  water: (x, z) => Math.max(goaSea(x, z), mandovi(x, z)),
  hills: (x, z) => 3 + bump(-250, -720, 190, 34)(x, z) + bump(620, -560, 260, 36)(x, z) + bump(560, 640, 240, 24)(x, z) + 1.2 * Math.sin(x / 130) * Math.sin(z / 150),
  green: () => 0.92,
  circuit: {
    blurb: "Down the beach road, over the river, and back through the villages.",
    points: [[-280, -530, 60], [-300, -190, 220], [-250, 90, 100], [-70, 165, 60], [-60, 520, 70], [400, 545, 80], [430, 120, 160], [300, -160, 140], [340, -480, 90], [40, -560, 170]],
    start: [-296, -200],
  },
  roads: [
    { pts: [[-780 + 420, -640], [-250, -640], [-40, -690], [340, -700], [640, -720], [780, -640]], hw: 6 },
    { pts: [[340, -480], [560, -420], [720, -260], [700, 0], [600, 140], [430, 150]], hw: 6 },
    { pts: [[-300, -190], [-60, -170], [130, -140], [300, -160]], hw: 6 },
    { pts: [[400, 545], [600, 520], [740, 430], [780, 420]], hw: 6 },
    { pts: [[-60, 520], [-260, 560], [-330, 700], [-100, 760], [300, 730], [400, 545]], hw: 6 },
    { pts: [[720, -260], [780, -640]], hw: 5.5 },
    { pts: [[600, 140], [650, 330], [600, 520]], hw: 6 },
    { pts: [[-280, -530], [-250, -640]], hw: 6 },
  ],
  quarters: [
    { ...village, name: "Palm Beach Road", x: -260, z: -260, angle: 4, shops: 0.7, a: 110, b: 120, gap: 7 },
    { ...village, name: "Fontana", x: 60, z: 40, angle: -10, a: 76, b: 92, gap: 1.5, setback: 3.4, floors: [2, 3], shops: 0.6, skip: 0.1 },
    { ...village, name: "Paddy Fields", x: 560, z: -120, angle: 12, a: 190, b: 210, gap: 26 },
    { ...village, name: "Fort Road", x: -120, z: -620, angle: 8 },
    { ...village, name: "South Bank", x: 160, z: 640, angle: -4, a: 120, b: 140, gap: 8 },
    { ...village, name: "Cashew Hill", x: 660, z: 600, angle: 20, gap: 20 },
  ],
  parks: goaParks,
  landmarks: [
    { id: "church", name: "The White Church", x: 100, z: -250, turn: 180, r: 48, solid: [[0, 6, 26, 40]] },
    { id: "fort", name: "The Fort and Lighthouse", x: -290, z: -745, turn: 0, r: 46, solid: [[0, 0, 11, 11], [0, -26, 60, 5], [30, -6, 5, 44], [-30, -6, 5, 44]] },
    { id: "shacks", name: "The Beach Shacks", x: -368, z: -60, turn: 94, r: 40, solid: [[-24, 0, 12, 9], [-4, 2, 12, 9], [17, -1, 12, 9]] },
    { id: "basilica", name: "The Red Basilica", x: 300, z: 640, turn: 20, r: 46, solid: [[0, 0, 24, 52]] },
  ],
  trees: { street: "palm", gap: 24, wild: "palm", count: 1500 },
  rides: [["saloon", 4], ["van", 2], ["rickshaw", 5], ["scooter", 6], ["bus", 1]],
  signs: [
    { text: "FISH CURRY", sub: "rice plate", color: "#ffb13d" }, { text: "TIDE SHACK", color: "#4affd8" }, { text: "MANGO BAR", color: "#ffcf3a" }, { text: "SUSEGAD", sub: "rooms", color: "#ff8ac0" },
    { text: "SPICE BARN", color: "#ff6a3a" }, { text: "COCO", sub: "surf hire", color: "#8aff8a" }, { text: "CASA AZUL", color: "#6ab8ff" }, { text: "DRUM NIGHT", sub: "friday", color: "#d87aff" },
    { text: "CHAI", sub: "hot", color: "#ffd9a0" }, { text: "TWO WHEELS", sub: "scooters", color: "#ffffff" }, { text: "PAO", sub: "bakery", color: "#ffe08a" }, { text: "SEA LAMP", color: "#5affea" },
    { text: "BAR", color: "#ff5a8a", tall: true }, { text: "HOSTEL", color: "#7affa0", tall: true }, { text: "CASHEW", color: "#ffcf6a", tall: true }, { text: "YOGA", color: "#c0a0ff", tall: true },
  ],
};

// --- Bali --------------------------------------------------------------------
const baliSea = (x: number, z: number) => (z - 560 - 42 * Math.sin(x / 190 + 1) - 16 * Math.sin(x / 70)) * 0.96;
const lagoon = pool(-520, 330, 96);
const baliHills = (x: number, z: number) =>
  2.2 + 62 * smooth(380, -820, z) + bump(-420, -330, 210, 16)(x, z) + bump(330, -180, 170, 12)(x, z) + 5 * Math.sin(x / 120) * Math.sin(z / 140) * smooth(380, 100, z);
const BALI: CityDef = {
  id: "bali", name: "Bali", country: "Indonesia", blurb: "Rice terraces, temple gates and a climb toward the volcano.",
  size: 820, drive: "left", seed: 53, beach: true,
  water: (x, z) => Math.max(baliSea(x, z), lagoon(x, z)),
  hills: baliHills,
  green: () => 1,
  circuit: {
    blurb: "From the surf up through the terraces and back down in one long rush.",
    points: [[-250, 440, 60], [-265, 160, 220], [-390, -60, 90], [-270, -320, 100], [40, -420, 170], [330, -330, 100], [260, -60, 100], [410, 150, 100], [330, 440, 70], [60, 455, 200]],
    start: [150, 450],
  },
  roads: [
    { pts: [[-780, 180], [-560, 170], [-265, 160], [0, 130], [240, 40], [330, -10]], hw: 6 },
    { pts: [[330, 440], [560, 420], [760, 330], [740, 60], [560, -60], [330, -30]], hw: 6 },
    { pts: [[40, -420], [30, -600], [200, -740], [480, -700], [560, -460], [330, -330]], hw: 6 },
    { pts: [[-270, -320], [-480, -420], [-700, -380], [-760, -100], [-780, 180]], hw: 6 },
    { pts: [[-480, -420], [-420, -640], [-180, -720], [30, -600]], hw: 5.5 },
    { pts: [[560, -460], [740, -300], [740, 60]], hw: 5.5 },
    { pts: [[0, 130], [20, 455]], hw: 6 },
    { pts: [[0, 130], [-40, -140], [40, -420]], hw: 5.5 },
  ],
  quarters: [
    { ...village, name: "Pantai", x: 40, z: 380, angle: 3, a: 96, b: 104, gap: 5, shops: 0.7, tints: ["#e9dfca", "#d8b892", "#c98f64", "#f1ece0"], roofs: ["#8f4a30", "#7a5a3a"], roof: "hip" },
    { ...village, name: "Rice Terraces", x: 40, z: -230, angle: 14, a: 230, b: 240, gap: 40, skip: 0.4, tints: ["#c98f64", "#d8b892", "#b5764f"], roof: "thatch", roofs: ["#8a7350", "#7a6644"] },
    { ...village, name: "Gunung Road", x: 0, z: -680, angle: 0, a: 220, b: 220, gap: 30, skip: 0.4, tints: ["#c98f64", "#d8b892"], roof: "thatch", roofs: ["#8a7350", "#7a6644"] },
    { ...village, name: "Lagoon", x: -620, z: 200, angle: 10, gap: 14, tints: ["#e9dfca", "#c98f64"], roof: "thatch", roofs: ["#8a7350", "#7a6644"] },
    { ...village, name: "Surf Point", x: 620, z: 200, angle: -12, gap: 12, tints: ["#f1ece0", "#8ecae6", "#e9dfca"], roofs: ["#8f4a30", "#7a5a3a"] },
  ],
  parks: [],
  landmarks: [
    { id: "gate", name: "The Split Gate", x: -160, z: -20, turn: 60, r: 42, solid: [[9, 0, 9, 6], [-9, 0, 9, 6], [0, -24, 13, 13]] },
    { id: "lagoon", name: "The Water Temple", x: -470, z: 268, turn: 200, r: 26, solid: [[0, 0, 14, 10]], near: 46 },
    { id: "terraces", name: "The Rice Terraces", x: 150, z: -215, turn: 0, r: 60, solid: [[0, 0, 7, 6]], near: 70 },
    { id: "stairs", name: "The Mountain Temple", x: -130, z: -575, turn: 20, r: 50, solid: [[0, -16, 13, 13], [-18, 2, 10, 10], [18, 2, 10, 10], [7, 28, 5, 4], [-7, 28, 5, 4]] },
    { id: "rock", name: "The Sea Temple", x: 480, z: 500, turn: 170, r: 30, solid: [[0, 0, 16, 16]], near: 44 },
  ],
  trees: { street: "palm", gap: 27, wild: "palm", count: 1700 },
  rides: [["saloon", 4], ["van", 3], ["scooter", 9]],
  signs: [
    { text: "WARUNG", sub: "nasi, mie", color: "#ffb13d" }, { text: "BATIK HOUSE", color: "#c08aff" }, { text: "SURF SHED", color: "#4ad8ff" }, { text: "KOPI", sub: "fresh", color: "#ffd08a" },
    { text: "FRANGIPANI", sub: "rooms", color: "#ff9ad0" }, { text: "GAMELAN", sub: "music", color: "#ffe04a" }, { text: "TEMPE BAR", color: "#aaff7a" }, { text: "MANTA", sub: "diving", color: "#5affea" },
    { text: "SILVER LANE", color: "#ffffff" }, { text: "MONKEY MAP", sub: "tours", color: "#ff8a4a" }, { text: "JAMU", sub: "tonic", color: "#d8ff5a" }, { text: "KITE LOFT", color: "#ff5a6a" },
    { text: "SPA", color: "#7affc0", tall: true }, { text: "HOTEL", color: "#ffcf6a", tall: true }, { text: "SATE", color: "#ff6a3a", tall: true }, { text: "BAR", color: "#d87aff", tall: true },
  ],
};

// --- Portugal ------------------------------------------------------------------
const tejo = river([[-1600, 540], [-820, 510], [-400, 490], [0, 505], [420, 520], [820, 480], [1600, 430]], 158);
const lisbonParks: [number, number, number][] = [[-560, -560, 95], [600, -560, 70]];
const lisbonHills = (x: number, z: number) =>
  (bump(175, -130, 185, 46)(x, z) + bump(-330, -50, 175, 38)(x, z) + bump(330, -620, 260, 40)(x, z) + bump(-640, -420, 260, 44)(x, z) + bump(700, -170, 170, 34)(x, z) + bump(-120, -640, 180, 28)(x, z)) * smooth(-40, -210, tejo(x, z)) + bump(-560, 800, 150, 14)(x, z) * smooth(-10, -90, tejo(x, z));
const tiled: Omit<Quarter, "name" | "x" | "z" | "angle"> = {
  a: 80, b: 104, hw: 4.8, floors: [3, 5], kinds: [3, 0, 4], tints: ["#f6e6b8", "#f2c4a8", "#a9cfe0", "#f7f3e8", "#f0d060", "#e8a890", "#bcd8bc", "#d8e4ee"], roof: "hip", roofs: ["#c0603c", "#b5563a", "#cc7048"],
  width: [10, 16], depth: [11, 15], gap: 0, setback: 2.8, shops: 0.5, signs: 0.35,
};
const LISBON: CityDef = {
  id: "lisbon", name: "Lisbon", country: "Portugal", blurb: "Seven steep hills, tiled houses, trams and the long red bridge.",
  size: 820, drive: "right", seed: 67, beach: false,
  water: tejo,
  hills: lisbonHills,
  green: (x, z) => (inside(lisbonParks, x, z) ? 1 : z > 640 ? 0.8 : 0.08),
  circuit: {
    blurb: "Flat out along the river, then up and over two of the hills.",
    points: [[-560, 270, 50], [-150, 288, 300], [250, 288, 300], [560, 270, 55], [605, 20, 90], [390, -130, 90], [420, -400, 90], [130, -470, 120], [-70, -270, 90], [-320, -330, 110], [-590, -250, 90], [-625, 20, 180]],
    start: [40, 288],
  },
  roads: [
    { pts: [[-420, -760], [-430, -330], [-425, 100], [-420, 280], [-420, 500], [-420, 700]], hw: 7 },
    { pts: [[-420, 700], [-200, 730], [100, 740], [420, 740], [700, 720], [780, 740]], hw: 7 },
    { pts: [[-420, 700], [-620, 720], [-780, 700]], hw: 7 },
    { pts: [[-780, -600], [-430, -600], [-100, -720], [250, -720], [560, -690], [780, -640]], hw: 6.5 },
    { pts: [[30, 288], [30, 60], [0, -140], [-70, -270]], hw: 7 },
    { pts: [[390, -130], [250, -10], [240, 150], [300, 288]], hw: 5.5 },
    { pts: [[605, 20], [770, -40], [740, -380], [560, -470], [420, -400]], hw: 6 },
    { pts: [[-625, 20], [-420, 60], [-200, 90], [30, 70]], hw: 5.5 },
    { pts: [[-780, 270], [-560, 270]], hw: 7 },
  ],
  quarters: [
    { ...tiled, name: "Baixa", x: 60, z: 170, angle: 0, a: 66, b: 84, floors: [4, 6], shops: 0.8, signs: 0.5, tints: ["#f6e6b8", "#f7f3e8", "#f0d060", "#f2dcc0"], skip: 0.04 },
    { ...tiled, name: "Alfama", x: 260, z: -90, angle: 21, a: 72, b: 78, floors: [2, 4] },
    { ...tiled, name: "Bairro Alto", x: -300, z: -30, angle: 9, a: 66, b: 88 },
    { ...tiled, name: "Avenidas", x: 80, z: -560, angle: -7, a: 104, b: 120, hw: 6, floors: [4, 8], roof: "flat", width: [15, 24], kinds: [1, 3], towers: [0.07, 12, 20] },
    { ...tiled, name: "Belém", x: -640, z: 130, angle: 3 },
    { ...tiled, name: "Parque", x: -620, z: -500, angle: 14 },
    { ...tiled, name: "Oriente", x: 660, z: -260, angle: -14 },
    { ...tiled, name: "Almada", x: 60, z: 780, angle: 2, floors: [2, 4], gap: 4 },
  ],
  parks: lisbonParks,
  landmarks: [
    { id: "redbridge", name: "The Long Red Bridge", x: -420, z: 495, turn: 0, r: 20, solid: [[9.6, -95, 3, 5], [-9.6, -95, 3, 5], [9.6, 95, 3, 5], [-9.6, 95, 3, 5]], near: 60 },
    { id: "castle", name: "The Hill Castle", x: 160, z: -160, turn: 15, r: 58, solid: [[0, -30, 66, 5], [0, 30, 66, 5], [33, 0, 5, 60], [-33, 0, 5, 60], [33, 30, 11, 11], [-33, 30, 11, 11], [33, -30, 11, 11], [-33, -30, 11, 11]] },
    { id: "arch", name: "The River Arch", x: 160, z: 235, turn: 0, r: 34, solid: [[14, 0, 11, 9], [-14, 0, 11, 9]] },
    { id: "rivertower", name: "The River Tower", x: -690, z: 322, turn: 0, r: 26, solid: [[0, 0, 15, 15]], near: 50 },
    { id: "statue", name: "The Open Arms", x: -560, z: 780, turn: 180, r: 34, solid: [[0, 0, 16, 16]], near: 60 },
  ],
  trees: { street: "tree", gap: 30, wild: "pine", count: 520 },
  rides: [["saloon", 7], ["van", 3], ["tram", 3], ["scooter", 2]],
  signs: [
    { text: "PADARIA", sub: "pão quente", color: "#ffd08a" }, { text: "FADO", sub: "hoje", color: "#ff5a6a" }, { text: "CAFÉ LUA", color: "#ffe9b0" }, { text: "SARDINHA", color: "#5ab8ff" },
    { text: "AZULEJO", sub: "tiles", color: "#4a8aff" }, { text: "PASTÉIS", color: "#ffcf4a" }, { text: "LIVRARIA", sub: "livros", color: "#aaff9a" }, { text: "O GALO", sub: "tasca", color: "#ff7a3a" },
    { text: "ELÉCTRICO", sub: "bar", color: "#ffe04a" }, { text: "MAR ALTO", color: "#5affea" }, { text: "FARMÁCIA", color: "#5aff8a" }, { text: "VINHO", sub: "da casa", color: "#ff5aa0" },
    { text: "PENSÃO", color: "#ffb13d", tall: true }, { text: "CINEMA", color: "#ff62d0", tall: true }, { text: "GINJA", color: "#ff4a4a", tall: true }, { text: "HOTEL", color: "#7ad8ff", tall: true },
  ],
};

export const CITIES: CityDef[] = [LONDON, SINGAPORE, TOKYO, GOA, BALI, LISBON];
export const cityName = (id: string) => CITIES.find((c) => c.id === id)?.name ?? "";
export const landmarkOf = (c: CityDef, id: string): Landmark | undefined => c.landmarks.find((l) => l.id === id);
