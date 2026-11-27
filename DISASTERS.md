# Disasters

A tornado, an earthquake and fire, in the Disasters mode: either level with no clock and no stars, the
job's three tools without their limits, and the disasters as tools 4, 5 and 6. The title card's Disasters
button goes into it (`?mode=disasters`), its Scored job button and the pause card's go back; the level button
keeps the mode. The scored jobs have none of it, and Patch's test (`?patch-test=1`) always plays the scored
job. The bridge has no Fire tool: nothing there burns.

The disasters act on any structure built of pieces and welds; none of them knows what a mill is. The code
is `src/disasters/`.

| Tool | Click | Right click / Q | E | 
|---|---|---|---|
| Tornado | Send it through where you point (click again to steer it) | Strength, EF0 to EF5 | Lift it |
| Quake | Start it (click again to stop) | Magnitude, 5 to 9 | Length: its own, 10, 20 or 40 s |
| Fire | Light the timber or board you point at (within 9 m) | | Put every fire out |

`T` changes the time of day (afternoon, dusk, night). On a pad: RT, LT, X, and Back for the time.

## Using them in another level

```ts
const disasters = new Disasters(site, view, fx);   // once, before the first frame is drawn
disasters.update(dt, eye);                         // every frame, before the physics steps
disasters.readback();                              // after each readback (site.reads changed)
tools.disasters = disasters;                       // the three tools then work
```

That is all `main.ts` does. The forces go on inside the world's own step (`field.ts` wraps
`world.step`), so the level's loop doesn't change. A level needs these files as they are here:
`src/disasters/`, and the small additions the disasters call in `game/site.ts` (`speedLimit`,
`burnAway`, `cutOut` returning its offcuts), `physics/structure.ts` (`brace`, `relax`),
`render/pieces.ts` (`PieceData.glow` and the ember glow), `render/sky.ts` (`storm`, `murk`),
`fx/particles.ts` (the vortex flow, `puffs`, `flames`, `fireSmoke`, `glow`), `audio/sounds.ts`
(`ambient`), `game/fx.ts` (dust lit by the lights as they are), and the tool, HUD and pad entries.

## How each works

**Tornado** (`field.ts`, `exposure.ts`, `tornado.ts`). One wind field: a vortex with a core, inflow near
the ground and an updraft round the core, moving over the ground. A compute pass over the solver's body
buffer pushes every body by the drag on the face it shows the wind, ½ρC·A·|u|·u, with u the wind past
the body, so loose debris is carried at the wind's speed and hits what stands. Pieces still built in
feel the wind as far as they are exposed: each looks out through a 25 cm grid of what stands, redone
twice a second, so the building is stripped from the outside in and the wind gets inside once walls
and windows go. Envelope pieces are also sucked outwards, by the fast air over them and by the core's
low pressure while the building is still sealed (it vents as its panes go). The funnel's cloud and
the dust at its foot are particles carried by the same vortex; the sky closes over, darkens and rains.
Strength is the EF scale's by total wind speed: 32, 42, 54, 67, 82 and 98 m/s.

**Earthquake** (`quake.ts`). The ground's motion as a strong-motion record has it: a P-wave rattle,
mostly vertical, then the strong sideways S waves a few seconds later, then slower surface waves that
roll on as the rest dies away. Bigger magnitudes shake harder, longer and slower. The site is simulated
in the ground's own frame: every body gets the ground's acceleration the other way, which is exactly
what moving the ground under it would do, and no fixed body has to be moved. The view is thrown about
by the same push.

**Fire** (`fire.ts`). Only timber and boards burn. A burning piece heats what is near it: above it
most, beside it less, below it hardly at all, and thin pieces catch sooner than thick ones. As a piece
burns it chars and glows, its welds let go one by one, and at the end a board is burnt away and a
heavy timber burns through into two. Pieces that fall still burning light what they land on. Glass
near a fire cracks. Flames, smoke, embers and the fire's light are the game's own particle system and
three point lights.

## Calibration: where the numbers were set by hand

These are the places the result is tuned, not derived. They are the things to revisit if the look is wrong.

1. **Wind on built-in pieces is scaled to the game's welds** (`ForceField.builtCoefficient`, 0.5 against
   1.2 for a loose piece). The welds are armed to hold a few times each piece's weight, which is roughly
   a quarter to a half of what real fixings and mortar hold against wind. At the full coefficient
   the mill's brick infill blew in at 30 m/s. Loose debris gets the full drag.
2. **Cladding fixings are held eight times stronger while the wind blows or the ground shakes**
   (`FIXINGS`, `BRACED` in `index.ts`: the `nail` and `putty` welds), and put back afterwards, each
   once it is off its load. The game arms a nailed board for 5 g, which a sledge should beat; a real
   one holds the wind on it to about 55 m/s. Without this every board came off at EF0 and in a
   magnitude 6.
3. **What the wind tears off is a rule, by material and wind speed** (`TEARS` in `tornado.ts`): tiles at
   about 36 m/s, glass 46, boards 56, sheet steel 64, exposed brick 74, each give or take a few,
   judged only for pieces in the open. Posts and beams are never torn off by rule: they stand
   or fall by the load on their welds. (Stone has a rule of its own: 6 below.)
4. **Each magnitude's shaking** (`MAGNITUDES` in `quake.ts`): 0.08, 0.16, 0.5, 0.58 and 0.85 g for
   magnitudes 5 to 9, and how much of the slow surface waves reach the site: all of them at 5, 6 and 9, 0.6
   at 7 and 0.4 at 8. The slow waves are what bring the mill's frame down: with all of them a magnitude 8
   levelled it as surely as a 9 and a 7 did one time in six, so there was no quake that left it badly
   damaged and standing.
5. **Fire's pace** (`fire.ts`): a board catches in about 4 s and burns for about 18; a 20 cm post takes
   10 s to catch and about 55 to burn through. A real fire takes minutes; this is compressed.
6. **Stone in the wind** (`STONE` in `tornado.ts`): a block goes when the wind's push on its biggest face
   beats the friction under it and its mortar, taken as its weight again. A coping lifts at about 90 m/s;
   a walling stone never does. Without it an EF5 broke no weld on the bridge.

## What was measured (RTX 4090, headless Chrome)

Frame-stepped runs (`scripts/disaster.mjs`), share of the mill down afterwards:

| Tornado through the middle | EF0 | EF1 | EF2 | EF3 | EF4 | EF5 |
|---|---|---|---|---|---|---|
| Mill down | 0.2% | 11% | 18% | 49-61% | 88% | 97% |

| Earthquake | M5 | M6 | M7 | M8 | M9 |
|---|---|---|---|---|---|
| Mill down | 0% | 6% | 11-12% | 16-27% | 99% |
| | nothing breaks | mortar cracks, some infill out | chimney and water tower down, frame stands | most of the infill shaken out, the frame standing | levelled |
| Bridge: span down | 0% | 0% (3 welds) | 80% | 62% | 68% |
| | stands | stands | the ring opens at the crown and the span drops in 16 s | the same | the same |

| Tornado over the bridge | EF3 | EF4 | EF5 |
|---|---|---|---|
| | 12 welds, nothing down | 3 stones off the parapet | 37 copings and parapet stones thrown; the arch stands |

Fire lit low on the south cladding: the wall is alight in 20 s, the frame by 40 s, the roof is in by
70 s, 68 to 83% of the mill is down by two minutes; the chimney, the brick and the steel tower stand.

Real-time frame rate at 1920×1080 with vsync off (`scripts/disaster-fps.mjs`, under the GPU lock):
tornado EF3 134 fps (worst frame 45 ms), earthquake M8 127 fps (41 ms), fire at its height 118 fps (42 ms).

## Scripts

- `node scripts/disaster.mjs <tornado|quake|fire> [--level n] [--seconds 30] [--every 2] [--time dusk] [--cam x,y,tx,ty,tz] [--clip]`:
  frame-stepped stills (or every frame, for a clip) and a log of what stands. Needs `PATCH_CHROME`
  set to a full Chromium: Playwright's headless shell has no WebGPU here.
- `node scripts/sheet.mjs <folder> <out.jpg>`: a contact sheet of a run.
- `node scripts/disaster-fps.mjs [all]`: frame rates.
- `node audio-build/disasters.mjs`: the four looping beds, from Sonniss recordings (never commit them).

## Frame time (fix pass, 2026-11-09)

Blendi saw a frame drop with the tornado. Traced in real time from the click (`scripts/disaster-trace.mjs`:
production build, vsync off, player 8 m from the mill, the funnel passing over the camera, main-thread laps
from `src/dev/laps.ts`). What it was, on the main thread unless said:

- The hanging check (`Site.hanging`, the game's own, twice a second): 12 to 24 ms once thousands of loose
  pieces lay about, and for good afterwards. Now 3 to 8 ms, and in the frame after a readback, not the same one.
- A sound and a dust puff for every piece that landed in a readback: 20 to 100 ms spikes. Now the 12 hardest hits.
- The exposure grid followed the debris (100 MB cleared twice a second): 9 to 15 ms, plus up to 14 ms of rays.
  Now the structure's own bounds, 1.2 ms a frame.
- Rain's pipeline compiled at its first draw, about a second after the click: 30 ms. Now drawn once behind the loader.
- Putting the fixings back after the storm was a GPU write per weld, about 2,000 at once: a stall of 40 to
  430 ms in the GPU's command stream, three seconds after the funnel lifts. Now one upload and one compute pass.
- At 4K the particles' buffer was 1920 x 1080. It is now never more than about 1280 x 720 (unchanged at 1440p
  and below): at 4K, smoke edges against beams are a little coarser.

Final build, others using 17 to 56% of the GPU: EF3 228 fps and no frame over 16.7 ms at 1440p; EF5 217 fps,
two frames at 21.7 ms; 4K EF3 137 fps, worst 18.7 ms; 4K EF5 151 fps, one frame at 23.3 ms; quake M8 236 fps,
worst 17.4 ms; fire 171 fps, one frame at 20.7 ms. The same build with others at 90% and more of the GPU ran
at 37 to 88 fps: on this shared PC that is most of any drop.

On 0.4.1 at 2560×1440, traced while other work used 16 to 57% of the GPU: on the mill, tornado EF3 248 fps
and no frame over 19.2 ms, EF5 244 fps with two frames at 21 to 25 ms, fire 168 fps with 11 frames over 20 ms
(the worst 43 ms), magnitude 8 147 to 165 fps with 57 to 187 over 20 ms; on the bridge, tornado EF5 188 fps
with two over 20 ms (one of 183 ms), magnitude 7 233 fps with 13 over 20 ms. In every one of those slow frames
the main thread was waiting inside the draw call with nothing of the game's own taking time; the same code
traced at quieter moments had none over 18 ms for the fire and both bridge runs.
