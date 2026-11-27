# Missing assets

Timberfall's code and almost all of its art are in this repo. **98 sounds (196 files) are not**, because their licences let a game use them but not pass them on as files. Without them the game builds and plays fully, with its synthesised sounds only: what you lose is the recorded layer of every impact, blast, creak and collapse. This page says exactly what each missing file is, where it comes from, and how to put it back.

All of them go in `public/audio/`, as `<name>_<take>.ogg` (Vorbis) and `<name>_<take>.m4a` (AAC). `src/audio/sounds.ts` (`LAYERS`) says which names and how many takes the game loads. It fetches every one at start and skips any that answer 404, so a missing file costs only its sound.

**Never commit these files**, nor the recordings they're cut from, to this repo or a fork of it. `.gitignore` already keeps out `/sonniss/` and the build's scratch folder. If you ship a release with them, keep the credits in `public/CREDITS.md` and `public/patch-credits.js` as they are; if you ship without them, take the Sonniss lines out of both.

## At a glance

| Group | Sounds | Files | Source | Licence | Without it |
|---|---:|---:|---|---|---|
| Impacts, debris, blasts, cannon, creaks, timber, glass, rubble | 98 | 196 | Sonniss GDC Game Audio Bundle, 2016 to 2020 | Sonniss GDC bundle licence: royalty-free in games, never supplied as sound files | Synthesised layers only. The game plays; collapses and blasts sound thinner |

The music bed (`public/audio/music_1.*`), the horn and whistle (`horn_*`, `whistle_*`, made with ElevenLabs, loaded but never played) and everything else in `public/` are in the repo.

## The Sonniss sounds: putting them back

You need Node 20 or newer and `ffmpeg`/`ffprobe` on your PATH (built with `libvorbis`).

```sh
cd audio-build
node fetch.mjs        # downloads the 78 source recordings the cuts come from, into ../sonniss (git ignores it)
node shared.mjs       # 86 takes shared with Brickfall, Patch's voxel demolition game, into ../public/audio
node build.mjs        # Timberfall's own 4 layers (wood_snap, beam_drop, glass_break, strain), 12 takes
```

- **Where they come from:** the Sonniss GDC Game Audio Bundles, https://sonniss.com/gameaudiogdc. `fetch.mjs` takes each file from the bundles' public mirror, `https://ftpmirror.your.org/pub/misc/sonniss<year>/individual/<library>/<file>` (`node fetch.mjs --check` asks the mirror for each file without downloading). If you already have the bundles unpacked, set `SONNISS_DIR` to their folder (with the year folders inside) and skip `fetch.mjs`.
- **Licence:** https://sonniss.com/gdc-bundle-license/. Royalty-free and commercial, no credit needed, in games and other productions, which may be published and sold. You may not distribute, publish or sub-license the sounds as sounds, processed or not: not in a repo, an asset pack or a template. The licence also bars using them to train or enhance AI.
- **What the scripts do:** cut each take from its recording, trim the silence before the onset, fold to mono (long tails keep stereo), filter, fade, bring it to a loudness target, limit to -2 dBTP and encode `.ogg` and `.m4a`. `shared.mjs` also builds a second `cannon_body` take, which the game doesn't load. They rewrite `layers-shared.json` and `layers.json` with what they measured; those files are committed, so check the diff and keep the committed ones if nothing changed on purpose.
- **How close it gets:** run from a clean clone with the recordings in place (about 6 minutes), 95 of the 98 takes came out as the same audio as the released game's: the `.m4a` files byte for byte, the `.ogg` files differing only in their container's random stream id. The three `hit_glass` takes come out at the same loudness but not sample for sample, because that layer's input stage changed after the release's files were made.
- **To use your own sounds instead:** any recording you're free to use will do. Name it after the layer it replaces, one file per take, both formats, and keep the take counts in `LAYERS` (or change them). `TRIM` in `sounds.ts` evens out the loudness between takes, so set it to 0 for takes you replace. Open sources: Freesound (filter by CC0 or CC BY, and credit CC BY), Kenney's Impact Sounds (CC0, https://kenney.nl/assets/impact-sounds).

### Every missing Sonniss file

Path is `public/audio/<file>.ogg` and `.m4a`. The library is the folder name inside that year's bundle, as the mirror spells it. The cut is where the take starts in the recording and how long it runs, before onset trimming.

| File | Script | Year | Library | Recording | Cut (start, length) |
|---|---|---|---|---|---|
| `beam_drop_1` | build.mjs | 2019 | Rock The Speakerbox - Broken | BROKEN - CK - BEAM Wood Ceiling Drop On Concrete.wav | 0.9 s, 1.8 s |
| `beam_drop_2` | build.mjs | 2019 | Rock The Speakerbox - Broken | BROKEN - CK - BEAM Wood Ceiling Drop On Concrete.wav | 2.8 s, 2 s |
| `beam_drop_3` | build.mjs | 2019 | Rock The Speakerbox - Broken | BROKEN - CK - BEAM Wood Ceiling Drop On Concrete.wav | 5.75 s, 2 s |
| `boom_1` | shared.mjs | 2017 | Gamemaster Audio -  Explosion Sound Pack | explosion_large_08.wav | 0 s, 3.2 s |
| `boom_2` | shared.mjs | 2018 | Gamemaster Audio - Guns, Bullets and Explosions | explosion_large_07.wav | 0 s, 2.5 s |
| `boom_3` | shared.mjs | 2020 | Stefano Cremona - Explosions | DeepExplosion02.wav | 0 s, 3.6 s |
| `boom_4` | shared.mjs | 2020 | Bluezone - Tank - Explosion Sound Effects | Bluezone_BC0271_explosion_outdoors_large_005.wav | 0 s, 3.2 s |
| `boom_tail_1` | shared.mjs | 2018 | Lukas Tvrdon - Distant Blast | Distant Blast 05.wav | 0.2 s, 6 s |
| `boom_tail_2` | shared.mjs | 2018 | Lukas Tvrdon - Distant Blast | Distant Blast 38.wav | 0.2 s, 6.5 s |
| `brick_S_1` | shared.mjs | 2020 | PMSFX - Shattering Bricks | PM_SB_SOURCE_16 Impact brick rock dirt gravel single hit.wav | 0.62 s, 0.45 s |
| `brick_S_2` | shared.mjs | 2020 | PMSFX - Shattering Bricks | PM_SB_SOURCE_61 Impact brick rock dirt gravel single hit.wav | 0.68 s, 0.35 s |
| `brick_S_3` | shared.mjs | 2020 | PMSFX - Shattering Bricks | PM_SB_SOURCE_61 Impact brick rock dirt gravel single hit.wav | 1.05 s, 0.4 s |
| `brick_S_4` | shared.mjs | 2017 | Mechanical Wave - Rock,Brick and Dirt - Part 02 | Rock Hit and Bounce Dirt_RBDII 06.wav | 0.11 s, 0.6 s |
| `cannon_body_1` | shared.mjs | 2020 | Bluezone - Tank - Explosion Sound Effects | Bluezone_BC0271_tank_artillery_cannon_shot_012.wav | 0 s, 2.4 s |
| `cannon_report_1` | shared.mjs | 2018 | Lukas Tvrdon - Distant Blast | Distant Blast 17.wav | 0 s, 3 s |
| `cannon_report_2` | shared.mjs | 2018 | Lukas Tvrdon - Distant Blast | Distant Blast 26.wav | 0 s, 3.6 s |
| `clack_1` | shared.mjs | 2019 | 3maze - FINAL IMPACT | metal_hit_004.wav | 0 s, 0.25 s |
| `clack_2` | shared.mjs | 2017 | SoundBits - Just Impacts - Extension II | Misc_Hits_118.wav | 0 s, 0.25 s |
| `concrete_L_1` | shared.mjs | 2020 | PMSFX - Rocky Impacts | PM_RI_Designed_19 Rocks Impact Hit Big LFE Heavy Designed.wav | 0.42 s, 1.6 s |
| `concrete_L_2` | shared.mjs | 2016 | Mattia Cellotto - Rocks Momentum | Collapsed Stone House - Rock Single Large Impacts - 1 Meter. Rock,Large,Impact,Single,Land,Various_04.wav | 8.58 s, 1.7 s |
| `concrete_M_1` | shared.mjs | 2017 | Mechanical Wave - Rock,Brick and Dirt - Part 02 | Multiple Rock Hit Dirt_RBDII 07.wav | 0.61 s, 0.9 s |
| `concrete_M_2` | shared.mjs | 2017 | Mechanical Wave - Rock,Brick and Dirt - Part 02 | Multiple Rock Hit Dirt_RBDII 07.wav | 2.93 s, 1 s |
| `concrete_M_3` | shared.mjs | 2018 | Soundrangers - Foley Elements Rocks, Dirt And Stone | rockslide_02.wav | 1.08 s, 1 s |
| `concrete_S_1` | shared.mjs | 2020 | PMSFX - Rocky Impacts | PM_RI_Source_53 Rocks Impact Hit Single Stone.wav | 0.19 s, 0.5 s |
| `concrete_S_2` | shared.mjs | 2020 | PMSFX - Rocky Impacts | PM_RI_Source_92 Rocks Impact Hit Single Stone.wav | 0.2 s, 0.5 s |
| `concrete_S_3` | shared.mjs | 2020 | Tatak Audio - Rocks and Debris | Tatak_ROCKS_Single Rock Impact on Stones.wav | 0.71 s, 0.45 s |
| `concrete_S_4` | shared.mjs | 2020 | Tatak Audio - Rocks and Debris | Tatak_ROCKS_Single Rock Impact on Stones.wav | 2.87 s, 0.45 s |
| `creak_steel_1` | shared.mjs | 2020 | Pole Position - The Junkyard Metal Library | Metal_Creak_Van_Door_Back_and_Forth_Various_CO100k.wav | 49.3 s, 1.4 s |
| `creak_steel_2` | shared.mjs | 2020 | Pole Position - The Junkyard Metal Library | Metal_Rocking_Diesel_Tank_Pulses_A_DPA4061.wav | 14.77 s, 1.8 s |
| `creak_wood_1` | shared.mjs | 2019 | BlueZone - Wood Sound Effects | Bluezone_BC0254_wood_creaking_tree_005.wav | 0.6 s, 1.4 s |
| `creak_wood_2` | shared.mjs | 2019 | BlueZone - Wood Sound Effects | Bluezone_BC0254_wood_creaking_tree_005.wav | 1.9 s, 1.3 s |
| `debris_big_1` | shared.mjs | 2016 | Mattia Cellotto - Rocks Momentum | Collapsed Stone House - Rock Single Large Impacts - 1 Meter. Rock,Large,Impact,Single,Land,Various_04.wav | 0 s, 8 s |
| `debris_big_2` | shared.mjs | 2016 | Alexander Kopeikin - Rocks | rocks stream down heavy 02.wav | 0 s, 9.5 s |
| `debris_big_3` | shared.mjs | 2018 | Soundrangers - Foley Elements Rocks, Dirt And Stone | dirt_collapse_05.wav | 0 s, 3.9 s |
| `debris_mid_1` | shared.mjs | 2016 | Alexander Kopeikin - Rocks | rock tumble down debris long 06.wav | 0 s, 5.2 s |
| `debris_mid_2` | shared.mjs | 2016 | Alexander Kopeikin - Rocks | soil and dirt debris heavy 13.wav | 0 s, 2.35 s |
| `debris_mid_3` | shared.mjs | 2017 | Mechanical Wave - Rock,Brick and Dirt - Part 02 | Crumbling Rock Slide_RBDII 07.wav | 0 s, 4.4 s |
| `debris_small_1` | shared.mjs | 2018 | Soundrangers - Foley Elements Rocks, Dirt And Stone | brick_impact_debris_02.wav | 0 s, 0.84 s |
| `debris_small_2` | shared.mjs | 2017 | Mechanical Wave - Rock,Brick and Dirt - Part 02 | Hit Rock into Gravel_RBDII 06.wav | 0 s, 0.99 s |
| `debris_small_3` | shared.mjs | 2020 | Bluezone - Tank - Explosion Sound Effects | Bluezone_BC0271_debris_falling_rock_dust_002.wav | 0 s, 2.4 s |
| `glass_break_1` | build.mjs | 2017 | Chris Skyes - Shards Broken Glass | Window,Small,Crack,Medium Impact,Bright.wav | 0.3 s, 0.8 s |
| `glass_break_2` | build.mjs | 2019 | Airborne Sound - Elements Glass | Glass,Plate Glass,Thick,Break,Topple,Schoeps.wav | 0.25 s, 2.6 s |
| `glass_break_3` | build.mjs | 2017 | Chris Skyes - Shards Broken Glass | Window,Small,Break,Medium Impact,Large Amount of Clinking Pieces.wav | 0 s, 1.6 s |
| `groan_masonry_1` | shared.mjs | 2018 | Gregor Quendel - Designed Rocks | Designed Rocks - EVO19 - Texture - Filtered 4.wav | 13.7 s, 2 s |
| `groan_masonry_2` | shared.mjs | 2020 | Wav Junction Sound Effects - Rocks | 0119_Rock_Quick_Drag_On_Rock_029.wav | 0.73 s, 0.7 s |
| `hit_brick_1` | shared.mjs | 2020 | PMSFX - Shattering Bricks | PM_SB_SOURCE_16 Impact brick rock dirt gravel single hit.wav | 0 s, 1.2 s |
| `hit_brick_2` | shared.mjs | 2020 | PMSFX - Shattering Bricks | PM_SB_SOURCE_61 Impact brick rock dirt gravel single hit.wav | 0 s, 1.4 s |
| `hit_brick_3` | shared.mjs | 2018 | Soundrangers - Foley Elements Rocks, Dirt And Stone | boulder_impact_on_stones_14.wav | 0 s, 1 s |
| `hit_brick_big_1` | shared.mjs | 2020 | PMSFX - Shattering Bricks | PM_SB_DESIGNED_IMPACT_48 Impact brick rock dirt gravel designed multi LFE.wav | 0 s, 2.2 s |
| `hit_brick_big_2` | shared.mjs | 2020 | PMSFX - Shattering Bricks | PM_SB_DESIGNED_IMPACT_116 Impact brick rock dirt gravel designed multi LFE.wav | 0 s, 2.6 s |
| `hit_brick_big_3` | shared.mjs | 2020 | PMSFX - Rocky Impacts | PM_RI_Designed_7 Rocks Impact Hit Big LFE Heavy Designed.wav | 0 s, 1.5 s |
| `hit_glass_1` | shared.mjs | 2017 | Chris Skyes - Shards Broken Glass | Window,Small,Break,Medium Impact,Large Amount of Clinking Pieces.wav | 0 s, 1.35 s |
| `hit_glass_2` | shared.mjs | 2017 | Chris Skyes - Shards Broken Glass | Glass,Shards,Smash,Medium Impact,Lots of Large Shards.wav | 0 s, 0.9 s |
| `hit_glass_3` | shared.mjs | 2019 | Airborne Sound - Elements Glass | Glass,Plate Glass,Thick,Break,Topple,Schoeps.wav | 0 s, 2.2 s |
| `hit_metal_1` | shared.mjs | 2019 | BlueZone - Heavy Metal Impact Sound Effects | Bluezone_BC0251_heavy_metal_impact_metal_plate_medium.wav | 0 s, 2 s |
| `hit_metal_2` | shared.mjs | 2017 | SoundBits - Just Impacts - Extension II | Metal_Hit_Crash_199.wav | 0 s, 2.2 s |
| `hit_wood_1` | shared.mjs | 2017 | Double Trouble Audio - Tools and Wood | Small Wood Pile, Smash.wav | 0 s, 1.2 s |
| `hit_wood_2` | shared.mjs | 2019 | BlueZone - Wood Sound Effects | Bluezone_BC0254_wood_crushing_branches_001_001.wav | 0 s, 0.8 s |
| `hit_wood_3` | shared.mjs | 2017 | Double Trouble Audio - Tools and Wood | Wooden Tearing 09.wav | 0 s, 0.6 s |
| `metal_L_1` | shared.mjs | 2020 | Pole Position - Car Destruction | Car_Destruction_Chassis_Impact_t36_Ext_Drop_on_Ground_Metal_Crash_Bounce_Various_MKH8060.wav | 2.96 s, 2.2 s |
| `metal_L_2` | shared.mjs | 2017 | Pole Position - Car Debris, Impacts & Crashes | peugeot_106_dropped_5m_on_metal_plates_zaxcom_holophone_1.wav | 1.12 s, 2.4 s |
| `metal_M_1` | shared.mjs | 2018 | Bluezone Corporation - Metal Debris | Bluezone_BC0236_metal_debris_097.wav | 1.38 s, 1.6 s |
| `metal_M_2` | shared.mjs | 2017 | SoundBits - Just Impacts - Extension II | Metal_Jolt_Rattle_Scrape_52.wav | 0.12 s, 0.85 s |
| `metal_M_3` | shared.mjs | 2017 | Double Trouble Audio - Junk and Debris | Pile of Scrap Metal - Metal Scrap Pile, Rustle, Drop, Long Tail 03.wav | 0.74 s, 1.6 s |
| `metal_S_1` | shared.mjs | 2019 | Airborne Sound - Elements Metal | Metal,Hits,Pipe,Mixed,Fast,Irregular.wav | 0.1 s, 0.2 s |
| `metal_S_2` | shared.mjs | 2019 | Airborne Sound - Elements Metal | Metal,Hits,Pipe,Mixed,Fast,Irregular.wav | 0.41 s, 0.7 s |
| `metal_S_3` | shared.mjs | 2017 | SoundBits - Just Impacts - Extension II | Metal_Hit_Crash_090.wav | 2.28 s, 0.6 s |
| `metal_S_4` | shared.mjs | 2020 | Pole Position - Car Destruction | Car_Destruction_Chassis_Impact_t36_Ext_Drop_on_Ground_Metal_Crash_Bounce_Various_MKH8060.wav | 12.03 s, 0.3 s |
| `plaster_L_1` | shared.mjs | 2020 | Tatak Audio - Rocks and Debris | Tatak_ROCKS_Falling Heavy Dusty Debris.wav | 12.23 s, 1.8 s |
| `plaster_L_2` | shared.mjs | 2016 | Mattia Cellotto - Rocks Momentum | Eradicated Tree - Stones Large Impacts Debris - 1 Meter. Debris,Stones,Soil,Impact,Rock,Impact,Fall,Various_04.wav | 5.23 s, 2 s |
| `plaster_M_1` | shared.mjs | 2020 | Tatak Audio - Rocks and Debris | Tatak_ROCKS_Falling Heavy Dusty Debris.wav | 2.3 s, 1.1 s |
| `plaster_M_2` | shared.mjs | 2020 | Tatak Audio - Rocks and Debris | Tatak_ROCKS_Pebbles Dust Tumbling Rolling Debris.wav | 1.57 s, 1 s |
| `plaster_M_3` | shared.mjs | 2018 | Antisample - Rocks and Stones | Rock_Impact_Slide_Various_Garbage_MONO_09.wav | 0.7 s, 0.8 s |
| `plaster_S_1` | shared.mjs | 2020 | Wav Junction Sound Effects - Rocks | 0228_Single_Small_Rocks_Tumble_Cliff_004.wav | 0.16 s, 0.5 s |
| `plaster_S_2` | shared.mjs | 2020 | Wav Junction Sound Effects - Rocks | 0228_Single_Small_Rocks_Tumble_Cliff_004.wav | 1.28 s, 0.45 s |
| `plaster_S_3` | shared.mjs | 2020 | Wav Junction Sound Effects - Rocks | 0242_Single_Small_Rocks_Tumble_Cliff_018.wav | 0.54 s, 0.4 s |
| `plaster_S_4` | shared.mjs | 2020 | Wav Junction Sound Effects - Rocks | 0242_Single_Small_Rocks_Tumble_Cliff_018.wav | 0.89 s, 0.35 s |
| `slide_rubble_1` | shared.mjs | 2018 | Soundrangers - Foley Elements Rocks, Dirt And Stone | rockslide_02.wav | 0.4 s, 4.6 s |
| `slide_rubble_2` | shared.mjs | 2020 | Tatak Audio - Rocks and Debris | Tatak_ROCKS_Pebbles Dust Tumbling Rolling Debris.wav | 1.3 s, 6 s |
| `steel_burst_1` | shared.mjs | 2019 | BlueZone - Heavy Metal Impact Sound Effects | Bluezone_BC0251_heavy_metal_impact_steel_barrel_01.wav | 0 s, 2.2 s |
| `steel_burst_2` | shared.mjs | 2019 | BlueZone - Heavy Metal Impact Sound Effects | Bluezone_BC0251_heavy_metal_impact_large_tank_01_03.wav | 0 s, 2.6 s |
| `strain_1` | build.mjs | 2019 | Rock The Speakerbox - Broken | BROKEN - DESIGNED - MINE SHAFT Wood Metal Stress Very Long 06.wav | 2.4 s, 3.5 s |
| `strain_2` | build.mjs | 2019 | Rock The Speakerbox - Broken | BROKEN - DESIGNED - MINE SHAFT Wood Metal Stress Very Long 06.wav | 8 s, 3.5 s |
| `thud_1` | shared.mjs | 2019 | 3maze - FINAL IMPACT | layered_material_hit_035.wav | 0 s, 0.9 s |
| `thud_2` | shared.mjs | 2016 | 3maze - High Impact | med_dark_001.wav | 0 s, 1 s |
| `wood_L_1` | shared.mjs | 2016 | Mattia Cellotto - Rocks Momentum | Woodshed - Rock and Wood Large Impacts - 1 Meter. Rock,Wood,Large,Impact,Roll,Various_02.wav | 6.15 s, 1.6 s |
| `wood_L_2` | shared.mjs | 2016 | Mattia Cellotto - Rocks Momentum | Woodshed - Rock and Wood Large Impacts - 1 Meter. Rock,Wood,Large,Impact,Roll,Various_02.wav | 3.17 s, 1.3 s |
| `wood_M_1` | shared.mjs | 2017 | Double Trouble Audio - Wood Impacts and Debris | Impacts Hard - Short Wobbly Tail 01.wav | 0.19 s, 0.44 s |
| `wood_M_2` | shared.mjs | 2017 | Double Trouble Audio - Wood Impacts and Debris | Rustles - Pile, Debris 22.wav | 0.26 s, 0.4 s |
| `wood_M_3` | shared.mjs | 2018 | Antisample - Rocks and Stones | Wood_Impact_Wood_Sawdust_5.wav | 0.31 s, 1.2 s |
| `wood_snap_1` | build.mjs | 2019 | Matt Script - You Me & Debris | wood_breaking_cracking_snapping_breaking_peeling_bones_break_snap_crack_13.wav | 0.1 s, 1.2 s |
| `wood_snap_2` | build.mjs | 2019 | Rock The Speakerbox - Broken | BROKEN - DESIGNED - WOOD Break Small.wav | 1.65 s, 1.6 s |
| `wood_snap_3` | build.mjs | 2019 | InspectorJ - Wooden Fence Destruction | Destruction_Wooden_2.wav | 0.1 s, 1.5 s |
| `wood_snap_4` | build.mjs | 2019 | Rock The Speakerbox - Broken | BROKEN - DESIGNED - WOOD Break Small.wav | 16.8 s, 1.6 s |
| `wood_S_1` | shared.mjs | 2017 | Double Trouble Audio - Wood Impacts and Debris | Drop Soft - Single Plank, Drop 02.wav | 0.3 s, 0.25 s |
| `wood_S_2` | shared.mjs | 2017 | Double Trouble Audio - Wood Impacts and Debris | Impacts Soft - Short, Crack.wav | 0.29 s, 0.16 s |
| `wood_S_3` | shared.mjs | 2018 | Gibson and Ansell - Got Wood | PineBlock_8x22x100cm_FaceDropped100cmOntoMDF_BeyerdynamicTG137c_Medium.wav | 1.34 s, 0.6 s |
| `wood_S_4` | shared.mjs | 2018 | Gibson and Ansell - Got Wood | PlywoodOffcut_2x33x35cm_RandomlyDropped100cmOntoMDF_Se2200A_Medium.wav | 5.17 s, 0.6 s |

**What each group is in the game** (`src/audio/sounds.ts` and `src/game/fx.ts`):

| Files | What you hear |
|---|---|
| `cannon_body`, `cannon_report`, `clack` | The cannon: the shot's body, its report rolling off the land, the breech |
| `boom`, `boom_tail`, `steel_burst` | Charges going off, the far tail, a steel leg bursting |
| `hit_brick`, `hit_brick_big`, `hit_wood`, `hit_metal`, `hit_glass`, `thud` | The sledge and the cannonball hitting each material, the sledge's own thud |
| `debris_small`, `debris_mid`, `debris_big` | Debris tails, sized by how much fell |
| `concrete_*`, `plaster_*`, `wood_*`, `metal_*`, `brick_S` | Pieces landing, by material and size (S one piece, M a clump, L a section) |
| `slide_rubble` | Rubble sliding, a seamless loop |
| `creak_wood`, `creak_steel`, `groan_masonry`, `strain` | A frame under load, before it goes |
| `wood_snap`, `beam_drop`, `glass_break` | Timber splitting across the grain, a beam landing, a window going |

## The disasters' beds

Four more sounds (8 files) are missing for the same reason, and only the Disasters mode plays them: `wind_storm_1`, `rain_1`, `quake_1` and `fire_1`, each a seamless loop. `node audio-build/disasters.mjs` makes them from four Sonniss recordings (it finds each recording's loudest stretch, crossfades its end into its start, filters and levels it):

| File | Year | Library | Recording |
|---|---|---|---|
| `wind_storm_1` | 2020 | Coll Anderson - Gentle Wind | EFX SD Design Wind Swells 03.wav (pitched down a fifth) |
| `rain_1` | 2017 | Double Trouble Audio - Rain and Thunder | RATH - Rain Hard Loop 08.wav |
| `quake_1` | 2018 | Olivier Girardot - Guns & Explosions | Earthquake 3 - Big.wav |
| `fire_1` | 2020 | Coll Anderson - Gentle Wind | EFX SD Fire in Metal Stove 03.wav |

Without them the mode plays with no wind, rain, rumble or crackle; the structure's own sounds still play.

## What breaks without them

- **The build:** nothing. `npm run build` copies `public/` as it is, and `dist/` simply has no files for these names.
- **The game:** it loads, plays and scores as it does live. Every fetch for a missing file answers 404. The game ignores those, but the browser lists each one in its console as a failed request (98 of them on a typical start, one format per take), and so do `pch check` and Patch's test, which count console errors. Put the sounds back, or take the missing names out of `LAYERS`, before you publish a fork.
- **`npm run audio`** (`scripts/audio-check.mjs`) measures the recorded layers, so it reports them missing.
