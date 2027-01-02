# Decisions

Choices made without asking, newest section last.

## 1. Setup
- **Name and setting**: KERBLINE, in Port Sarelle. Both invented. Cars are named after sea birds and fish, with no maker names.
- **Folder**: the project is its own folder so it stays clear of machine config files.
- **Git**: only a `build` branch exists. No remote, no `main`, nothing pushed.
- **No web fonts**: fonts would be downloaded assets. Text uses system fonts; the logo is drawn in SVG paths.
- **No physics engine**: arcade handling is easier to tune as about 200 lines of our own code than by fighting a rigid-body solver.
- **No drei**: only a few helpers were needed, so they are written here.
- **Simulation is separate from rendering**: this is what makes laps, AI and police testable without a browser.

## 2. Driving
- **Handling model**: speed is split into forward and sideways parts. Grip removes the sideways part. A drift removes it slowly and turns the nose faster, so slides keep speed and refill nitro.
- **Fixed 120 Hz step**: same handling at any frame rate. If a PC cannot keep up, the game slows down instead of skipping.
- **Walls, not open roads**: the loop has barriers on both sides. Collisions stay cheap and reliable, and the car can never leave the map.
- **One canvas, plain three.js objects inside react-three-fiber**: a `Stage` class owns the scene and one `useFrame` drives it. Per-car React components would re-render for no gain.
- **three.js is pinned to 0.184**: the effects library does not support 0.188 yet.

## 3. City and race
- **One loop with one crossing** (3.6 km, about 75 seconds): a shape-eight gives a flyover, a harbour causeway and a tunnel without needing a full road network.
- **AI uses the same car physics and controls as the player**, plus mild catch-up help (at most 9%). It never teleports.
- **Traffic is one-way** and light. Oncoming cars were left out: too punishing at this speed.
- **Street lamps are not real lights**: the road shader computes their reflections. Only two real lights follow the player at night.
- **Lap timer counts only full forward laps**, so reversing over the line does nothing.

## 4. Garage
- **Looks are free, parts cost in-game cash** won in races and chases. Bought parts can be swapped back and forth for free.
- **Each body keeps its own build and parts**, so trying another car never undoes your first one.
- **Spoilers trade grip for a little top speed**, so they are a choice and not only decoration.
- **Saves are checked on load**: a broken or edited save falls back to safe values instead of crashing.

## 5. Police
- **Heat 1 to 5** rises with time and with wrecked police cars. It adds more and faster cars, roadblocks from heat 3, and spike strips from heat 4.
- **A chase ends in "Busted" or "You got away"**: stop with police beside you and you are caught; stay about 125 m clear until the bar fills and you escape. Higher heat pays more.
- **Tuned by simulation**: `scripts/chase.mts` runs clean and clumsy drivers. Clumsy drivers last one to two minutes; tuned cars can escape.

## 6. Graphics styles
- **Each style rebuilds the whole city** with its own textures, light and shaders. Switching takes a moment, but every style runs only the shaders it needs.
- **Realistic** means low evening sun, real shadows and physically based paint. It is still stylised: there are no photo textures, because all art is made in code.
- **Neon night** fakes its street-lamp reflections in the road shader. True screen-space reflections cost too much for a mid-range PC.
- **Retro** renders at 270 lines with 15-bit style dithering, flat shading and snapping vertices.
- **"Auto" quality** lowers resolution first, then turns off shadows and bloom only if that is not enough.
- **Drift entry**: handbrake plus steering, or brake while on the gas at full lock.

## 7. Menus and controls
- **Menus are HTML over the canvas**, not drawn in 3D, so they work with a keyboard, screen readers and any window size.
- **One focus system** serves arrows and gamepad: it moves to the nearest control in the direction pressed.
- **Every driving key can be changed**, two keys per action. Gamepad buttons are fixed to the standard layout.
- **The game pauses by itself** when the window loses focus.
- **No touch controls** in this version. Desktop was the target.

## 8. Polish
- **All sound is synthesised** with Web Audio: engines from firing pulses per cylinder, tyres and wind from filtered noise, and music composed bar by bar from hand-picked roots. Nothing is loaded.
- **Sound starts on the first click or key press**, because browsers block it before that.
- **Everything short-lived is pooled** (smoke, sparks, tyre marks, flames), so nothing is allocated during a race.
- **Shaders are compiled up front** to avoid a stutter on the first crash or boost.
- **Balance**: checked with a pretend keyboard driver that reacts every 0.13 s. Over 108 simulated races, a stock car won 5 of 12 on Normal, a well tuned one 11 of 12, and Hard was only winnable with parts.

## Upgrade, part A (graphics)
- Effects are defines on one shared shader patch (`render/shaders.ts`), switched by `render/quality.ts`. High has everything, Medium has relief maps, one shadow map and rim light, Low has base textures.
- `render/chunks.ts` edits three.js shader chunks for shadows, bloom limits and invalid pixels. `tests/chunks.test.ts` fails if a three.js upgrade breaks those edits.
- Lit surfaces and sky are capped below the bloom threshold of 2. Only unlit light sources go above it.
- Planar reflections redraw every second frame, for one surface at a time: the street, or the harbour when the car is up high.
- Volumetric fog runs at a third of the resolution and never hides more than 38% of the scene, before added light.

## Upgrade, part B: car names to use
Web searches found these names already used by car makers, so they are replaced:
Petrel -> Kittiwake, Tarpon -> Amberjack, Avocet -> Whimbrel, Moray -> Blenny, Cormorant -> Razorbill.
The other 15 names in the brief turned up no car.

## Upgrade, part B: the cars
- `content/bodies.ts` holds each car's character. `content/tune.ts` holds one pace number per car, written by `scripts/balance.mts`, so balance never overwrites character. Classes are about 4.5% of a lap apart.
- Class C is anchored to the original Skua. The Wrasse is now class D and laps slower than before; the Needle is class B and laps faster.
- Class belongs to the car, not its parts. Rival parts still follow the difficulty setting.
- Wheelspin: each car has a limit on how hard its driven tyres can push. Beyond it the wheels spin, a rear-driven tail steps out and a front-driven nose runs wide.
- "Bad surfaces" are the broken gutters at the road edge. Rally cars and the Walrus barely notice them.
- Five cars (Puffin, Dunlin, Wolffish, Angler, Lionfish) are career prizes and cannot be bought. The other 15 cost $5,200 to $45,000, and faster classes pay more per race.
- The six-wheel Walrus is a free switch in the garage, not a separate car.
- Likeness check: judged by eye against well-known real cars. The Grouper lost its square-socketed round lamps and the Pike its twin stripes for this reason. The Angler rises one lamp from the middle of the nose, the Lionfish has three tail spines, and the Turnstone and Fulmar have one-piece hoop wings, to keep them away from real wedge, turbo and rally cars.

## Upgrade, part C1: handling and sound
The playing notes were empty, so these are my own picks. `scripts/feel.mts` measures them. Figures are for the stock Skua.
- **Steering**: the wheel moves fastest when crossing the middle. Left to right at 126 km/h went from 417 to 275 ms. Reaching 80% of full turn went from 283 to 242 ms.
- **Drift entry**: the tail steps out at once on the handbrake: 383 to 292 ms.
- **Drift exit**: a caught slide gets nearly half its grip back immediately, so there is less second wobble.
- **Brakes**: pressure builds over about a tenth of a second, bites harder at high speed, and helps the nose turn in. Stopping distance is about the same (39.5 m against 38.6 m from 162 km/h).
- **Engines**: a deeper exhaust note, more difference between on and off the gas, revs that rise with wheelspin, a limiter flutter in top gear, and pops when lifting off. I cannot hear the result, so the tone needs your ear.

## Upgrade, part C2: Lantern Hill and reversed tracks
- A track is data (`TRACKS` in `sim/track.ts`). A reversed track is a `Track` built from the same points in the opposite order, so AI, arrow boards, grid, wrong-way check and records need no special cases. Records are kept under `harbour`, `harbour-r`, `lantern` and `lantern-r`.
- The city is always planned from the forward track, so both directions run through the same streets.
- The hill is a height grid that follows the road. Buildings get foundations down to the slope, shrink higher up, and give way to pines.
- Lantern Hill has one cobbled bend. Cars that cope with bad surfaces gain there.
- Corner radii that overlap now throw an error when a track is built. The first draft had one, and cars got stuck on it.
- Police speed now follows the class of the car they chase, otherwise class S would always escape.
- Cars were rebalanced on the average of all four layouts.

## Upgrade, part C3: ghost
- Eight samples a second, three bytes each: about 2.4 KB for a lap. All 20 ghosts (four layouts, five classes) fit in under 100 KB.
- Ghosts live in their own storage entry, so a full or damaged ghost store can never cost a player their save.
- The ghost is saved at the end of each lap, so quitting early keeps it. If you beat it, the next lap is against the new one.
- Time trials no longer have traffic. Laps with random cars in the way cannot be compared.
- **Difficulty** was rebalanced because rivals now drive cars of the player's class. `scripts/odds.mts` races a keyboard-like driver over all layouts and classes: a stock car wins 19 of 40 on Normal and 25 of 40 on Easy. On Hard it wins 0 of 40, or 15 of 40 with every part.

## Upgrade, part C4: damage
- The sim keeps a short list of dents in the car's own space (`sim/damage.ts`), made from the hit points it already worked out. The renderer (`render/dents.ts`) cuts the bodywork into smaller panels, bends them round each dent, and works on every car, including police.
- Bumpers are found by position on the body, so no car needed a separate bumper model. They sag from one side, shake and throw sparks. They do not fall off.
- Scratches are drawn in the paint shader on Realistic and Neon. Retro darkens the panel instead.
- Broken headlights go dark and dim the beam. Steam, then black smoke, comes from the nose after heavy front damage.
- Panel size is set per quality tier (`dent` in `quality.ts`). The fine panels are made while the grid loads, so a first crash does not hitch.
- "Looks only" is the default. "Affects handling" costs up to 14% top speed, 20% pull and 10% grip, and bends the steering slightly. It applies to rivals too, not to police.
- Every event starts with fresh cars, so repairs are free.

## Upgrade, part C5: career
- Five chapters, one per class from D to S, five events each: two races, a time trial, a police escape and a race against the rival. Three wins open the rival race, so one hard event never blocks anyone.
- **Rivals**: Pip Marrable (reckless), Osk Halloran (blocks), Sable Voss (rams), Juno Tarrant (precise), Edda Lorne (a bit of everything). Personality is four numbers the AI already understands: wander, nitro patience, blocking and leaning.
- **No saving up**: each chapter lends a free car with a first set of parts. Career losses and arrests cost nothing.
- **Prizes**: cash, parts fitted to every car of the class, and the rival's own car. These five cars cannot be bought. Winning an event again pays 40%.
- **Police escapes** in the career last a set time. In quick play you still have to lose them.
- Police were eased slightly on Easy and Normal. Before that, a stock car driven well was never caught but almost never got away.
- `scripts/career.mts` plays every event with a keyboard-like driver in the loan car, with the parts won so far for rival races. Every event can be won on Easy and Normal. The career follows the difficulty setting. On Hard most races need bought parts.
- Quick play is unchanged and never locked.

## Open cities
- **Work is on a branch called `worlds`**, made from `upgrade`, so the finished upgrade stays as it was.
- **"Portugal" became Lisbon**: a city needs streets, hills and landmarks, and Lisbon has the clearest ones.
- **Invented, not mapped**: each city is a compact version drawn by hand as data. No map data, photos or real shop names. Landmarks are simplified shapes with plain names, such as The Clock Tower.
- **A city is also a track**, so races, trials, chases, ghosts and records work there without special cases. Barriers only stand while racing.
- **The career stays in Port Sarelle.** Its difficulty was balanced event by event on those two roads.
- **Saves**: progress is an optional field, so the save version did not change and old saves load as before (tested).
- **Paying once**: postcards, landmarks and camera stars pay the first time only. A fine never takes more than a tenth of your cash.
- **Balance** (`balance.mts`, `odds.mts`) still uses only the two Port Sarelle roads. `npm run sim` races every car on all 16 layouts to prove they can be finished.
- **Hard** used to give rivals level 2 parts whatever you drove, so a stock car won 0 of 40. Rivals now match your parts, up to level 2. A stock car wins 9 of 40, level 1 wins 5, and full parts win 14, as before.
- **Bumpers** hang at 40% damage to that end and come off at 70%. The loose piece is only for show: cars cannot hit it.
- **Shader warm-up** was making versions for the screen, while the game draws into the effects buffer. Fixed, so about 30 wasted shaders per city became 3 to 6.
- **Draw calls on High** barely moved: cars past 80 m no longer cast shadows, which takes Quay Loop from 503 to 492. Merging whole cars would save more but would break damage and spinning wheels.

## Black shapes round the car, and events abroad

- "Black squares round the car" could not be matched to one cause with certainty, so every dark, square-edged thing found near the car was fixed: the torn bumper dragged slabs of black floor (it is now a clean bar), smoke clouds had straight sides and were cut off flat at the road, damage smoke was nearly black, tyre marks began and ended square, and two dark message boxes sat on and under the car.
- Turning fog and occlusion off together left the effects library failing a depth copy on every frame. The effect chain is now rebuilt when that changes.
- Broken (NaN) pixels, the usual cause of black squares, were looked for in 2,160 frames in four cities and none were found.
- City shadows are 80% strong. At full strength on a wet street in low sun the car's own shadow read as a black box.
- Auto quality used to creep down in small steps. If frames take over 34 ms it now drops a whole tier at once.
- Each career chapter gained one or two events in the open cities. They come on top: any three wins still open the duel, so the chapters are no harder than before.

## Running on more devices

- **Touch**: a steering strip rather than two arrow buttons, so a thumb can steer gently. A screen gets the buttons if its main pointer is a finger, or once it is touched.
- **Upright phones** pause and ask to be turned. A race does not fit a tall screen.
- **Auto quality** picks a starting point from what the browser says about the machine, then only steps down. Apple devices say little, so a phone starts at Medium.
- **Very low** is a new tier below Low: fewer pixels, shorter view, fewer trees and less rain.
- **Failure screens**: no WebGL 2, a lost graphics card and an unexpected crash each say what happened and offer a reload.
- **Not done**: offline or install-as-app support, and controls you can move or resize.
