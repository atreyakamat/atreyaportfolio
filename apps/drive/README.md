# KERBLINE

An original arcade street racer. Drive freely round six open cities, work through a career of five rivals from the made-up harbour of Port Sarelle, outrun the police, and collect 24 cars. Every model, texture and sound is made in code.

Built with Next.js, TypeScript, Tailwind, three.js and react-three-fiber.

## Run it

You need Node.js 20.9 or newer. From the repo root:

```bash
npm install
npm run build:drive
npm start -w apps/drive
```

Open http://localhost:3000/drive/. Sound starts on your first click, tap or key press.

## What it runs on

It needs WebGL 2: any recent Chrome, Edge, Firefox or Safari (16.4 or newer). A browser without it gets a message saying so, not a black screen.

- **Checked automatically:** Chrome, Firefox and WebKit (Safari's engine), on a machine with no graphics card.
- **Not checked:** real phones, tablets, Macs or Edge. Try those yourself.
- **Weak machines:** Auto quality starts lower on phones, on machines with little memory or few cores, and when there is no graphics card. You can also pick Very low in Settings, Graphics.

## Phones and tablets

Turn the phone sideways. Slide a thumb along the strip on the left to steer: further from the middle turns harder. Gas, Brake, Drift and Nitro are on the right. Pause, View and Reset are at the top, with Map and Enter in the open world.

For development with live reload, use `npm run dev:drive` from the repo root. It runs slower than the built version, so judge frame rate on the build.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Accelerate | W or Up | RT |
| Brake, reverse | S or Down | LT |
| Steer | A and D, or Left and Right | Left stick or D-pad |
| Handbrake, drift | Space | A |
| Nitro | Shift | B, X or RB |
| Change camera | C | Y |
| Look back | B | LB |
| Put car back on road | R | Back |
| Enter an event (open world) | E or Enter | D-pad up |
| Map (open world) | M or Tab | D-pad down |
| Pause | Esc or P | Start |

In menus, use the mouse, or arrows and Enter, or the D-pad with A and B. You can change every driving key in Settings, Controls.

**To drift:** hold the gas, steer, and tap the handbrake. Steer against the slide to straighten up. Drifting and close passes refill nitro.

## Open world

London, Singapore, Tokyo, Goa, Bali and Lisbon. Each is a compact, invented version of the real place, about 1.6 km across, with 22 to 49 km of streets, its own landmarks, weather, traffic and side of the road.

- **Coloured gates** start a street race, a time trial or a police chase on the city's own circuit. Afterwards you go back to the same spot.
- **Deliveries** (green) pay for reaching a place in time. Follow the arrows.
- **Postcards**: 12 hidden in each city, with a bonus for the full set.
- **Speed cameras**: 5 in each city, up to 3 stars each, at 110, 150 and 190 km/h.
- **Landmarks** pay on the first visit. After that, the map can take you straight there.
- **Police** patrol. Speed past them or hit them and a chase starts.

Progress and the place you parked are saved for each city.

## Modes

- **Career**: five chapters, five rivals. Races, time trials and police escapes win cash and parts. One or two events per chapter take you abroad, to London, Goa, Lisbon, Singapore, Bali or Tokyo. A free loan car is always there, so you never have to save up.
- **Race**: 1, 2, 3 or 5 laps against three rivals. Prize money by place.
- **Police chase**: heat rises from 1 to 5. Stay clear of the police until the bar fills to escape. Stop next to them and you are busted.
- **Time trial**: you against the ghost of your best lap, with the gap shown live. One ghost is kept for each track, direction and class. No traffic.
- **Open world**: drive one of the six cities, or a closed road with no clock.

Everything except the career is open from the start.

## Tracks

- **Quay Loop**: fast streets, a flyover, the harbour causeway and a tunnel.
- **Lantern Hill**: three hairpins up, a cobbled bend, a ridge, then a long fast drop to the sea.

Each city also has a circuit of 2.1 to 3.4 km, closed off with barriers. All eight tracks can be run in reverse. Each direction has its own records.

## Garage

24 cars in five classes, D to S. Four are yours from the start, 15 are bought with cash won in the game, and five are career prizes. Rivals always drive cars of your class. Each car has its own drive layout, turbo or motor behaviour, and weak spots.

Five spoilers, five wheel designs, paint, finishes, stripes, window tint and underglow are free. Engine, gearbox, tyres, brakes and nitro cost cash you win in the game. They change the real physics numbers. All 24 cars are open from the start (`ALL_CARS_UNLOCKED` in `src/game/state/save.ts` turns that off). Your cars and cash are saved in this browser only. Saves from the first version still work.

## Damage

Cars dent where they are hit. They get scratches, broken lamps and loose bumpers, and smoke when badly hurt. Another hard hit tears the bumper off. This is for looks only unless you pick "Affects handling" in Settings. Repairs between events are free.

## Graphics

Pick Realistic, Neon night or Retro low-poly on the main menu. Quality on Auto lowers resolution first, then effects, to hold 60 fps. Reflections, fog, occlusion and shadows also have their own switches. Turn on the frame rate counter in Settings, Graphics.

## Commands

Run these from `apps/drive`.

| Command | What it does |
| --- | --- |
| `npm run check` | Type check, lint, tests and build |
| `npm test` | Tests only |
| `npx tsx scripts/roam.mts` | Drive every open city for five minutes without graphics |
| `npm run sim` | Race every car on every track without graphics, and check the classes are even |
| `npx tsx scripts/balance.mts --write` | Rebalance the cars. Run this after changing handling or a track |
| `npx tsx scripts/odds.mts` | How often a keyboard-like driver wins on each difficulty |
| `npx tsx scripts/career.mts` | Check that every career event can be won |
| `npx tsx scripts/chase.mts` | Simulate police chases |
| `npx tsx scripts/track-map.mts map.svg lantern` | Draw a track |
| `node scripts/serve-and.mjs playthrough.mjs` | Play every mode in every style in Chrome, after a build |
| `node scripts/serve-and.mjs memory.mjs` | Check that switching style or track leaks nothing |

`PERFORMANCE.md` has the measured frame times. `CLOSEOUT.md` explains the code layout and the state of the project. `DECISIONS.md` lists the choices made and why.
