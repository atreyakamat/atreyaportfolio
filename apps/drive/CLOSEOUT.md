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

- 2 January 2027: type check, lint, 258 tests and build pass.
- On the live site, typing `drive` opens the game page. The test browser had no WebGL 2, so the game showed its "cannot draw" message there.
- The game was run in Chrome, Firefox and WebKit on machines without a graphics card, before it moved into this repo.

## Not tested

- A race on the live site.
- Real phones, tablets, Macs or Edge.
- Sound, driving feel, or frame rate on a real graphics card.
- A complete play-through in this repo: the run on 2 January stopped at the time limit, partway through.

## Known limits

- On a phone held upright, the garage panel covers the car.
- Without a graphics card, Neon night runs at about 11 fps on Auto quality.
- Car balance is calculated on the two Port Sarelle roads only, not the city circuits.
- Saves live in the browser only.

## Next, if you come back to it

1. Play one race on a phone and a laptop from the live site.
2. Fix the upright garage layout.
3. Speed up Neon night on weak machines.
4. Include the city circuits in car balance.
5. Rerun the full play-through on a machine with a graphics card: `node scripts/serve-and.mjs playthrough.mjs` after a build (needs Chrome).

More detail: `README.md` (controls and modes), `DECISIONS.md` (why things are as they are), `PERFORMANCE.md` (measured frame times).
