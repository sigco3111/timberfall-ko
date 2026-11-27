# Timberfall credits

A first-person demolition game made for Patch.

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

This Korean edition ships **without** the Sonniss GDC Game Audio Bundle recordings (their licence does not
allow passing them on as files). The grinder, steps, swings, alarms and small UI sounds are synthesised in code.
The music bed (`public/audio/music_1.*`) was generated for Patch (CC0 to the extent Patch holds rights).
The air horn and whistle files (`horn_*`, `whistle_*`, made with ElevenLabs) are included under the original
creator's plan and are never played.

Korean localization is unofficial and not affiliated with Patch or the original author.
