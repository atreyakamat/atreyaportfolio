"use client";

import dynamic from "next/dynamic";

/** The game needs WebGL and browser storage, so it is never server-rendered. */
const Game = dynamic(() => import("./Game"), {
  ssr: false,
  loading: () => (
    <main className="grid h-dvh place-items-center bg-asphalt text-paint">
      <p className="label">Loading Port Sarelle</p>
    </main>
  ),
});

export default function GameLoader() {
  return <Game />;
}
