# Timberfall: design

First-person demolition, Brickfall's loop on a different engine: **three-avbd** (GPU rigid bodies,
Augmented Vertex Block Descent) with breakable welds. Not voxels: the level is built from real pieces,
posts, beams, joists, rafters, boards, bricks, panes, tiles and steel plates, each one rigid body,
welded to its neighbours. Welds snap, timber sags and splits, and whatever loses its support comes down.

## The level: Hollin's Mill

One set piece, built like the real thing so it fails like it:

- A two-storey **timber-framed mill** (12 × 8 m) on a dressed-stone plinth. Ground floor: oak posts
  every 3 m on sills, rails and lintels, **brick nogging** and **glazed windows** (3 lights × 2 panes),
  oxblood barn doors. Upper floor: joists across a summer beam and the plates, floorboards, a second
  frame clad in **tarred weatherboards** with cream-framed windows.
- **King-post roof**: tie beams, king posts, struts, principal and common rafters, a ridge, and
  courses of **clay tile** slabs nailed to the rafters.
- A **brick chimney** up the east gable, tied to it with iron ties.
- A **riveted steel water tank** on a four-legged braced lattice tower beside it, full (its floor
  carries the water's weight). Drop it on the mill.
- A yard: gravel, crates, a post-and-rail fence; fields and model trees round it.

Load paths: tiles → rafters → wall plates and ridge → upper posts → sole plates → joists → summer
beam and plates → ground posts → sills → plinth → ground. Infill (brick, glass) stops 16 mm short of
the rail above it, so it carries nothing: the frame does.

## Physics

- z up, 1/60 s steps, 10 iterations, everything on the GPU; ~3,060 bodies and ~7,940 welds.
- **Weld strength comes from the structure.** The mill is built with unbreakable welds and settled
  off screen behind the loader (gravity eased on over 0.6 s, then 1 s to stand); each weld's load is
  read back, then the welds are armed in place by writing the solver's own joint records (fracture,
  yield and bend-limit words). A weld holds its material's margin times its standing load, and never
  less than a floor in g's of its lighter piece. Arming in place keeps the settled multipliers; a
  world built breakable from the start lost most welds while its penalties ramped.
- Per material (`src/physics/materials.ts`): mortar and putty are brittle and break on pull too;
  timber joinery and grain are **plastic**: past ~1.3–1.5× their standing bend they give, stay bent,
  and snap at a bend limit (0.2–0.26 rad), so a beam asked to span a lost post sags, then splits;
  steel rivets bend a long way (1.2 rad). Cladding is nailed to the frame, never to itself (it isn't
  a shear wall).
- No piece may have a negative size: the solver reads negative mass as fixed (0.1.0's floating
  west gable was built that way, corners given high-to-low). `Builder.box` refuses one.
- A body that comes to rest with nothing left touching it can stay where it is (the solver starts
  slow bodies from where they were); welds that go nudge their pieces, and a check twice a second
  nudges any section that's still and has nothing under it (`Site.hanging`, `scripts/checks.mjs hang`).
- Welded pairs don't collide; once a weld goes they do. Pieces built overlapping where they're
  joined (rafter feet in the ridge, crossing braces) also get a spring of no strength, so they never
  collide and burst apart when the weld goes. A guard clamps anything faster than 40 m/s.

## Tools (Brickfall's loop: plan, then wreck)

1. **Sledge** — hold to wind up, release: knocks brick, boards, tiles and glass loose, cracks weak
   timber joints; rings off stone and steel (hardness tiers).
2. **Charges** — five, stick on anything, right click / Q blows them in a 90 ms ripple: splinters
   timber and steel within 0.45 m, frees everything within 1.35 m, throws what's within 3.6 m,
   chars, shatters glass within 4.5 m.
3. **Cannon** — twenty iron balls at 55 m/s. A ball flies as a swept projectile on the CPU (rays
   against the pieces each frame, in steps of 25 cm) until the first piece in its path, breaks what's
   round the hit by hardness and passes its momentum on, then carries on as a real sphere in the
   solver, slower. (A sphere body at 55 m/s moves 0.9 m a step and went straight through bricks.)

(The cutter of 0.1.0 is out for now.)

## The job

Three minutes. ★ 50% of the mill down; ★★ 75% and the water tower down; ★★★ 92% and the tower.
Bonus toast for dropping the tank through the roof. Results card, then **Keep wrecking** (no clock).

## Look

Architectural-model realism: chunky pieces with rounded edges of a fixed width (the geometry is a
unit box's corners plus an inset, scaled in the shader), Poly Haven CC0 PBR textures mapped in each
piece's own frame in metres (timber grain runs along its length; sawn ends lighter), paint per role,
per-piece variation. Late-afternoon sun with 4k soft shadows, Brickfall's raymarched sky, HDRI sky
light, GTAO, haze, ACES with a warm grade, bloom, SMAA. Dust, smoke, fireballs and sparks are
Brickfall's GPU particles in their own half-res pass; dust settles in 2–4 s so the fall stays
visible. Round the yard: broadleaf trees built in code (bark-textured limbs, leaf-cluster cards cut
from ambientCG's CC0 LeafSet004 by `art-build/foliage.py`), 15,000 grass tufts (ambientCG blades,
`art-build/grass.py`), Poly Haven grass clumps, shrubs and mossy rocks, all instanced and swaying;
dirt tracks and a worn path in the ground shader. The tools in hand are modelled and textured: an
ash-handled sledge, a bundle of red-wrapped sticks with a cap and leads plus an olive plunger
blasting machine, a riveted hand cannon. There are no hands or arms: as in Brickfall, each tool is
held low in view with the end you'd hold running off the edge of the screen (the sledge's handle off
the bottom, the cannon's stock off the lower right, the charges' firing leads trailing off the
bottom), and each bobs with the walk, lags behind the look and breathes at rest. The sledge winds up over the shoulder and strikes forward and down onto the
crosshair (the blow lands 0.12 s after release), follows through and recovers on one curve.

## Sound

Brickfall's Sonniss-built layers (impacts and debris by material and size, booms, cannon, creaks,
rubble loop) through its mix (bus compressor, limiter, ducked music, per-category voice caps,
HRTF for near loud voices, distance delay and low-pass), plus a grinder loop.

## Tuning notes

- `lab.html` + `scripts/lab.mjs <stand|corner|south|blast|chimney|tower>`: the mill in flat colours
  with test hooks; `?m=` and `?f=` scale margins and floors, `?rules=` overrides a weld kind.
- Rigid bodies never crush: a stack of loose bricks still carries a beam. So charges splinter timber
  near them, and infill doesn't touch the rail above.
