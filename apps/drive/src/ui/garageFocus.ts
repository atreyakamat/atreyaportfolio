import type { GarageFocus } from "@/game/render/garageStage";

/** Shared between the garage menu and the canvas without re-rendering either. */
export const garageView: { focus: GarageFocus; listener: ((f: GarageFocus) => void) | null } = {
  focus: "car",
  listener: null,
};

export function focusGarage(f: GarageFocus) {
  garageView.focus = f;
  garageView.listener?.(f);
}
