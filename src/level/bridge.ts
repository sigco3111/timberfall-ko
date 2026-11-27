// The second level: Hollin Beck Bridge, a single-span stone arch over a dry beck.
//
// Built like the real thing so it fails like it:
//   paving and parapets → fill and spandrel walls → the arch ring → the springers → the abutments
//   → the ground.
// The ring is 25 courses of voussoirs from bank to bank, each three or four stones across the
// road, the middle one the keystone course. Every stone is a box (the solver has no wedges), so
// the joints between voussoirs open a few centimetres towards the top: the mortar there is a weld
// ('voussoir', materials.ts), which carries the ring's thrust but hinges open when it's asked to
// bend. What's over the opening stands on the ring in columns and doesn't span (see the end of
// buildBridge), so the ring really carries it. Nothing but the ground is fixed.
// Take the keystone course out and each half of the ring is left hanging off its springers: its
// beds hinge open and the span folds into the beck. Take the ring's foot out on one side and
// that side drops first.
//
// z up, metres. The road runs along x, the beck along y. The banks' tops are at z = 0.

import { Builder, type Piece, type V3, frame, overlapDepth } from '../physics/builder.ts';

/** Half the bridge's width, at the spandrel walls' faces. */
const HALF_W = 1.8;
/** The ring's stones stand this proud of the walls over them. */
const PROUD = 0.03;
/** The arch: a segment of a circle, its clear span and rise, and the ring's depth. */
const SPAN = 10;
const RISE = 3;
const RING = 0.55;
const RI = (SPAN * SPAN) / 4 / (2 * RISE) + RISE / 2;
const RO = RI + RING;
/** The top of the ring at the crown, and the circle's centre under it. */
const CROWN = -0.25;
const ZC = CROWN - RO;
/** Half the angle the ring turns through. */
const PHI = Math.asin(SPAN / 2 / RI);
/** Voussoir courses round the ring (odd: the middle one is the keystone course). */
const COURSES = 25;
/** Where the ring starts: the inside and outside of the springers' beds. */
const SPRING_IN = ZC + RI * Math.cos(PHI);
const SPRING_OUT = ZC + RO * Math.cos(PHI);
/** Masonry courses (m), and the bigger ones the abutments stand on. */
const COURSE = 0.3;
const BASE = 0.6;
/** How long the fill's stones are (m). */
const FILL = 1.0;
/** The joint between one block and the next (m): wider than the solver's contact margin (1 cm). */
const JOINT = 0.014;
/** The beck's bed, the foot of its banks and where they reach the top (|x|). */
const BED = -5.7;
const FOOT = 4.6;
const END = 10;
/** The road. */
const ROAD = 0.2;
const WALL_T = 0.3;

/** Where things are, for the game. */
export const BRIDGE = {
  /** Down in the beck, south of the bridge, facing its arch. */
  spawn: [-2.5, -17, 0] as V3,
  spawnYaw: 1.42,
  centre: [0, 0, -2] as V3,
  /** The title's camera: where it stands in the beck, how far it drifts to either side, and what it looks at. */
  title: { from: [2, -19, -3.7] as V3, sway: 2.5, at: [-3.4, 0, -1.9] as V3 },
};

/**
 * The share of the span down in the beck for one, two and three stars, set from stepped runs of
 * the level (scripts/bridge.mjs). Its haunches stay on the abutments whatever is done, so nothing
 * reaches 100%:
 *   the ring cut at the crown (three keystones shot out, or charges on the road)   59 to 62%
 *   the ring cut at a haunch (a charge under it, a quarter of the way along)       63%
 *   the ring cut at its foot (charges under a springing)                          77 to 79%
 *   one or two keystones, a charge on a parapet or at the ring's edge              under 13%
 * So two stars are for cutting the ring anywhere, and three for cutting it at its foot.
 */
export const BRIDGE_STARS: [number, number, number] = [0.35, 0.55, 0.72];
/**
 * The third star is also for doing it cleanly: no more than this many charges and cannonballs
 * used, together. One charge in the middle of the ring's foot is enough, so a careful job is one
 * or two shots, and a span brought down by trying everything doesn't get the third star.
 */
export const BRIDGE_CLEAN = 2;

/**
 * What the tools do to stone, on this level only (tools.ts reads it, and it is null on the mill).
 * The mill's tools ring off stone or shake it out of its mortar, and a stone only parted from its
 * mortar goes on bearing where it sits: nothing would bring a stone bridge down. So here a stone
 * breaks up (Site.crumble) when it is within `charge` m of a charge, or when a cannonball going
 * faster than `speed` m/s hits it and it weighs under `ball` t. It is a rule of the game, as
 * charges splintering timber is on the mill, not fracture: keep it to this level.
 */
export const BRIDGE_STONE = { charge: 0.7, ball: 1.6, speed: 25 };

/**
 * How the solver runs this level. Masonry is heavy: the ring's beds carry tens of tonnes each, and
 * at the mill's 10 iterations they give enough for the crown to sag a hand's width. And the span
 * takes longer to come to rest than a timber frame, so its welds are armed later.
 */
export const BRIDGE_PHYSICS = { iterations: 24, settle: 480 };

export interface Bridge {
  builder: Builder;
  /** The keystone course, the two springer courses (west, east) and the ring. */
  keystones: number[];
  springers: [number[], number[]];
  ring: number[];
}

/** Ground height on this level (m): the mill's rolling country, with the beck cut through it. */
export function bridgeTerrain(x: number, y: number): number {
  const d = Math.hypot(x, y);
  const k = Math.min(1, Math.max(0, (d - 45) / 60));
  const ease = k * k * (3 - 2 * k);
  const h = Math.sin(x * 0.021 + 1.3) * 6 + Math.cos(y * 0.027 - 0.4) * 5 + Math.sin((x + y) * 0.05) * 2.2 + Math.max(0, d - 120) * 0.12;
  // The beck runs straight past the bridge and wanders beyond it
  const far = Math.max(0, Math.abs(y) - 30);
  const a = Math.abs(x - Math.sin(far * 0.045) * Math.min(14, far * 0.4));
  const t = Math.min(1, Math.max(0, (a - FOOT) / (END - FOOT)));
  return ease * (h + 4.5) + BED * (1 - t);
}
/** Where the ground's slope changes across the beck (|x|), for the ground's mesh to follow. */
export const BRIDGE_KINKS = [FOOT, END];

/** Half the ring's opening at height z: how far out its top face is (0 above the crown). */
function extrados(z: number): number {
  const dz = z - ZC;
  return dz >= RO ? 0 : Math.sqrt(RO * RO - dz * dz);
}

/** What a stone from x0 to x1, its bed at z0, belongs to: the span (over the opening, carried by the ring) or an abutment. */
function groupOf(x0: number, x1: number, z0: number): string {
  return Math.max(Math.abs(x0), Math.abs(x1)) < SPAN / 2 + 0.45 && z0 > SPRING_OUT - 0.02 ? 'span' : 'abutment';
}

/** How near the middle a masonry course from z0 to z1 comes (|x|): up to the ring, or the abutment's face. */
function reach(z0: number, z1: number): number {
  if (z0 < SPRING_IN) return SPAN / 2;
  return extrados(Math.max(z1, SPRING_OUT));
}

export function buildBridge(seed = 23): Bridge {
  const b = new Builder(seed);
  const r = b.random;

  // ---- The ground: the beck's bed (the abutments stand on it), the banks' tops behind them, and
  // the banks' slopes either side of the bridge
  b.group = 'ground';
  b.box('ground', [0, 0, BED - 1], [2 * END, 160, 2], { fixed: true, role: 'ground' });
  for (const s of [-1, 1]) {
    b.box('ground', [s * (END + 0.004 + 35), 0, -4], [70, 160, 8], { fixed: true, role: 'ground' });
    const run = END - FOOT;
    const L = Math.hypot(run, -BED);
    const dir: V3 = [(s * run) / L, 0, -BED / L];
    const up: V3 = [(-s * -BED) / L, 0, run / L];
    const T = 1.4;
    for (const side of [-1, 1]) {
      const y = side * (HALF_W + 0.09 + 39);
      b.box('ground', [s * (FOOT + run / 2) - (up[0] * T) / 2, y, BED / 2 - (up[2] * T) / 2], [L, 78, T], { fixed: true, role: 'ground', rot: frame(dir, up) });
    }
    // Under the arch the bank's foot runs on up to the abutment's face, as the ground is drawn: a
    // thin wedge of it, stopping just short of the masonry (the bed is under it)
    const lip = SPAN / 2 - 0.05 - FOOT;
    const k = lip / run;
    const thin = 0.05;
    b.box('ground', [s * (FOOT + lip / 2) - (up[0] * thin) / 2, 0, BED + (-BED * k) / 2 - (up[2] * thin) / 2], [L * k, 2 * (HALF_W + 0.09), thin], { fixed: true, role: 'ground', rot: frame(dir, up) });
  }

  // ---- The ring
  b.group = 'span';
  const step = (2 * PHI) / COURSES;
  // (A box's inner corners just short of its neighbours': no overlap for the solver to push apart)
  const width = 2 * RI * Math.tan(step / 2) - 0.001;
  const rm = RI + RING / 2;
  const ring: number[][] = [];
  const mid = (COURSES - 1) / 2;
  for (let k = 0; k < COURSES; k++) {
    const a = -PHI + (k + 0.5) * step;
    const key = k === mid;
    const tangent: V3 = [Math.cos(a), 0, -Math.sin(a)];
    const radial: V3 = [Math.sin(a), 0, Math.cos(a)];
    const rot = frame(tangent, radial);
    // Across the road: three stones, or four with halves at the faces, course about (so the joints break)
    const cuts = k % 2 === mid % 2 ? [-HALF_W, -0.6, 0.6, HALF_W] : [-HALF_W, -1.2, 0, 1.2, HALF_W];
    const proud = key ? PROUD * 2 : PROUD;
    const depth = key ? RING + 0.1 : RING;
    const rc = RI + depth / 2;
    const ids: number[] = [];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const y0 = cuts[i] - (i === 0 ? proud : 0);
      const y1 = cuts[i + 1] + (i + 2 === cuts.length ? proud : 0);
      ids.push(b.box('stone', [rc * radial[0], (y0 + y1) / 2, ZC + rc * radial[2]], [width, y1 - y0, depth], { rot, role: key ? 'keystone' : 'voussoir', shade: 0.3 + r() * 0.2 }));
    }
    ring.push(ids);
    // Side by side in a course
    for (let i = 0; i + 1 < ids.length; i++) b.weld(ids[i], ids[i + 1], [rm * radial[0], cuts[i + 1], ZC + rm * radial[2]]);
    // To the course before, wherever two stones share a bed
    if (k > 0) {
      const bed = -PHI + k * step;
      for (const p of ring[k - 1])
        for (const q of ids) {
          const P = b.pieces[p];
          const Q = b.pieces[q];
          const lo = Math.max(P.pos[1] - P.size[1] / 2, Q.pos[1] - Q.size[1] / 2);
          const hi = Math.min(P.pos[1] + P.size[1] / 2, Q.pos[1] + Q.size[1] / 2);
          if (hi - lo > 0.05) b.weld(p, q, [rm * Math.sin(bed), (lo + hi) / 2, ZC + rm * Math.cos(bed)], 'voussoir');
        }
    }
  }

  // ---- The masonry round it: face walls either side, the fill between them, in courses.
  // Each course runs in from the bank to the ring (or the abutment's face, below the springing) and
  // a little way into it, so no gap shows against the ring's curve; the ring covers the overlap.
  const coursed = (z0: number, z1: number, n: number, whole: number, y0: number, y1: number, role: string, shade: number) => {
    const reachIn = reach(z0, z1);
    const phase = (n % 2) * (whole / 2);
    const run = (x0: number, x1: number, len = whole) => {
      if (x1 - x0 < 0.15) return;
      // (Inside an abutment the fill is never seen: twice the length, half the pieces)
      const edge = SPAN / 2 + 1.0;
      if (role !== 'spandrel' && len === FILL && Math.max(Math.abs(x0), Math.abs(x1)) > edge + 0.3) {
        if (x0 < -edge) {
          run(x0, Math.min(x1, -edge), 2 * FILL);
          if (x1 > -edge) run(-edge, x1);
        } else if (x1 > edge) {
          if (x0 < edge) run(x0, edge);
          run(Math.max(x0, edge), x1, 2 * FILL);
        }
        return;
      }
      const cuts = [x0];
      for (let c = Math.ceil((x0 - phase) / len) * len + phase; c < x1 - 0.22; c += len) if (c > x0 + 0.22) cuts.push(c);
      cuts.push(x1);
      for (let i = 0; i + 1 < cuts.length; i++) {
        b.span('stone', [cuts[i], y0, z0], [cuts[i + 1], y1, z1], { role, group: groupOf(cuts[i], cuts[i + 1], z0), shade: shade + r() * 0.2 });
      }
    };
    if (reachIn <= 0) run(-END, END);
    else {
      run(-END, -reachIn);
      run(reachIn, END);
    }
  };
  const levels: [number, number][] = [];
  for (let z = BED; z < SPRING_IN - BASE + 1e-6; z += BASE) levels.push([z, z + BASE]);
  for (let z = levels[levels.length - 1][1]; z < -1e-6; z += COURSE) levels.push([z, Math.min(0, z + COURSE)]);
  levels.forEach(([z0, z1], n) => {
    const big = z1 - z0 > COURSE + 0.01;
    for (const s of [-1, 1]) coursed(z0, z1, n, big ? 1.2 : 1.0, s > 0 ? HALF_W - WALL_T : -HALF_W, s > 0 ? HALF_W : -HALF_W + WALL_T, z1 > SPRING_IN ? 'spandrel' : 'abutment', 0.5);
    // The fill: rougher stone, two across, stacked in columns (not bonded along the road: fill is
    // packed in, it doesn't span)
    for (const [y0, y1] of [[-HALF_W + WALL_T, 0], [0, HALF_W - WALL_T]]) coursed(z0, z1, 0, FILL, y0, y1, z1 > SPRING_IN ? 'fill' : 'abutment', 0.75);
  });

  // ---- The road: paving between the walls, a string course under the parapets, the parapets, their coping
  for (let row = 0; row < 3; row++) {
    const y0 = -HALF_W + WALL_T + row;
    const phase = (row % 2) * 0.5;
    for (let x = -END - phase; x < END - 1e-6; x += 1) {
      const x0 = Math.max(-END, x);
      const x1 = Math.min(END, x + 1);
      if (x1 - x0 < 0.2) continue;
      b.span('stone', [x0, y0, 0], [x1, y0 + 1, ROAD], { role: 'paving', group: groupOf(x0, x1, 0), shade: 0.55 + r() * 0.25 });
    }
  }
  for (const s of [-1, 1]) {
    const wall = (z0: number, z1: number, n: number, len: number, out: number, inn: number, role: string, shade: number) => {
      const phase = (n % 2) * (len / 2);
      const cuts = [-END];
      for (let c = Math.ceil((-END - phase) / len) * len + phase; c < END - 0.22; c += len) if (c > -END + 0.22) cuts.push(c);
      cuts.push(END);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const ya = s * (HALF_W - WALL_T - inn);
        const yb = s * (HALF_W + out);
        b.span('stone', [cuts[i], ya, z0], [cuts[i + 1], yb, z1], { role, group: groupOf(cuts[i], cuts[i + 1], z0), shade: shade + r() * 0.2 });
      }
    };
    wall(0, ROAD, 0, 1.25, 0.06, 0, 'string course', 0.3);
    for (let c = 0; c < 3; c++) wall(ROAD + c * 0.25, ROAD + (c + 1) * 0.25, c + 1, 1.0, 0, 0, 'parapet', 0.5);
    wall(ROAD + 0.75, ROAD + 0.87, 1, 1.25, 0.06, 0.06, 'coping', 0.3);
  }

  // ---- The ring into the masonry: mortar wherever a ring stone is bedded in a block
  const blocks = b.pieces.filter((p) => !p.fixed && p.rot[3] === 1);
  const stones = ring.flat();
  for (const id of stones) {
    const v = b.pieces[id];
    const R = Math.hypot(...v.size) / 2;
    for (const p of blocks) {
      if (Math.abs(p.pos[0] - v.pos[0]) > R + p.size[0] / 2 || Math.abs(p.pos[2] - v.pos[2]) > R + p.size[2] / 2 || Math.abs(p.pos[1] - v.pos[1]) > R + p.size[1] / 2) continue;
      if (overlapDepth(v, p) < 0.004) continue;
      // Where: halfway from the ring stone's middle to the nearest of the block
      const near = v.pos.map((c, i) => Math.max(p.pos[i] - p.size[i] / 2, Math.min(p.pos[i] + p.size[i] / 2, c))) as V3;
      b.weld(id, p.id, [(v.pos[0] + near[0]) / 2, (v.pos[1] + near[1]) / 2, (v.pos[2] + near[2]) / 2]);
    }
  }

  // Over the opening nothing spans but the ring. Every stone up there is bedded on one stone under
  // it (the ring stone it sits in, or the stone it mostly lies on) and tied to the stones beside it
  // that stand on the same ring course; end to end along the road its joints are dry and a joint's
  // width open (as every joint is, below). So the walls, the fill and the road are columns standing on the ring, not a beam
  // across the opening or a flat arch wedged over it: their weight goes down onto the ring, and the
  // ring carries it to the abutments as thrust. (The abutments are solid.)
  const course = new Map<number, number>();
  ring.forEach((ids, k) => ids.forEach((id) => course.set(id, k)));
  const carried = (p: Piece) => p.group === 'span' && !course.has(p.id);
  b.autoWeld();
  const lap = (P: Piece, Q: Piece, i: number) => Math.min(P.pos[i] + P.size[i] / 2, Q.pos[i] + Q.size[i] / 2) - Math.max(P.pos[i] - P.size[i] / 2, Q.pos[i] - Q.size[i] / 2);
  const bed = new Map<number, number>();
  const bedScore = new Map<number, number>();
  b.welds.forEach((w, i) => {
    const A = b.pieces[w.a];
    const B = b.pieces[w.b];
    for (const [P, Q] of [[A, B], [B, A]]) {
      if (!carried(P) || Q.fixed) continue;
      let score = -1;
      if (course.has(Q.id)) score = 10 + overlapDepth(P, Q);
      else if (Math.abs(P.pos[2] - P.size[2] / 2 - (Q.pos[2] + Q.size[2] / 2)) < 0.02) score = lap(P, Q, 0) * lap(P, Q, 1) - Math.abs(Q.pos[0]) * 1e-4;
      if (score > (bedScore.get(P.id) ?? 0)) {
        bedScore.set(P.id, score);
        bed.set(P.id, i);
      }
    }
  });
  /** What a stone stands on in the end: a ring course, or an abutment. */
  const rootOf = (id: number): string => {
    let p = id;
    for (let n = 0; n < 80; n++) {
      if (course.has(p)) return `ring ${course.get(p)}`;
      if (!carried(b.pieces[p])) return `abutment ${Math.sign(b.pieces[p].pos[0])}`;
      const i = bed.get(p);
      if (i === undefined) return `nothing ${p}`;
      p = b.welds[i].a === p ? b.welds[i].b : b.welds[i].a;
    }
    return 'nothing';
  };
  const root = new Map<number, string>();
  for (const p of b.pieces) if (!p.fixed) root.set(p.id, rootOf(p.id));
  const kept = b.welds.filter((w, i) => {
    const A = b.pieces[w.a];
    const B = b.pieces[w.b];
    if (A.fixed || B.fixed || (!carried(A) && !carried(B))) return true;
    if (bed.get(A.id) === i || bed.get(B.id) === i) return true;
    const beside = Math.abs(Math.abs(A.pos[1] - B.pos[1]) - (A.size[1] + B.size[1]) / 2) < 0.02 && lap(A, B, 2) > 0.05;
    if (beside && root.get(A.id) === root.get(B.id)) return true;
    // (Stones built into each other that no longer hold each other must still never collide)
    if (overlapDepth(A, B) > 0.004) b.ghosts.push([w.a, w.b]);
    return false;
  });
  b.welds.length = 0;
  b.welds.push(...kept);
  // Every block is drawn back from its neighbours by half a joint all round, now that the mortar
  // is in. The solver makes a contact of any two pieces within a centimetre: a thousand blocks laid
  // face to face, edge to edge and corner to corner are five thousand contacts standing still, and
  // six times the solver's work. With an open joint between them, blocks that are bedded together
  // hold by their welds and the rest don't touch until something moves.
  for (const p of b.pieces) if (!p.fixed && p.rot[3] === 1) for (let i = 0; i < 3; i++) p.size[i] -= JOINT;
  return { builder: b, keystones: ring[mid], springers: [ring[0], ring[COURSES - 1]], ring: stones };
}

/** For the tests: where the ring's stones are. */
export function ringInfo(pieces: Piece[]): { keystones: V3[]; crownUnder: number; springing: number; span: number } {
  return { keystones: pieces.filter((p) => p.role === 'keystone').map((p) => p.pos), crownUnder: ZC + RI, springing: SPRING_IN, span: SPAN };
}
