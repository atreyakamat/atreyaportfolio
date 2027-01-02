/** Shopfronts per texture strip. */
export const SHOPS = 8;

/** Invented shops of Port Sarelle. Colours double as light colours. */
export const SIGNS: { text: string; sub?: string; color: string; tall?: boolean }[] = [
  { text: "NOODLE TIDE", color: "#ff4f6d" },
  { text: "GULL RADIO", sub: "98.1", color: "#43d6ff" },
  { text: "SALTLAMP", sub: "rooms", color: "#ffb13d" },
  { text: "OHM PARTS", color: "#7dff8a" },
  { text: "MOTH", sub: "cinema", color: "#ff62d0" },
  { text: "DRY DOCK", sub: "diner", color: "#ff7a3a" },
  { text: "LANTERN 24", color: "#ffe45c" },
  { text: "CARGO CLUB", color: "#a77bff" },
  { text: "FERRY BAR", color: "#4affd0" },
  { text: "TIN WHALE", sub: "records", color: "#5aa2ff" },
  { text: "KITE", sub: "laundry", color: "#ffffff" },
  { text: "PIER NINE", sub: "tyres", color: "#ff3b2f" },
  { text: "HALCYON", sub: "hotel", color: "#ff9ed8", tall: true },
  { text: "BRINE", sub: "bakery", color: "#ffd08a", tall: true },
  { text: "OTTO", sub: "pawn", color: "#58ff9b", tall: true },
  { text: "NIGHT FISH", color: "#39b8ff", tall: true },
];

/** Awning over each shopfront. The one that is boarded up has none. */
export const AWNINGS = ["#a83232", "#2f6f66", "#c98a1f", "#38507a", "#7a3b5c", "#5a6b34", "", "#b5542c"];
