// A built structure in three-avbd: one rigid body per piece, one fixed joint per weld.
//
// How strong each weld is comes from the structure itself. The world is built with every weld
// unbreakable and settled off screen (gravity eased on over half a second, then a second to
// stand), and each weld's load is read back. Then the welds are armed in place: a weld holds its
// material's margin times what it carries standing, and never less than the material's floor
// (materials.ts). So a weld carrying a floor holds it with room to spare, and the same weld asked to
// carry twice that because the post beside it was cut gives way: collapse follows the load paths.
//
// Arming happens in the solver's own joint records (three-avbd/advanced: the fracture, yield and
// bend-limit words), so the settled state, its multipliers and penalties, carries straight on. A
// world built with breakable welds from the start breaks most of them while its penalties ramp up.

import type * as THREE from 'three/webgpu';
import { type Body, type Joint, World } from 'three-avbd';
import { J_BREAK_BEND, J_LAM_LIN, J_YIELD, JOINT_FLOATS } from 'three-avbd/advanced';
import { type Builder, conj, overlapDepth, type Piece, qmul, rotate, sub, type V3, type WeldSpec } from './builder.ts';
import { MATS, type WeldKind, type WeldRule, WELDS } from './materials.ts';

/** Scatter new fracture thresholds into the solver's joint records: one (joint slot, value) pair each. */
const STRENGTHS_WGSL = /* wgsl */ `
struct Item { slot: u32, value: f32 }
@group(0) @binding(0) var<storage, read_write> joints: array<vec4f>;
@group(0) @binding(1) var<storage, read> items: array<Item>;
@group(0) @binding(2) var<uniform> count: vec4u;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= count.x) { return; }
  let at = items[id.x].slot * ${JOINT_FLOATS / 4}u + ${J_LAM_LIN / 4}u;
  joints[at] = vec4f(joints[at].xyz, items[id.x].value);
}
`;

export const GRAVITY = 9.81;
/** Solver settings: a step of 1/60 s, 10 iterations (stiff enough for tall welded frames). */
export const DT = 1 / 60;
export const ITERATIONS = 10;
/** The solver's "never" (a threshold that is never reached). */
const BIG = 3e38;
/** Steps to settle before the welds are armed, gravity coming on over the first RAMP. */
const SETTLE = 100;
const RAMP = 36;
/** Steps at which the loads are read while settling (the larger reading is kept). */
const READS = [70, 85, 100];

/** Bodies for every piece, in a world. */
function addBodies(world: World, pieces: Piece[]): (Body | null)[] {
  return pieces.map((p) => {
    const m = MATS[p.mat];
    return world.addBox({
      size: p.size,
      position: p.pos,
      rotation: p.rot,
      density: p.density ?? (m.density || 1),
      friction: m.friction,
      fixed: p.fixed,
    });
  });
}

/** A weld's anchors in each body's frame, and the turn it holds. */
function weldFrame(pieces: Piece[], w: WeldSpec) {
  const A = pieces[w.a];
  const B = pieces[w.b];
  return {
    anchorA: rotate(conj(A.rot), sub(w.at, A.pos)),
    anchorB: rotate(conj(B.rot), sub(w.at, B.pos)),
    rest: qmul(conj(A.rot), B.rot) as [number, number, number, number],
  };
}

export interface StructureOptions {
  renderer: THREE.WebGPURenderer;
  /** Room for bodies beyond the structure's own (shards, cannonballs, debris). */
  spare: number;
  /** Tuning (the lab): scale every margin and floor. */
  marginScale?: number;
  floorScale?: number;
  rules?: Partial<Record<WeldKind, Partial<WeldRule>>>;
  /** Solver iterations a step (default ITERATIONS): more for heavy masonry, whose joints must carry tonnes. */
  iterations?: number;
  /** Steps to settle before the welds are armed (default SETTLE): longer for a structure that takes longer to come to rest. */
  settle?: number;
  /** Progress while settling (0..1). */
  onProgress?: (share: number) => void;
}

export class Structure {
  readonly world: World;
  readonly pieces: Piece[];
  readonly welds: WeldSpec[];
  /** The body of each piece (null once it's gone: a pane shattered). */
  readonly bodies: (Body | null)[];
  /** The joint of each weld (null once broken or cut). */
  readonly joints: (Joint | null)[];
  /** Each weld's standing loads (its pull or push, and its angular force) and its strength (kN). */
  readonly loadLin: Float32Array;
  readonly loadAng: Float32Array;
  readonly strength: Float32Array;
  /** Where a plastic weld gives (kN; Infinity for brittle ones). */
  readonly yieldAt: Float32Array;
  /** Each piece's mass (t). */
  readonly mass: Float32Array;
  /** The welds each piece has. */
  readonly weldsOf: number[][];
  /** Piece by body slot. */
  readonly pieceAt = new Map<number, number>();
  /** Weld by joint. */
  private readonly weldOf = new Map<Joint, number>();
  /** Welds broken so far (by load, a tool, a blast). */
  broken = 0;
  /** How long settling took (ms). */
  settleMs = 0;

  private constructor(world: World, b: Builder, bodies: (Body | null)[], joints: Joint[]) {
    this.world = world;
    this.pieces = b.pieces;
    this.welds = b.welds;
    this.bodies = bodies;
    this.joints = joints;
    this.loadLin = new Float32Array(b.welds.length);
    this.loadAng = new Float32Array(b.welds.length);
    this.strength = new Float32Array(b.welds.length);
    this.yieldAt = new Float32Array(b.welds.length);
    this.mass = new Float32Array(b.pieces.map((p) => p.size[0] * p.size[1] * p.size[2] * (p.density ?? MATS[p.mat].density)));
    this.weldsOf = b.pieces.map(() => []);
    b.welds.forEach((w, i) => {
      this.weldsOf[w.a].push(i);
      this.weldsOf[w.b].push(i);
    });
    bodies.forEach((body, i) => body && this.pieceAt.set(body.index, i));
    joints.forEach((j, i) => this.weldOf.set(j, i));
  }

  /** Build, settle and arm a structure. */
  static async create(b: Builder, o: StructureOptions): Promise<Structure> {
    const t0 = performance.now();
    const world = await World.create({ renderer: o.renderer, maxBodies: b.pieces.length + o.spare, gravity: [0, 0, 0], iterations: o.iterations ?? ITERATIONS, dt: DT });
    // Contact storage for the collapse up front: the standing mill has almost no contacts (welded
    // pairs don't collide), so the solver would otherwise grow it in doublings, each a reallocation
    // and a hitch, while everything comes down at once (and drop contacts while it overflows)
    const solver = world.solver as unknown as { contactCapacity: number; pairCapacity: number; manifoldCapacity: number; allocateContacts: (c: number, p: number, m: number) => void };
    const n = b.pieces.length;
    solver.allocateContacts(Math.max(solver.contactCapacity, n * 40), Math.max(solver.pairCapacity, n * 12), Math.max(solver.manifoldCapacity, n * 8));
    const bodies = addBodies(world, b.pieces);
    const joints = b.welds.map((w) => world.addJoint(bodies[w.a]!, bodies[w.b]!, weldFrame(b.pieces, w)));
    // Pieces built overlapping where they're joined (a rafter's foot in the ridge, braces crossing)
    // would burst apart the moment their weld went: a spring of no strength keeps them from ever
    // colliding with each other (a joint's pair never collides while it holds, and springs hold)
    let ghosts = 0;
    for (const w of b.welds) {
      const A = b.pieces[w.a];
      const B = b.pieces[w.b];
      if (A.fixed || B.fixed || (!A.manual && !B.manual)) continue;
      if (overlapDepth(A, B) > 0.006) {
        world.addSpring(bodies[w.a]!, bodies[w.b]!, { stiffness: 1e-6, rest: 0 });
        ghosts++;
      }
    }
    for (const [a, c] of b.ghosts) world.addSpring(bodies[a]!, bodies[c]!, { stiffness: 1e-6, rest: 0 });
    void ghosts;
    const s = new Structure(world, b, bodies, joints);
    const settle = o.settle ?? SETTLE;
    for (let k = 1; k <= settle; k++) {
      world.gravity = [0, 0, -GRAVITY * Math.min(1, k / RAMP)];
      world.step();
      // (Let the page breathe: a hundred steps or more back to back hold its main thread for seconds,
      // the loader stops moving, and Patch's test counts a hold of 3 s as the game not responding)
      if (k % 6 === 0) await new Promise((r) => setTimeout(r));
      if (READS.includes(k - settle + SETTLE)) {
        await world.readJoints();
        joints.forEach((j, i) => {
          const f = j.force;
          s.loadLin[i] = Math.max(s.loadLin[i], f.linear);
          s.loadAng[i] = Math.max(s.loadAng[i], f.angular);
        });
        o.onProgress?.(k / settle);
      }
    }
    await s.arm(o.marginScale ?? 1, o.floorScale ?? 1, o.rules);
    s.settleMs = performance.now() - t0;
    return s;
  }

  /** Give every weld its strength, in the solver's joint records and on the joints. */
  private async arm(marginScale: number, floorScale: number, overrides?: Partial<Record<WeldKind, Partial<WeldRule>>>): Promise<void> {
    const solver = this.world.solver;
    const data = await solver.readJoints();
    this.welds.forEach((w, i) => {
      const rule = { ...WELDS[w.kind], ...overrides?.[w.kind] };
      const pull = rule.pull;
      const load = pull ? Math.max(this.loadLin[i], this.loadAng[i]) : this.loadAng[i];
      // Floors are in g's of the lighter piece: its weight (kN) for a pull, and for a bend its
      // weight's moment about the weld, as the solver's angular force (over the torque arm)
      const free = [w.a, w.b].filter((k) => !this.pieces[k].fixed);
      const weight = GRAVITY * Math.min(...free.map((k) => this.mass[k]));
      const moment = Math.min(...free.map((k) => GRAVITY * this.mass[k] * Math.max(0.1, Math.hypot(...sub(w.at, this.pieces[k].pos)))));
      const sa = this.pieces[w.a].size;
      const sb = this.pieces[w.b].size;
      const arm = (sa[0] + sb[0]) ** 2 + (sa[1] + sb[1]) ** 2 + (sa[2] + sb[2]) ** 2;
      const bendFloor = moment / arm;
      const floor = rule.floor * floorScale * (pull ? Math.max(weight, bendFloor) : bendFloor);
      const s = Math.max(floor, rule.margin * marginScale * load);
      this.strength[i] = s;
      const j = this.joints[i]!;
      const plastic = rule.yieldMargin !== undefined && rule.bend !== undefined;
      // (A plastic weld yields on its bend alone, whatever it carries in a pull or a push)
      const y = plastic ? Math.min(s * 0.9, Math.max((rule.yieldFloor ?? 0) * floorScale * bendFloor, rule.yieldMargin! * this.loadAng[i])) : BIG;
      this.yieldAt[i] = plastic ? y : Infinity;
      const o = j.slot * JOINT_FLOATS;
      data[o + J_LAM_LIN + 3] = pull ? -s : s;
      data[o + J_YIELD] = y;
      data[o + J_BREAK_BEND] = plastic ? rule.bend! : BIG;
      // The handle's own record of it (what readbacks look at: World.read watches breakable joints)
      Object.assign(j as unknown as Record<string, unknown>, {
        breakForce: s,
        breakOnPull: pull,
        yieldForce: plastic ? y : Infinity,
        breakBend: plastic ? rule.bend! : Infinity,
      });
    });
    const buffer = (solver as unknown as { jointBuffer: GPUBuffer }).jointBuffer;
    this.world.device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, data.byteLength);
  }

  /** Run the steps `seconds` owe. */
  update(seconds: number): number {
    return this.world.update(seconds);
  }

  /** The weld a joint was made for. */
  weldOfJoint(j: Joint): number {
    return this.weldOf.get(j) ?? -1;
  }

  /** A joint seen broken at a readback (World.onBreak). */
  markBroken(j: Joint): number {
    const i = this.weldOf.get(j) ?? -1;
    if (i >= 0 && this.joints[i]) {
      this.joints[i] = null;
      this.broken++;
      this.wake(this.welds[i].a);
      this.wake(this.welds[i].b);
    }
    return i;
  }

  /** Cut a weld now (a tool, a blast). */
  cut(i: number): boolean {
    const j = this.joints[i];
    if (!j) return false;
    j.remove();
    this.joints[i] = null;
    this.broken++;
    this.wake(this.welds[i].a);
    this.wake(this.welds[i].b);
    return true;
  }

  /**
   * Set a piece moving, a few cm/s downwards. The solver starts a body slower than 0.1 m/s from
   * where it was and takes its gravity from how it accelerated last step (three-avbd's adaptive
   * warm start and `startAtRest`): a piece held still by a weld that then lets go can carry on
   * standing still in mid-air, with nothing under it (the floating gable of 0.1.0). The nudge
   * gets it falling, and from then on gravity takes it.
   */
  wake(piece: number): void {
    const b = this.bodies[piece];
    if (!b || this.pieces[piece].fixed) return;
    b.applyImpulse([0, 0, -this.mass[piece] * 0.15]);
  }

  /**
   * Make every standing weld of these kinds `factor` times as strong as it was armed (1 puts them back): written
   * into the solver's joint records, as arming is. A storm uses it (disasters/tornado.ts): the game's nails
   * hold a board against a few g, a real one against the wind on it up to 50 m/s or so.
   */
  brace(kinds: ReadonlySet<WeldKind>, factor: number): void {
    const list: number[] = [];
    this.welds.forEach((w, i) => {
      if (this.joints[i] && kinds.has(w.kind) && this.strength[i] > 0) list.push(i);
    });
    this.setStrengths(list, factor);
  }

  /** Welds held stronger than they were armed (brace), and by how much. */
  private readonly braced = new Map<number, number>();
  private strengthPass: { pipeline: GPUComputePipeline; count: GPUBuffer; items: GPUBuffer | null; group: GPUBindGroup | null; capacity: number } | null = null;

  /**
   * Write these welds' strengths (`factor` times as armed) into the solver's joint records: one upload and one
   * small compute pass for all of them. (A write per weld, two thousand at once, stalled the GPU's command
   * stream for tens of milliseconds, and once for 400.)
   */
  private setStrengths(welds: number[], factor: number): void {
    const device = this.world.device;
    const pass = (this.strengthPass ??= {
      pipeline: device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ label: 'weld strengths', code: STRENGTHS_WGSL }), entryPoint: 'main' } }),
      count: device.createBuffer({ label: 'weld strength count', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      items: null,
      group: null,
      capacity: 0,
    });
    const n = welds.length;
    if (n > pass.capacity || !pass.items) {
      pass.items?.destroy();
      pass.capacity = Math.max(n, 64, 2 * pass.capacity);
      pass.items = device.createBuffer({ label: 'weld strengths', size: pass.capacity * 8, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      pass.group = device.createBindGroup({
        layout: pass.pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: (this.world.solver as unknown as { jointBuffer: GPUBuffer }).jointBuffer } },
          { binding: 1, resource: { buffer: pass.items } },
          { binding: 2, resource: { buffer: pass.count } },
        ],
      });
    }
    const data = new ArrayBuffer(Math.max(n, 1) * 8);
    const slots = new Uint32Array(data);
    const values = new Float32Array(data);
    welds.forEach((i, k) => {
      const v = this.strength[i] * factor;
      slots[2 * k] = this.joints[i]!.slot;
      values[2 * k + 1] = WELDS[this.welds[i].kind].pull ? -v : v;
      if (factor === 1) this.braced.delete(i);
      else this.braced.set(i, factor);
    });
    device.queue.writeBuffer(pass.items!, 0, data);
    device.queue.writeBuffer(pass.count, 0, new Uint32Array([n, 0, 0, 0]));
    const encoder = device.createCommandEncoder({ label: 'weld strengths' });
    const c = encoder.beginComputePass({ label: 'weld strengths' });
    c.setPipeline(pass.pipeline);
    c.setBindGroup(0, pass.group!);
    c.dispatchWorkgroups(Math.max(1, Math.ceil(n / 64)));
    c.end();
    device.queue.submit([encoder.finish()]);
  }

  /** Make the strengths' pass now (with nothing to write), so its first real use doesn't stall a frame. */
  warmBrace(): void {
    this.setStrengths([], 1);
  }

  /**
   * Put braced welds back to the strength they were armed with, each once it carries well under that again
   * (as of the last readback): one still loaded by what the storm did to the frame would snap the moment it
   * was put back. Returns how many are still braced.
   */
  relax(): number {
    const back: number[] = [];
    for (const i of [...this.braced.keys()]) {
      const j = this.joints[i];
      if (!j) {
        this.braced.delete(i);
        continue;
      }
      const f = j.force;
      const load = WELDS[this.welds[i].kind].pull ? Math.max(f.linear, f.angular) : f.angular;
      if (load < 0.5 * this.strength[i]) back.push(i);
    }
    if (back.length) this.setStrengths(back, 1);
    return this.braced.size;
  }

  /** Every weld a piece still has. */
  holding(piece: number): number[] {
    return this.weldsOf[piece].filter((i) => this.joints[i]);
  }

  /** Free a piece from all its welds. */
  release(piece: number): number {
    let n = 0;
    for (const i of this.weldsOf[piece]) if (this.cut(i)) n++;
    return n;
  }

  /** A loose piece joins the structure (an offcut): no welds. Returns its id. */
  addLoose(piece: Piece, body: Body): number {
    const id = this.pieces.length;
    this.pieces.push({ ...piece, id });
    this.bodies.push(body);
    this.weldsOf.push([]);
    const m = new Float32Array(this.mass.length + 1);
    m.set(this.mass);
    m[id] = piece.size[0] * piece.size[1] * piece.size[2] * (piece.density ?? MATS[piece.mat].density);
    (this as { mass: Float32Array }).mass = m;
    this.pieceAt.set(body.index, id);
    return id;
  }

  /** Where a piece is now (as of the last readback), or as built. */
  position(piece: number): V3 {
    const b = this.bodies[piece];
    return b ? (b.position as V3) : this.pieces[piece].pos;
  }

  destroy(): void {
    this.world.destroy();
  }
}
