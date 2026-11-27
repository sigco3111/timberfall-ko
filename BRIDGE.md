# Hollin Beck Bridge: level 2

A stone arch bridge on Timberfall's engine. It is level 2: the title card and the results card have a button to it, which reloads the page with `?level=bridge` (the mill is the page without it). `src/level/level.ts` lists the levels.

## What it is

- One segmental arch over a dry beck: 10 m span, 3 m rise, a ring 0.55 m deep of 25 voussoir courses (87 stones, three keystones), abutments, spandrel walls, fill, paving, a string course, parapets and copings. 1,044 stones, 2,833 welds, 7 fixed pieces (all of them ground).
- Nothing but the ground is fixed. The ring carries what's over the opening, and the abutments carry the ring.

## How it's made to behave like an arch

The engine's welds hold in tension as well as in compression, and its pieces are boxes. Built the plain way (every touching face welded) the bridge is one block: with the keystones gone it stood, and the ring carried 20 kN at the crown against 700 kN at the springing. Three things in `src/level/bridge.ts` and `src/physics/materials.ts` change that:

1. **Over the opening, nothing spans but the ring.** Each stone there is welded to one stone under it (the ring stone it sits in, or the stone it mostly lies on) and to the stones beside it that stand on the same ring course. End to end along the road it's welded to nothing. So the walls, fill and road are columns standing on the ring.
2. **The ring's beds hinge.** The weld between one voussoir course and the next (`voussoir`) breaks at four times the thrust it carries standing, yields at twice its standing bend, and breaks once it has opened 0.05 rad. Half a ring can't hang off its springers.
3. **Every block is drawn back 7 mm from its neighbours** once the welds are in. The solver makes a contact of any two pieces within 1 cm: laid tight, the bridge had 5,478 contacts standing still and a physics step of 32 ms. With open joints it has none, and a step of 5.7 ms.

The level also runs the solver at 24 iterations (the mill: 10) and settles for 480 steps before arming its welds (the mill: 100). At 10 iterations the crown sagged 10 to 14 cm.

## What the tools do to stone, on this level only

The mill's tools only ring off stone or shake it loose, and a stone parted from its mortar goes on bearing where it sits. So on this level, and only here (`BRIDGE_STONE` in `src/level/bridge.ts`, read by `src/game/tools.ts`; `Site.crumble`):

- a stone within 0.7 m of a charge breaks up;
- a stone of under 1.6 t that a cannonball hits at over 25 m/s breaks up.

A stone that breaks up is replaced by four loose lumps, each about half its share. This is a rule, like charges splintering timber on the mill, not fracture. Keep it to this level: on the mill it would let the cannon take the plinth out from under the frame.

## Stars

By the share of the span down in the beck (`BRIDGE_STARS`), from stepped runs of each way of doing it:

| What was done | Span down |
|---|---|
| Three keystones shot out, or one to three charges on the road at the crown | 59 to 62% |
| One charge under a haunch, a quarter of the way along | 63% |
| One to three charges under a springing | 77 to 79% |
| One or two keystones; a charge on a parapet or at the ring's edge | under 13% |

One star at 35%, two at 55%, three at 72% with no more than two charges and cannonballs used (`BRIDGE_CLEAN`). So two stars are for cutting the ring anywhere, and three for cutting it at its foot without trying everything first. A single charge in the middle of the road's width cuts the ring right across: how many charges it took doesn't tell a careful job from a careless one, where they went does.

## Known

- The hanging check (`Site.hanging`) counts one to three single blocks after a collapse from a springing. They are loose blocks lodged in the broken end of a wall, tilted, their lowest corner below what they lean on, which is what the check looks for. Shoved down at 1.5 m/s, five of six didn't move; the sixth was perched and fell. The game's net nudges them twice a second, and they stay.
- Level 2 is open from the start, and nothing remembers stars between visits.

## Checks

`node scripts/bridge.mjs <look|stand|keystone|abutment|deck|fps>`, `bridge-lab.mjs` (the same in the flat-colour lab), `bridge-clip.mjs`, `headroom.mjs`. Set `PATCH_CHROME` to the Chromium with WebGPU.
