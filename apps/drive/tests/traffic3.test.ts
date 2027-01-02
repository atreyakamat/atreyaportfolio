import { CITIES } from "@/game/content/cities";
import { trafficTests } from "./fixtures/traffic";

// Split by city so the halves run side by side.
trafficTests(CITIES.slice(4, 6).map((c) => c.id));
