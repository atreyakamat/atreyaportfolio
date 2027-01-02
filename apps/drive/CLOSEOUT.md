# KERBLINE: close-out (2 January 2027)

The state of the game when work on it stopped, and what you need to pick it up again.

## Where it is

- **Live:** https://atreyakamat.dev/drive/ (hidden from search engines; this repo is public).
- **Way in:** on atreyakamat.dev, type `drive` outside a text box, or tap the footer monogram 5 times within 3 seconds.
- **Game code:** `apps/drive`.
- **Trigger:** `apps/dev/src/components/HiddenGame.tsx`. `NEXT_PUBLIC_GAME_URL` overrides the address; setting it to an empty string turns the trigger off.
- **Deploy:** the root `npm run build` builds the game and copies `apps/drive/out` into `apps/dev/out/drive`. Merging to `main` publishes it through Netlify.

## Run and check

From the repo root:

```bash
npm install
npm run dev:drive          # live reload, http://localhost:3000/drive/
npm run build:drive
npm start -w apps/drive    # serves the build, same address
npm run check -w apps/drive
```

## Code map

| Folder in `src` | What is in it |
| --- | --- |
| `game/sim` | Driving, AI, police and damage in plain TypeScript. No React or three.js. Fixed 120 Hz step. |
| `game/content` | Cars, tuning, cities, rivals, career events. |
| `game/render` | Meshes, textures, shaders and quality tiers. |
| `game/audio` | Sound made with Web Audio. No sound files. |
| `game/state` | Screen, settings, saves, ghosts. |
| `ui` | Menus, HUD, garage. |

All 24 cars are unlocked by `ALL_CARS_UNLOCKED` in `src/game/state/save.ts`. Parts still cost in-game cash.

## Tested

2 January 2027, on a machine without a graphics card:

- Type check, lint, 258 tests and build pass. `npm audit` reports 0 vulnerabilities.
- Full play-through of every mode in all three styles, one window at a time. No game errors, only graphics-driver speed warnings.
- One step failed in that run: Enter on a city results screen did not return to the city (Realistic and Neon). It passed in both when rerun on its own, so it looks like slowness.
- Garage on upright phone sizes (390x844 and 360x640, emulated): the car shows above the menu.
- Car balance on all 16 layouts: the widest gap inside a class is 2.1% (the limit is 4%).
- On the live site, typing `drive` opens the game page. The test browser had no WebGL 2, so no race was run there.

## Not tested

- A race on the live site.
- Real phones, tablets, Macs or Edge.
- Sound, driving feel, or frame rate on a real graphics card.

## Known limits

- Without a graphics card, Neon night runs at about 11 fps on Auto quality. Auto is already at its lowest quality there; Retro is the style to pick.
- Saves live in the browser only.

## Next, if you come back to it

1. Play one race on a phone and a laptop from the live site.
2. Run `node scripts/serve-and.mjs playthrough.mjs` after a build on a machine with a graphics card (needs Chrome). Add `ONE_AT_A_TIME=1` if memory is short.

More detail: `README.md` (controls and modes), `DECISIONS.md` (why things are as they are), `PERFORMANCE.md` (measured frame times).
