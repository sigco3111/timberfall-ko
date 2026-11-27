# Working on Timberfall

A three.js WebGPU browser game on [Patch](https://patch.gg), in TypeScript, bundled by Vite, with GPU rigid-body physics from the vendored three-avbd. Start with `npm ci`. What the person asks for comes first: nothing here says what to make. `DESIGN.md` explains how the mill, the welds and the tools work.

## Run

- `npm run dev`: Vite on http://127.0.0.1:5341.
- `npm run build`: makes `dist/`, which is the whole release. `npm run preview` serves it on port 5342.
- URL flags (`src/main.ts`): `?level=bridge` (level 2, the stone bridge; the mill without it: the title's and results' level buttons reload the page with it), `?mode=disasters` (the Disasters mode on either level: no clock or stars, and the tornado, quake and fire tools; `DISASTERS.md`), `?autostart` or `?go` (skip the title), `?debug` (stats), `?nonet` (no safety net for hanging sections), `?nodust` (no dust or smoke), `?patch-test=1` (Patch's test opens the game with it: the game plays the job by itself, takes no input, and logs `pass <name>` or `fail <name>: why` for each name in `patch.json`'s `test.checks`; the self-test is in `src/main.ts`). `lab.html` is a flat-colour physics lab for tuning welds (`?m=`, `?f=` scale the margins and floors, `?paused`); it isn't in the build.

## Missing sounds

98 recorded sounds cut from the Sonniss GDC Game Audio Bundle are not in this repo: their licence allows them in a game, not as files in a repo. `MISSING_ASSETS.md` lists every one with its source recording and cut.
- **Without them** the game builds and plays with its synthesised sound only. Each missing file is a 404 the game ignores but the browser logs, so `pch check` and Patch's test see console errors.
- **To put them back**: `cd audio-build && node fetch.mjs && node shared.mjs && node build.mjs` (needs `ffmpeg` with libvorbis). Or replace them with your own CC0 or CC BY sounds under the same names, or take the names out of `LAYERS` in `src/audio/sounds.ts`.
- **Never commit** those recordings or the cut files, here or in a fork. `.gitignore` keeps out `/sonniss/`.

## Check

The browser scripts use `PATCH_CHROME` if it's set, otherwise Playwright's Chromium (`npx playwright install chromium`). They always run muted with WebGPU flags, and `scripts/no-pointer-lock.mjs` fakes the mouse lock, so a test never takes the real mouse. Keep both in any new script by importing `scripts/lib.mjs`. Most take a URL: start `npm run preview` or `npm run dev` first.

| Command | What it checks |
| --- | --- |
| `pch check` (after a build) | Patch's own look at the game, as its host serves it |
| `pch validate` | `patch.json`, its recipe and its files |
| `npm run typecheck` | Types |
| `npm run check` | `dist/` against Patch's submit-time file checks |
| `node scripts/selftest.mjs [url]` | The game's own checks as Patch's test reads them: `?patch-test=1`, cold, no input, three times |
| `npm run smoke` | Boots from the title with a real click, no console errors or other hosts, then a big collapse while the frame rate is sampled |
| `node scripts/checks.mjs cannon` / `hang` | Every cannonball hits the first thing in its path; no section is left hanging after supports go |
| `npm run audio` | The mix by numbers: peak and RMS through a collapse |
| `npm run lab -- <stand\|corner\|south\|blast\|chimney\|tower>` | The physics lab headless, with stats and screenshots |
| `node scripts/bridge.mjs <look\|stand\|keystone\|abutment\|deck\|fps>` | The bridge in the game: stills, 20 s untouched stepped a frame at a time, each way of bringing it down with a contact sheet, frame rate. `bridge-lab.mjs` is the same in the lab, `bridge-clip.mjs` records a clip, `headroom.mjs` is a scale test |
| `node scripts/mode.mjs [url] [--pad]` | The Disasters mode's flow: into it from the title, each disaster through the game's own input, the bridge without fire, and back to the scored job |
| `node scripts/disaster.mjs <tornado\|quake\|fire>`, `disaster-trace.mjs`, `hang-compare.mjs` | A disaster stepped a frame at a time with stills and what stands (`--q "level=bridge&mode=disasters"` for the bridge); its frame times in real time from the click; the hanging check against the one it replaced |
| `npm run overlaps` | Pieces that overlap without a weld between them |
| `node scripts/play.mjs`, `held.mjs`, `swing-frames.mjs` | Looks at scenarios, the tools held in view, the sledge's swing frame by frame |
| `npm run media`, `npm run clip` | Listing stills and a collapse clip |

Screenshots and clips go in `shots/`, which git ignores.

## Change

- WebGPU only: `src/render/view.ts` builds the renderer and its passes (shadows, GTAO, bloom, SMAA, the sky).
- Weld strength comes from the standing load: the mill is settled with unbreakable welds, then each weld is armed at its material's margin times what it carries (`src/physics/structure.ts`, rules in `materials.ts`). Change the margins there, not per piece.
- `Builder.box` refuses a negative size: the solver reads negative mass as fixed.
- three-avbd is vendored unmodified at commit `cd3ce90` (`vendor/three-avbd/VENDOR.md`), imported through Vite aliases. The game writes into the solver's joint records through `three-avbd/advanced`; don't edit the library.
- Everything in `public/` ships as it is. `public/CREDITS.md`, `public/LICENSE` and `public/patch-credits.js` are the released game's credits; the repo's own are at the top.
- Anything added has to be open enough to ship in a repo anyone can fork: CC0 or CC BY, credited in `CREDITS.md` and `public/CREDITS.md`. New sounds go in `public/audio/` as `.ogg` and `.m4a`, named `<layer>_<take>`, and in `LAYERS`.
- The tree and grass cards are made from the ambientCG cut-outs by `python art-build/foliage.py` and `grass.py` (Pillow), run from `art-build/`.
- To publish: put the next version in `patch.json`, commit, then `pch publish`, which says what comes next. A fork's `patch.json` has to name the fork.

## Where things live

| Path | What |
| --- | --- |
| `src/level/mill.ts` | Hollin's Mill, the water tower and the yard, piece by piece |
| `src/level/level.ts`, `bridge.ts` | The levels in order and which one the page runs; Hollin Beck Bridge (level 2, a stone arch), its stars, its solver settings and what the tools do to stone there (`BRIDGE.md`) |
| `src/physics/` | `builder.ts` pieces and welds, `structure.ts` settling and arming the welds, `materials.ts` weld rules per material |
| `src/game/` | `site.ts` the job, scoring and hanging sections; `tools.ts` sledge, charges, cannon; `player.ts`; `viewmodel.ts` the tools in view; `hud.ts`; `fx.ts` sound and particles per event |
| `src/disasters/` | The tornado, the earthquake and fire, for any structure of pieces and welds (`DISASTERS.md`) |
| `src/render/` | `view.ts` renderer and passes, `pieces.ts` the pieces' materials, `sky.ts`, `nature.ts` trees, grass, shrubs, rocks |
| `src/fx/particles.ts` | Dust, smoke, fire and sparks on the GPU |
| `src/audio/sounds.ts` | Sound layers, synthesis and the mix |
| `src/dev/lab.ts`, `lab.html` | The physics lab |
| `vendor/three-avbd/` | The physics library, MIT |
| `audio-build/` | Rebuilding the missing sounds (`MISSING_ASSETS.md`) |
| `art-build/` | The foliage cards' sources and scripts |
| `scripts/` | Test and media scripts |
