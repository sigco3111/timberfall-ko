// The level: Hollin's Mill, a two-storey timber-framed grain mill on a stone plinth, with brick
// nogging and glazed windows below, weatherboarding above, a king-post roof of clay tiles, a brick
// chimney up its east gable, and a riveted steel water tank on a lattice tower beside it.
//
// Built like the real thing so it fails like it, along its load paths:
//   tiles → rafters → wall plates and ridge → upper posts → sole plates → floor joists
//   → summer beam and top plates → ground-floor posts → sills → stone plinth → ground.
// Take out a ground-floor post and the top plate over it has to span two bays; the joists it
// carried sag, the floor drops at that corner, and the upper wall follows it down. The chimney is
// bonded into the gable: take its foot out and it leans away and comes down in courses. The tank
// is heavy (it's full): cut a leg or two and the tower leans on its riveted joints and drops it.
//
// z up, metres. The mill stands on x -6..6, y -4..4 (wall lines); the tower west of it.

import { Builder, type V3, frame, lerp3, add, sub, scale, norm, rotate, type Q4 } from '../physics/builder.ts';

/** Where things are, for the game: spawn, the objective's groups, the camera's fly-in. */
export const SITE = {
  spawn: [-4, -22, 0] as V3,
  spawnYaw: 0.16,
  millCentre: [0, 0, 4] as V3,
  tower: [-13.5, 1.5, 0] as V3,
  bounds: 48,
};

const POST = 0.3;
const COURSE = 0.14;
const BRICK_T = 0.2;
const GLASS_T = 0.03;
/** The gap left over infill (m), more than the welder's touching distance. */
const INFILL_GAP = 0.016;
/** The chimney stands against the east gable over y in this range: the cladding stops either side. */
const CHIMNEY_HOLE: [number, number] = [-0.47, 0.47];

/** Wall lines: long walls at y = ±4, short walls at x = ±6; posts every 3 m along the long walls. */
const XS = [-6, -3, 0, 3, 6];
const YS = [-4, 0, 4];

// Heights (z) of the ground storey
const PLINTH_TOP = 0.6;
const SILL_TOP = 0.9;
const RAIL_LO = SILL_TOP + 6 * COURSE; // 1.74: six courses under the windows
const RAIL_HI = RAIL_LO + 0.16; // 1.90
const OPEN_HI = RAIL_HI + 9 * COURSE; // 3.16: window head
const LINTEL_HI = OPEN_HI + 0.16; // 3.32
const PLATE_LO = LINTEL_HI + 2 * COURSE; // 3.60: top of the ground-floor posts
const PLATE_HI = PLATE_LO + POST; // 3.90
// The floor
const JOIST_HI = PLATE_HI + 0.25; // 4.15
const BOARD_HI = JOIST_HI + 0.05; // 4.20
// The upper storey
const SOLE_HI = JOIST_HI + POST; // 4.45
const UPOST_HI = 6.9;
const WALLPLATE_HI = UPOST_HI + POST; // 7.20
// The roof: 30° pitch, the rafters' undersides on the wall plates' outer edges
const PITCH = Math.PI / 6;
const RAFTER_D = 0.2;
const EAVE_Y = 4.75;

type Bay = 'brick' | 'window' | 'door';

export interface Mill {
  builder: Builder;
  /** Piece ids by what they are, for the game (the objective, the tutorial's hints). */
  groundPosts: number[];
  towerLegs: number[];
  tank: number[];
  chimney: number[];
}

export function buildMill(seed = 11): Mill {
  const b = new Builder(seed);
  const r = b.random;
  const groundPosts: number[] = [];
  b.group = 'ground';
  b.box('ground', [0, 0, -1], [160, 160, 2], { fixed: true, role: 'ground' });

  b.group = 'mill';
  plinth(b);

  // ---- Ground storey frame: sills on the plinth, posts, rails, top plates
  // Long sills run the full length; short ones fill between them
  for (const y of [-4, 4]) b.member('timber', [-6 - POST / 2, y, PLINTH_TOP + POST / 2], [6 + POST / 2, y, PLINTH_TOP + POST / 2], POST, POST, 8, { role: 'sill' });
  for (const x of [-6, 6]) b.member('timber', [x, -4 + POST / 2, PLINTH_TOP + POST / 2], [x, 4 - POST / 2, PLINTH_TOP + POST / 2], POST, POST, 4, { role: 'sill' });

  const posts = new Map<string, number[]>();
  const post = (x: number, y: number, z0: number, z1: number, role: string) => {
    const ids = b.member('timber', [x, y, z0], [x, y, z1], POST, POST, 2, { role });
    posts.set(`${x},${y},${z0}`, ids);
    return ids;
  };
  for (const x of XS) for (const y of [-4, 4]) groundPosts.push(...post(x, y, SILL_TOP, PLATE_LO, 'post'));
  for (const x of [-6, 6]) groundPosts.push(...post(x, 0, SILL_TOP, PLATE_LO, 'post'));

  // Bays: which have windows, which are bricked, the barn door
  const south: Bay[] = ['window', 'brick', 'door', 'window'];
  const north: Bay[] = ['window', 'brick', 'brick', 'window'];
  const west: Bay[] = ['brick', 'window'];
  const east: Bay[] = ['brick', 'brick'];
  for (let i = 0; i < 4; i++) {
    groundBay(b, 'x', -4, XS[i], XS[i + 1], south[i]);
    groundBay(b, 'x', 4, XS[i], XS[i + 1], north[i]);
  }
  for (let i = 0; i < 2; i++) {
    groundBay(b, 'y', -6, YS[i], YS[i + 1], west[i]);
    groundBay(b, 'y', 6, YS[i], YS[i + 1], east[i]);
  }
  // Top plates (girts) over the posts: long ones full length, short ones between
  for (const y of [-4, 4]) b.member('timber', [-6 - POST / 2, y, PLATE_LO + POST / 2], [6 + POST / 2, y, PLATE_LO + POST / 2], POST, POST, 8, { role: 'plate' });
  for (const x of [-6, 6]) b.member('timber', [x, -4 + POST / 2, PLATE_LO + POST / 2], [x, 4 - POST / 2, PLATE_LO + POST / 2], POST, POST, 4, { role: 'plate' });

  // ---- Inside: three posts on stone pads carry the summer beam down the middle
  for (const x of [-3, 0, 3]) {
    b.span('stone', [x - 0.3, -0.3, 0], [x + 0.3, 0.3, SILL_TOP], { role: 'pad' });
    groundPosts.push(...post(x, 0, SILL_TOP, PLATE_LO, 'post'));
  }
  b.member('timber', [-6 + POST / 2, 0, PLATE_LO + POST / 2], [6 - POST / 2, 0, PLATE_LO + POST / 2], POST, POST, 8, { role: 'beam' });

  // ---- The floor: joists across on the plates and the summer beam, boards along
  const joistXs = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6];
  for (const x of joistXs) {
    const w = Math.abs(x) === 6 ? POST : 0.15;
    b.member('timber', [x, -4 - POST / 2, PLATE_HI + 0.125], [x, 4 + POST / 2, PLATE_HI + 0.125], w, 0.25, 6, { role: 'joist' });
  }
  const rows = 26;
  const rowW = (8 - POST) / rows;
  for (let k = 0; k < rows; k++) {
    const y0 = -4 + POST / 2 + k * rowW;
    // Boards break over joists, staggered row to row
    const cuts = k % 2 ? [-5.85, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 5.85] : [-5.85, -5.25, -3.75, -2.25, -0.75, 0.75, 2.25, 3.75, 5.25, 5.85];
    for (let i = 0; i + 1 < cuts.length; i++) b.span('board', [cuts[i], y0 + 0.008, JOIST_HI], [cuts[i + 1], y0 + rowW - 0.008, BOARD_HI], { role: 'floorboard', shade: r() });
  }

  // ---- Upper storey: sole plates on the joists, posts, weatherboarding, windows
  for (const y of [-4, 4]) b.member('timber', [-6 - POST / 2, y, JOIST_HI + POST / 2], [6 + POST / 2, y, JOIST_HI + POST / 2], POST, POST, 8, { role: 'sole' });
  for (const x of [-6, 6]) b.member('timber', [x, -4 + POST / 2, JOIST_HI + POST / 2], [x, 4 - POST / 2, JOIST_HI + POST / 2], POST, POST, 4, { role: 'sole' });
  for (const x of XS) for (const y of [-4, 4]) post(x, y, SOLE_HI, UPOST_HI, 'post');
  for (const x of [-6, 6]) post(x, 0, SOLE_HI, UPOST_HI, 'post');
  const upperSouth = [true, true, false, true];
  const upperNorth = [true, false, true, true];
  const CLAD = POST / 2 + 0.045;
  const ends = (i: number, n: number, list: number[]): [number, number] => [i === 0 ? list[0] - CLAD : list[i], i === n - 1 ? list[n] + CLAD : list[i + 1]];
  for (let i = 0; i < 4; i++) {
    upperBay(b, 'x', -4, XS[i], XS[i + 1], upperSouth[i], ends(i, 4, XS));
    upperBay(b, 'x', 4, XS[i], XS[i + 1], upperNorth[i], ends(i, 4, XS));
  }
  const shortEnds = (i: number): [number, number] => [i === 0 ? -4 - POST / 2 : 0, i === 1 ? 4 + POST / 2 : 0];
  for (let i = 0; i < 2; i++) {
    upperBay(b, 'y', -6, YS[i], YS[i + 1], i === 1, shortEnds(i));
    upperBay(b, 'y', 6, YS[i], YS[i + 1], false, shortEnds(i), CHIMNEY_HOLE);
  }
  // Wall plates
  for (const y of [-4, 4]) b.member('timber', [-6 - POST / 2, y, UPOST_HI + POST / 2], [6 + POST / 2, y, UPOST_HI + POST / 2], POST, POST, 8, { role: 'plate' });

  // ---- The roof
  roof(b);

  // ---- The chimney, bonded into the east gable
  const chimney = chimneyStack(b, 6 + POST / 2, 0);

  // ---- The water tower
  b.group = 'tower';
  const tower = waterTower(b, SITE.tower[0], SITE.tower[1]);

  b.group = 'yard';
  yard(b);

  b.autoWeld();
  return { builder: b, groundPosts, towerLegs: tower.legs, tank: tower.tank, chimney };
}

/** The stone plinth: two courses of dressed blocks under the sills, broken joint. */
function plinth(b: Builder): void {
  const H = PLINTH_TOP / 2;
  const T = 0.42;
  const run = (axis: 'x' | 'y', at: number, from: number, to: number) => {
    for (let c = 0; c < 2; c++) {
      const L = to - from;
      const n = Math.max(1, Math.round(L / 1.0));
      const len = L / n;
      const cuts = [from];
      if (c === 1) cuts.push(from + len / 2);
      for (let k = 1; k < n; k++) cuts.push(from + k * len + (c === 1 ? len / 2 : 0));
      if (c === 1) cuts.pop();
      cuts.push(to);
      const sorted = [...new Set(cuts.map((v) => +v.toFixed(4)))].sort((p, q) => p - q);
      for (let k = 0; k + 1 < sorted.length; k++) {
        const z0 = c * H;
        if (axis === 'x') b.span('stone', [sorted[k], at - T / 2, z0], [sorted[k + 1], at + T / 2, z0 + H], { role: 'plinth', shade: b.random() });
        else b.span('stone', [at - T / 2, sorted[k], z0], [at + T / 2, sorted[k + 1], z0 + H], { role: 'plinth', shade: b.random() });
      }
    }
  };
  run('x', -4, -6 - T / 2, 6 + T / 2);
  run('x', 4, -6 - T / 2, 6 + T / 2);
  run('y', -6, -4 + T / 2, 4 - T / 2);
  run('y', 6, -4 + T / 2, 4 - T / 2);
}

/**
 * Courses of brick between two posts, `z0` to `z1`, along `axis` at `at` (the wall line):
 * stretcher bond, the courses' ends cut to fit.
 */
function brickPanel(b: Builder, axis: 'x' | 'y', at: number, from: number, to: number, z0: number, courses: number, role = 'brick'): void {
  const L = to - from;
  const n = Math.max(1, Math.round(L / 0.44));
  const len = L / n;
  // Infill is not built to carry the frame: the top course stops short of the rail over it, so the
  // frame's load goes down the posts (and a panel takes no load until something drops onto it)
  const ch = (courses * COURSE - INFILL_GAP) / courses;
  for (let c = 0; c < courses; c++) {
    const z = z0 + c * ch;
    const COURSE = ch;
    const cuts: number[] = [from];
    const half = (c % 2) * len * 0.5;
    for (let k = 0; k < n; k++) {
      const v = from + half + k * len;
      if (v > from + 0.05 && v < to - 0.05) cuts.push(v);
    }
    if (half) {
      const last = from + half + n * len;
      if (last < to - 0.05) cuts.push(last);
    }
    cuts.push(to);
    cuts.sort((p, q) => p - q);
    for (let k = 0; k + 1 < cuts.length; k++) {
      const shade = b.random();
      if (axis === 'x') b.span('brick', [cuts[k], at - BRICK_T / 2, z], [cuts[k + 1], at + BRICK_T / 2, z + COURSE], { role, shade });
      else b.span('brick', [at - BRICK_T / 2, cuts[k], z], [at + BRICK_T / 2, cuts[k + 1], z + COURSE], { role, shade });
    }
  }
}

/** A rail between two posts along the wall. */
function rail(b: Builder, axis: 'x' | 'y', at: number, from: number, to: number, z0: number, z1: number, w = 0.24): void {
  const zc = (z0 + z1) / 2;
  const h = z1 - z0;
  if (axis === 'x') b.member('timber', [from, at, zc], [to, at, zc], w, h, 2, { role: 'rail' });
  else b.member('timber', [at, from, zc], [at, to, zc], w, h, 2, { role: 'rail' });
}

/** A ground-floor bay between posts at `p0` and `p1` (wall line `at`). */
function groundBay(b: Builder, axis: 'x' | 'y', at: number, p0: number, p1: number, kind: Bay): void {
  const from = p0 + POST / 2;
  const to = p1 - POST / 2;
  if (kind === 'door') {
    // A pair of ledged barn doors: vertical boards, a lintel over
    const n = 12;
    const w = (to - from) / n;
    for (let k = 0; k < n; k++) {
      const a = from + k * w;
      const shade = k < n / 2 ? 0.2 : 0.25;
      if (axis === 'x') b.span('board', [a + 0.003, at - 0.04, SILL_TOP], [a + w - 0.003, at + 0.04, OPEN_HI], { role: 'door', shade });
      else b.span('board', [at - 0.04, a + 0.003, SILL_TOP], [at + 0.04, a + w - 0.003, OPEN_HI], { role: 'door', shade });
    }
    // Ledges across the back of each leaf
    for (const zz of [SILL_TOP + 0.4, OPEN_HI - 0.4])
      for (const [a0, a1] of [[from + 0.05, (from + to) / 2 - 0.05], [(from + to) / 2 + 0.05, to - 0.05]]) {
        if (axis === 'x') b.span('board', [a0, at + 0.04, zz - 0.07], [a1, at + 0.1, zz + 0.07], { role: 'ledge', shade: 0.2 });
        else b.span('board', [at + 0.04, a0, zz - 0.07], [at + 0.1, a1, zz + 0.07], { role: 'ledge', shade: 0.2 });
      }
    rail(b, axis, at, from, to, OPEN_HI, LINTEL_HI);
    brickPanel(b, axis, at, from, to, LINTEL_HI, 2);
    return;
  }
  brickPanel(b, axis, at, from, to, SILL_TOP, 6);
  rail(b, axis, at, from, to, RAIL_LO, RAIL_HI);
  if (kind === 'brick') brickPanel(b, axis, at, from, to, RAIL_HI, 9);
  else windowLights(b, axis, at, from, to, RAIL_HI, OPEN_HI, 3, 2);
  rail(b, axis, at, from, to, OPEN_HI, LINTEL_HI);
  brickPanel(b, axis, at, from, to, LINTEL_HI, 2);
}

/** A window: `lights` lights between mullions, each `panes` panes high, filling from..to, z0..z1. */
function windowLights(b: Builder, axis: 'x' | 'y', at: number, from: number, to: number, z0: number, z1: number, lights: number, panes: number): void {
  const MULL = 0.08;
  const BAR = 0.05;
  const lw = (to - from - (lights - 1) * MULL) / lights;
  // Windows carry nothing either: a gap under the head
  z1 -= INFILL_GAP;
  const ph = (z1 - z0 - (panes - 1) * BAR) / panes;
  const box = (a0: number, a1: number, zz0: number, zz1: number, t: number, mat: 'board' | 'glass', role: string) => {
    if (axis === 'x') b.span(mat, [a0, at - t / 2, zz0], [a1, at + t / 2, zz1], { role, shade: 0.6 });
    else b.span(mat, [at - t / 2, a0, zz0], [at + t / 2, a1, zz1], { role, shade: 0.6 });
  };
  for (let i = 0; i < lights; i++) {
    const a0 = from + i * (lw + MULL);
    if (i > 0) box(a0 - MULL, a0, z0, z1, 0.1, 'board', 'mullion');
    for (let k = 0; k < panes; k++) {
      const zz = z0 + k * (ph + BAR);
      if (k > 0) box(a0, a0 + lw, zz - BAR, zz, 0.07, 'board', 'glazing bar');
      box(a0, a0 + lw, zz, zz + ph, GLASS_T, 'glass', 'pane');
    }
  }
}

/** An upper-storey bay: weatherboards outside the posts, a window in the middle if `glazed`. */
function upperBay(b: Builder, axis: 'x' | 'y', at: number, p0: number, p1: number, glazed: boolean, ends: [number, number], hole?: [number, number]): void {
  const from = p0 + POST / 2;
  const to = p1 - POST / 2;
  const out = Math.sign(at); // the outside is away from the middle
  const BOARD_H = 0.2;
  const BOARD_T = 0.045;
  const face = at + out * (POST / 2 + BOARD_T / 2);
  const w0 = (from + to) / 2 - 0.75;
  const w1 = (from + to) / 2 + 0.75;
  const win0 = 5.05;
  const win1 = 6.25;
  if (glazed) {
    // Studs either side of the opening, a sill and a head between them, four panes
    const stud = (c: number) => {
      if (axis === 'x') b.span('timber', [c - 0.06, at - 0.08, SOLE_HI], [c + 0.06, at + 0.08, UPOST_HI], { role: 'stud' });
      else b.span('timber', [at - 0.08, c - 0.06, SOLE_HI], [at + 0.08, c + 0.06, UPOST_HI], { role: 'stud' });
    };
    stud(w0 - 0.06);
    stud(w1 + 0.06);
    rail(b, axis, at, w0, w1, win0 - 0.12, win0, 0.16);
    rail(b, axis, at, w0, w1, win1, win1 + 0.12, 0.16);
    windowLights(b, axis, at, w0, w1, win0, win1, 2, 2);
  }
  // Weatherboarding, broken round the window, butted at the posts' middles
  const bottom = JOIST_HI;
  const n = Math.round((WALLPLATE_HI - bottom) / BOARD_H);
  const h = (WALLPLATE_HI - bottom) / n;
  const [a0, a1] = ends;
  for (let k = 0; k < n; k++) {
    const z0 = bottom + k * h;
    const z1 = z0 + h;
    let spans: [number, number][] = glazed && z1 > win0 - 0.12 && z0 < win1 + 0.12 ? [[a0, w0 - 0.12], [w1 + 0.12, a1]] : [[a0, a1]];
    if (hole) spans = spans.flatMap(([s0, s1]): [number, number][] => (s1 <= hole[0] || s0 >= hole[1] ? [[s0, s1]] : [[s0, Math.max(s0, hole[0])], [Math.min(s1, hole[1]), s1]])).filter(([s0, s1]) => s1 - s0 > 0.1);
    // Long runs in two boards, butted end to end
    spans = spans.flatMap(([s0, s1]): [number, number][] => (s1 - s0 > 1.7 ? [[s0, (s0 + s1) / 2], [(s0 + s1) / 2, s1]] : [[s0, s1]]));
    for (const [s0, s1] of spans) {
      const shade = 0.5 + b.random() * 0.1;
      // Boards sit proud of the posts and overlap the next board's top a touch (lap)
      if (axis === 'x') b.span('board', [s0 + 0.002, face - BOARD_T / 2, z0], [s1 - 0.002, face + BOARD_T / 2, z1], { role: 'weatherboard', shade });
      else b.span('board', [face - BOARD_T / 2, s0 + 0.002, z0], [face + BOARD_T / 2, s1 - 0.002, z1], { role: 'weatherboard', shade });
    }
  }
}

/** The roof: a king-post truss over each pair of posts, common rafters between, a ridge, tiles. */
function roof(b: Builder): void {
  const tan = Math.tan(PITCH);
  const cos = Math.cos(PITCH);
  // A rafter's underside: the plane through the wall plate's outer top edge
  // (through the cladding's outer top edge, so the rafters clear the weatherboards under them)
  const under = (y: number) => WALLPLATE_HI + (4 + POST / 2 + 0.05 - Math.abs(y)) * tan;
  const ridgeZ = under(0);
  // Each side: the slope's unit vectors (up the slope, and its normal, outwards)
  const sides = [-1, 1].map((s) => ({ s, normal: norm([0, s * Math.sin(PITCH), Math.cos(PITCH)]) as V3 }));
  const rafterIds = new Map<string, number[]>();
  const rafter = (x: number, side: (typeof sides)[number], w: number, role: string) => {
    // Its centre line runs half a depth above the underside
    const off = scale(side.normal, RAFTER_D / 2);
    const eave: V3 = add([x, side.s * EAVE_Y, under(EAVE_Y)], off);
    const top: V3 = add([x, -side.s * 0.06, under(0.06)], off);
    const ids = b.member('timber', eave, top, w, RAFTER_D, 3, { role, up: side.normal });
    rafterIds.set(`${x},${side.s}`, ids);
    // Seated on the wall plate (birdsmouth)
    const seat: V3 = [x, side.s * (4 + POST / 4), WALLPLATE_HI + 0.02];
    const near = nearest(b, ids, seat);
    b.weldToAny(near, seat, 0.06, ids);
    return ids;
  };
  const ridge = b.member('timber', [-6 - 0.35, 0, ridgeZ + 0.15], [6 + POST / 2, 0, ridgeZ + 0.15], 0.14, 0.3, 8, { role: 'ridge' });
  // The two sides' rafters meet (and overlap) at the ridge: weld each pair there
  const pairUp = (x: number) => {
    const south = rafterIds.get(`${x},-1`)!;
    const north = rafterIds.get(`${x},1`)!;
    b.weld(south[south.length - 1], north[north.length - 1], [x, 0, ridgeZ + 0.12]);
  };
  for (const x of [-6, -3, 0, 3, 6]) {
    // Tie beam across between the wall plates, king post up to the ridge, struts to the rafters
    const tieIds = b.member('timber', [x, -4 + POST / 2, UPOST_HI + POST / 2], [x, 4 - POST / 2, UPOST_HI + POST / 2], 0.24, POST, 4, { role: 'tie beam' });
    b.member('timber', [x, 0, WALLPLATE_HI], [x, 0, ridgeZ], 0.2, 0.2, 2, { role: 'king post' });
    for (const side of sides) {
      const ids = rafter(x, side, 0.18, 'rafter');
      // Its foot into the tie beam's end
      const footAt: V3 = [x, side.s * 3.8, WALLPLATE_HI - 0.05];
      b.weld(ids[0], nearest(b, tieIds, footAt), footAt);
      // Top: to the ridge and the king post
      const top = ids[ids.length - 1];
      const topAt: V3 = [x, -side.s * 0.05, ridgeZ + 0.05];
      b.weldToAny(top, topAt, 0.1, ids);
      // A strut from the king post's foot to the rafter's middle
      const mid: V3 = add([x, side.s * 2.2, under(2.2)], scale(side.normal, -0.02));
      const foot: V3 = [x, side.s * 0.1, WALLPLATE_HI + 0.25];
      const strut = b.member('timber', foot, mid, 0.14, 0.14, 1, { role: 'strut', up: [1, 0, 0] });
      b.weldToAny(strut[0], foot, 0.05, strut);
      b.weld(strut[0], nearest(b, ids, mid), mid);
    }
    pairUp(x);
  }
  for (const x of [-4.5, -1.5, 1.5, 4.5]) {
    for (const side of sides) {
      const ids = rafter(x, side, 0.12, 'rafter');
      b.weldToAny(ids[ids.length - 1], [x, -side.s * 0.05, ridgeZ + 0.05], 0.1, ids);
    }
    pairUp(x);
  }
  // Tiles: courses of clay tile slabs up each slope, each slab spanning two rafters
  const xs = [-6.35, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6 + POST / 2];
  const rafterXs = [-6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6];
  const run = (EAVE_Y - 0.08) / cos; // along the slope, eave to ridge
  const COURSES = 9;
  const TILE_T = 0.07;
  for (const side of sides) {
    const along = run / COURSES;
    const q: Q4 = frame([1, 0, 0], side.normal);
    for (let c = 0; c < COURSES; c++) {
      // Course c's middle, measured up the slope from the eave
      const t = (c + 0.5) * along;
      const yy = side.s * (EAVE_Y - t * cos);
      const base: V3 = [0, yy, under(Math.abs(yy))];
      const centre = add(base, scale(side.normal, RAFTER_D + TILE_T / 2));
      for (let i = 0; i + 1 < xs.length; i++) {
        const x0 = xs[i] + 0.004;
        const x1 = xs[i + 1] - 0.004;
        const id = b.box('tile', [(x0 + x1) / 2, centre[1], centre[2]], [x1 - x0, along - 0.006, TILE_T], { rot: q, role: 'tile', shade: b.random() });
        // Nailed to every rafter it crosses
        for (const rx of rafterXs) {
          if (rx < x0 - 0.05 || rx > x1 + 0.05) continue;
          const ids = rafterIds.get(`${rx},${side.s}`);
          if (!ids) continue;
          const at: V3 = add([rx, yy, under(Math.abs(yy))], scale(side.normal, RAFTER_D));
          b.weld(id, nearest(b, ids, at), at);
        }
      }
    }
  }
  // Gables: vertical boards filling the triangle over each end tie beam
  for (const x of [-6, 6]) {
    const out = Math.sign(x);
    const n = 30;
    const w = 7.7 / n;
    for (let k = 0; k < n; k++) {
      const y0 = -3.85 + k * w;
      const y1 = y0 + w;
      if (x > 0 && y1 > CHIMNEY_HOLE[0] && y0 < CHIMNEY_HOLE[1]) continue;
      const top = under(Math.max(Math.abs(y0), Math.abs(y1))) - 0.01;
      if (top - WALLPLATE_HI < 0.12) continue;
      const id = b.span('board', [x + out * 0.15, y0 + 0.003, WALLPLATE_HI], [x + out * 0.195, y1 - 0.003, top], { role: 'gable board', shade: 0.45 + b.random() * 0.1 });
      // Nailed to the tie beam's face and the rafter above (its neighbours and the cladding below find it)
      b.weldToAny(id, [x + out * 0.13, (y0 + y1) / 2, WALLPLATE_HI - 0.05], 0.04);
      const yc = (y0 + y1) / 2;
      const side = sides[yc < 0 ? 0 : 1];
      const ids = rafterIds.get(`${x},${side.s}`);
      if (ids) b.weld(id, nearest(b, ids, [x, yc, top]), [x + out * 0.1, yc, top - 0.05]);
    }
  }
}

/** The id among `ids` whose centre is nearest `at`. */
function nearest(b: Builder, ids: number[], at: V3): number {
  let best = ids[0];
  let d = Infinity;
  for (const id of ids) {
    const p = b.pieces[id].pos;
    const e = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
    if (e < d) {
      d = e;
      best = id;
    }
  }
  return best;
}

/** A square brick stack from a stone footing up past the ridge, against the gable at x = `x0`. */
function chimneyStack(b: Builder, x0: number, yc: number): number[] {
  const ids: number[] = [];
  const S = 0.92;
  const T = BRICK_T;
  const x1 = x0 + S;
  const y0 = yc - S / 2;
  const y1 = yc + S / 2;
  b.span('stone', [x0 + 0.06, y0 - 0.1, 0], [x1 + 0.1, y1 + 0.1, PLINTH_TOP], { role: 'footing', shade: b.random() });
  const top = 11.6;
  const courses = Math.round((top - PLINTH_TOP) / COURSE);
  for (let c = 0; c < courses; c++) {
    const z0 = PLINTH_TOP + c * COURSE;
    const z1 = z0 + COURSE;
    const add1 = (min: V3, max: V3) => ids.push(b.span('brick', min, max, { role: 'chimney', shade: b.random() }));
    if (c % 2 === 0) {
      // Long bricks on the south and north faces, short ones between on the east and west
      for (const [ya, yb] of [[y0, y0 + T], [y1 - T, y1]]) {
        add1([x0, ya, z0], [x0 + S / 2, yb, z1]);
        add1([x0 + S / 2, ya, z0], [x1, yb, z1]);
      }
      add1([x0, y0 + T, z0], [x0 + T, y1 - T, z1]);
      add1([x1 - T, y0 + T, z0], [x1, y1 - T, z1]);
    } else {
      for (const [xa, xb] of [[x0, x0 + T], [x1 - T, x1]]) {
        add1([xa, y0, z0], [xb, yc, z1]);
        add1([xa, yc, z0], [xb, y1, z1]);
      }
      add1([x0 + T, y0, z0], [x1 - T, y0 + T, z1]);
      add1([x0 + T, y1 - T, z0], [x1 - T, y1, z1]);
    }
  }
  // A corbelled cap
  const zc = PLINTH_TOP + courses * COURSE;
  ids.push(b.span('stone', [x0 - 0.06, y0 - 0.06, zc], [x1 + 0.06, y1 + 0.06, zc + 0.12], { role: 'cap', shade: 0.3 }));
  return ids;
}

/** A riveted steel tank on a four-legged lattice tower, full of water. */
function waterTower(b: Builder, cx: number, cy: number): { legs: number[]; tank: number[] } {
  const L = 1.45;
  const LEG = 0.22;
  const TOP = 8.2;
  const legs: number[] = [];
  const corners: [number, number][] = [[-L, -L], [L, -L], [L, L], [-L, L]];
  for (const [dx, dy] of corners) {
    b.span('stone', [cx + dx - 0.35, cy + dy - 0.35, 0], [cx + dx + 0.35, cy + dy + 0.35, 0.45], { role: 'footing', shade: b.random() });
    legs.push(...b.member('steel', [cx + dx, cy + dy, 0.45], [cx + dx, cy + dy, TOP], LEG, LEG, 4, { role: 'leg' }));
  }
  // Girts between the legs, and X-braces in each face of each panel
  const levels = [0.45, 3.05, 5.65, TOP];
  for (const z of levels.slice(1, -1)) {
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = corners[i];
      const [bx, by] = corners[(i + 1) % 4];
      const a: V3 = [cx + ax, cy + ay, z];
      const c: V3 = [cx + bx, cy + by, z];
      const inA = lerp3(a, c, LEG / 2 / (2 * L));
      const inC = lerp3(c, a, LEG / 2 / (2 * L));
      b.member('steel', inA, inC, 0.14, 0.14, 1, { role: 'girt' });
    }
  }
  for (let lv = 0; lv + 1 < levels.length; lv++) {
    const z0 = levels[lv] + 0.25;
    const z1 = levels[lv + 1] - 0.25;
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = corners[i];
      const [bx, by] = corners[(i + 1) % 4];
      // Offset outwards so the braces sit on the legs' faces
      const out: V3 = norm([(ax + bx) / 2, (ay + by) / 2, 0]);
      const o = scale(out, LEG / 2 + 0.03);
      const p = (x: number, y: number, z: number) => add([cx + x, cy + y, z], o);
      const d1 = b.member('steel', p(ax, ay, z0), p(bx, by, z1), 0.05, 0.05, 1, { role: 'brace', up: out })[0];
      const d2 = b.member('steel', p(bx, by, z0), p(ax, ay, z1), 0.05, 0.05, 1, { role: 'brace', up: out })[0];
      b.weldToAny(d1, sub(p(ax, ay, z0), o), 0.15);
      b.weldToAny(d1, sub(p(bx, by, z1), o), 0.15);
      b.weldToAny(d2, sub(p(bx, by, z0), o), 0.15);
      b.weldToAny(d2, sub(p(ax, ay, z1), o), 0.15);
      // Riveted where they cross (they overlap there)
      b.weld(d1, d2, p((ax + bx) / 2, (ay + by) / 2, (z0 + z1) / 2));
    }
  }
  // The platform: two main beams on the legs, cross beams on those, a deck
  const tank: number[] = [];
  for (const dy of [-L, L]) b.member('steel', [cx - L - 0.3, cy + dy, TOP + 0.15], [cx + L + 0.3, cy + dy, TOP + 0.15], 0.24, 0.3, 2, { role: 'beam' });
  for (const dx of [-1.2, -0.4, 0.4, 1.2]) b.member('steel', [cx + dx, cy - L - 0.3, TOP + 0.4], [cx + dx, cy + L + 0.3, TOP + 0.4], 0.16, 0.2, 1, { role: 'beam' });
  const deckZ = TOP + 0.5;
  // The tank: a floor plate (heavy: it carries the water), two rings of curved plates, a conical lid
  const R = 1.55;
  const N = 14;
  const H = 1.25;
  const floor = b.box('steel', [cx, cy, deckZ + 0.04], [3.1, 3.1, 0.08], { role: 'tank floor' });
  tank.push(floor);
  // Water: the floor is made heavy rather than adding a body that would rattle about
  b.pieces[floor].density = 22;
  const ring: number[][] = [];
  for (let r = 0; r < 2; r++) {
    const row: number[] = [];
    for (let k = 0; k < N; k++) {
      const a = ((k + (r ? 0.5 : 0)) / N) * Math.PI * 2;
      const w = 2 * R * Math.sin(Math.PI / N) + 0.01;
      const c: V3 = [cx + Math.cos(a) * R, cy + Math.sin(a) * R, deckZ + 0.08 + H * (r + 0.5)];
      const q = frame([-Math.sin(a), Math.cos(a), 0], [0, 0, 1]);
      const id = b.box('steel', c, [w, 0.05, H - 0.004], { rot: q, role: 'tank plate', shade: r });
      row.push(id);
      tank.push(id);
    }
    ring.push(row);
  }
  for (let r = 0; r < 2; r++)
    for (let k = 0; k < N; k++) {
      const a = ((k + 1 + (r ? 0.5 : 0)) / N) * Math.PI * 2 - Math.PI / N;
      // Neighbours in the ring, at their shared edge
      const z = deckZ + 0.08 + H * (r + 0.5);
      b.weld(ring[r][k], ring[r][(k + 1) % N], [cx + Math.cos(a) * R, cy + Math.sin(a) * R, z]);
      if (r === 0) b.weld(ring[0][k], floor, [cx + Math.cos(a - Math.PI / N) * R, cy + Math.sin(a - Math.PI / N) * R, deckZ + 0.08]);
    }
  // Ring to ring: each upper plate over the two below it
  for (let k = 0; k < N; k++) {
    const a = ((k + 0.5) / N) * Math.PI * 2;
    const z = deckZ + 0.08 + H;
    const p: V3 = [cx + Math.cos(a) * R, cy + Math.sin(a) * R, z];
    b.weld(ring[1][k], ring[0][k], p);
    b.weld(ring[1][k], ring[0][(k + 1) % N], p);
  }
  // The floor on the cross beams
  for (const dx of [-1.2, -0.4, 0.4, 1.2]) b.weldToAny(floor, [cx + dx, cy, deckZ], 0.06, [floor]);
  // Lid: stepped square plates turned against each other, an octagon from below, and a finial
  const lidZ = deckZ + 0.08 + 2 * H;
  let below = ring[1];
  let z = lidZ;
  const steps: [number, number][] = [[3.3, 0.08], [2.5, 0.08], [1.6, 0.08], [0.7, 0.1]];
  steps.forEach(([w, t], i) => {
    const q = frame([Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4), 0], [0, 0, 1]);
    const id = b.box('steel', [cx, cy, z + t / 2], [w, w, t], { rot: q, role: 'lid', shade: 2 });
    tank.push(id);
    for (const pid of below) {
      const p = b.pieces[pid].pos;
      const at: V3 = i === 0 ? [p[0], p[1], z] : [cx + (p[0] - cx) * 0.2, cy + (p[1] - cy) * 0.2, z];
      b.weld(id, pid, at);
    }
    below = [id];
    z += t;
  });
  const fin = b.box('steel', [cx, cy, z + 0.2], [0.14, 0.14, 0.4], { role: 'finial', shade: 2, manual: true });
  b.weld(fin, below[0], [cx, cy, z]);
  tank.push(fin);
  return { legs, tank };
}

/** Things lying about the yard: a cart, crates, sacks, a fence (all real bodies). */
function yard(b: Builder): void {
  // Stacked crates by the barn door
  const crate = (x: number, y: number, z: number, s: number) => b.box('board', [x, y, z + s / 2], [s, s, s], { role: 'crate', shade: 0.8 + b.random() * 0.1, manual: true });
  crate(1.2, -5.4, 0, 0.8);
  crate(2.1, -5.3, 0, 0.8);
  crate(1.6, -5.35, 0.8, 0.8);
  crate(-7.8, -6.2, 0, 0.7);
  // Inside: crates of grain stacked against the north wall and by the door
  crate(-4.6, 3.1, 0, 0.8);
  crate(-3.7, 3.15, 0, 0.75);
  crate(-4.2, 3.1, 0.8, 0.7);
  crate(3.8, 3.1, 0, 0.8);
  crate(4.7, 2.9, 0, 0.7);
  crate(1.2, -2.8, 0, 0.7);
  // A post-and-rail fence along the yard's south side: posts in the ground, two rails nailed on
  const n = 8;
  for (let k = 0; k < n; k++) {
    const x = -20 + k * 2.4;
    b.span('timber', [x - 0.07, -12.07, 0], [x + 0.07, -11.93, 1.15], { role: 'fence post', shade: 0.9 });
    if (k + 1 < n) for (const z of [0.42, 0.92]) b.span('board', [x + 0.002, -12.12, z], [x + 2.398, -12.07, z + 0.12], { role: 'fence rail', shade: 0.5 });
  }
}
