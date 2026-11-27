# Timberfall credits

A first-person demolition game made for Patch. These are the repo's credits; `public/CREDITS.md` is the copy the game ships.

## Code

| What | Author | Licence |
|---|---|---|
| **Physics: three-avbd** (GPU rigid bodies, Augmented Vertex Block Descent), commit cd3ce90 | **Steven Bobyn** | MIT (`LICENSES/three-avbd-LICENSE.txt`, `THIRD_PARTY_NOTICES.md`) |
| three-avbd's ports of avbd-demo2d/3d and box2d-lite | Chris Giles; Erin Catto | MIT (`THIRD_PARTY_NOTICES.md`) |
| Sky, particles (dust, smoke, fire) and the sound mix, from three-voxel-destruction by way of Brickfall | Steven Bobyn; Patch | MIT (`LICENSE`) |
| three.js r186 | three.js authors | MIT (`LICENSES/three.js-LICENSE.txt`) |
| The game: the mill, welds and their tuning, tools, player, rendering, screens | Patch | MIT (`LICENSE`) |

## Art

| What | Source | Licence |
|---|---|---|
| Textures: rough_wood, fine_grained_wood, clay_roof_tiles_02, rock_surface, rough_concrete, rusty_metal_sheet, green_metal_rust, leafy_grass, gravel_floor, bark_brown_02 | Poly Haven | CC0 |
| Models: grass_medium_01, shrub_02, rock_moss_set_01 | Poly Haven | CC0 |
| Leaf and grass-blade cutouts: LeafSet004, Foliage001, Foliage006, composed into cards by `art-build/foliage.py` and `grass.py` | ambientCG | CC0 |
| Sky light: Qwantani late afternoon (puresky, 1k) | Poly Haven | CC0 |
| Fonts: Barlow Condensed, Inter (Fontsource) | The Barlow Project Authors, The Inter Project Authors | SIL OFL 1.1 (`LICENSES/`) |
| The mill, the water tower, the yard, the trees' limbs, the tools | Built in code for this game | MIT |

## Sound

| What | Source | Licence | In this repo |
|---|---|---|---|
| Music bed (`public/audio/music_1.*`) | Generated for Patch for Brickfall, with a text-to-music model | CC0, to the extent we hold rights (`LICENSE-ART`) | Yes |
| The grinder, steps, swings, alarms and small UI sounds | Synthesised in code (`src/audio/sounds.ts`), some from three-voxel-destruction | MIT | Yes |
| Impacts, debris by material, explosions, the cannon, creaks, timber snapping, beams landing, glass, the rubble, and the disasters' beds (wind, rain, the ground's rumble, a fire's crackle) | Cut and mastered from recordings in the **Sonniss GDC Game Audio Bundle** (2016 to 2020) by `audio-build/shared.mjs`, `build.mjs` and `disasters.mjs` | Sonniss GDC bundle licence: use in the game, never passed on as sound files | **No**: `MISSING_ASSETS.md` |
| An air horn and a whistle (`public/audio/horn_*`, `whistle_*`), loaded but never played | Generated for this game with ElevenLabs Sound Effects v2 | Included under the creator's ElevenLabs plan, for use inside your game; not CC0 (`LICENSE-ART`) | Yes |

Sonniss libraries the released game's sounds are cut from: Bluezone Corporation, Fascinated Sound, Lukas
Tvrdon, Gamemaster Audio, Stefano Cremona, BlueZone, SoundBits, 3maze, PMSFX, Soundrangers, Double Trouble
Audio, Chris Skyes, Airborne Sound, Mechanical Wave, Alexander Kopeikin, Mattia Cellotto, Tatak Audio, Wav
Junction Sound Effects, Antisample, Gibson and Ansell, Pole Position, Gregor Quendel, Matt Script, Rock The
Speakerbox, InspectorJ, Coll Anderson, Olivier Girardot.

`public/CREDITS.md` and `public/patch-credits.js` are the credits the released game ships, with those
sounds in it. A release without them should drop the Sonniss lines from both.
