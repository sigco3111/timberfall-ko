// The site at run time: the structure's bodies and welds, how they're drawn, and what happens to
// them: welds breaking, panes shattering into shards, pieces hitting the ground. It reads the
// solver back every few steps and turns what it sees into sound, dust and the score.

import * as THREE from 'three/webgpu';
import { type Body, BodyMesh, type Joint } from 'three-avbd';
import { type Bridge, BRIDGE_PHYSICS, buildBridge } from '../level/bridge.ts';
import { LEVEL } from '../level/level.ts';
import { buildMill, type Mill } from '../level/mill.ts';
import type { Piece, V3 } from '../physics/builder.ts';
import { type Mat, MATS } from '../physics/materials.ts';
import { Structure } from '../physics/structure.ts';
import { type MatLook, Paint, PieceData, PieceMesh, type TextureSet, loadSet } from '../render/pieces.ts';
import { terrainHeight, type View } from '../render/view.ts';
import { laps } from '../dev/laps.ts';

/** Bodies beyond the structure's: shards, offcuts, cannonballs. */
const SPARE = 1400;
/** Steps between readbacks of every piece (poses for the player, the tools, the score, the sound). */
export const READBACK_EVERY = 3;
/** Shards are cleared this long after a pane breaks (s): they're small and many. */
const SHARD_LIFE = 7;
/** Impacts given a sound and a puff per readback, at most (the hardest ones). */
const IMPACTS_HEARD = 12;

export interface SiteEvents {
  /** A weld broke under load (not cut by a tool): where, and the two pieces' materials. */
  onWeld?: (at: V3, a: Mat, b: Mat, strength: number) => void;
  /** A piece lost speed suddenly (it hit something): where, how fast it was going (m/s), its material and mass (t). */
  onImpact?: (at: V3, dv: number, mat: Mat, mass: number, piece: number) => void;
  /** A pane went. */
  onShatter?: (at: V3, size: number) => void;
  /** Timber or steel bending under load (a plastic weld gave this much since the last look, rad). */
  onStrain?: (at: V3, amount: number) => void;
}

const LOOKS: Partial<Record<Mat | 'shard' | 'ball', Omit<MatLook, 'set'> & { set?: string }>> = {
  timber: { set: 'rough_wood', scale: 1.6, bevel: 0.022, tint: new THREE.Color(1.08, 0.86, 0.66), rough: 0.85, metal: 0, grain: true },
  board: { set: 'fine_grained_wood', scale: 1.1, bevel: 0.008, tint: new THREE.Color(1.25, 1.12, 0.98), rough: 0.8, metal: 0, grain: true },
  brick: { set: 'rough_concrete', scale: 0.9, bevel: 0.018, tint: new THREE.Color(1, 1, 1), rough: 0.88, metal: 0, grain: false },
  stone: { set: 'rock_surface', scale: 1.5, bevel: 0.03, tint: new THREE.Color(1.15, 1.05, 0.92), rough: 0.9, metal: 0, grain: false },
  tile: { set: 'clay_roof_tiles_02', scale: 1.25, bevel: 0.012, tint: new THREE.Color(1.05, 0.92, 0.85), rough: 0.75, metal: 0, grain: false },
  steel: { set: 'rusty_metal_sheet', scale: 1.2, bevel: 0.01, tint: new THREE.Color(1, 1, 1), rough: 0.6, metal: 0.55, grain: true },
  plaster: { set: 'rough_concrete', scale: 1.2, bevel: 0.01, tint: new THREE.Color(1.1, 1.08, 1.02), rough: 0.9, metal: 0, grain: false },
};

/** What paint a piece gets, by its role. */
function paintOf(p: Piece): number {
  switch (p.role) {
    case 'weatherboard':
    case 'gable board':
      return Paint.Tar;
    case 'door':
    case 'ledge':
      return Paint.Oxblood;
    case 'mullion':
    case 'glazing bar':
      return Paint.Cream;
    case 'tank plate':
    case 'lid':
    case 'finial':
    case 'tank floor':
      return Paint.Teal;
    case 'leg':
    case 'girt':
    case 'brace':
    case 'beam':
      return p.mat === 'steel' ? Paint.Charcoal : Paint.None;
    // The bridge's stone: the ring and the copings dressed pale, the fill dark, the rest plain
    case 'voussoir':
    case 'keystone':
    case 'coping':
    case 'string course':
      return Paint.Pale;
    case 'fill':
      return Paint.Charcoal;
    case 'spandrel':
    case 'abutment':
    case 'parapet':
    case 'paving':
      return Paint.Stone;
    default:
      return Paint.None;
  }
}

export class Site {
  readonly mill: Mill;
  /** The bridge, on its level (the mill's lists are empty there). */
  readonly bridge: Bridge | null;
  readonly s: Structure;
  readonly data: PieceData;
  private readonly meshes = new Map<string, PieceMesh>();
  private readonly glass: THREE.Mesh;
  /** Each piece's speed at the last readback (m/s), to see impacts. */
  private speeds: Float32Array;
  /** Shards and their deaths (s). */
  private readonly shards: { body: Body; until: number }[] = [];
  private readonly balls: { body: Body; until: number }[] = [];
  private shardMesh!: PieceMesh;
  private ballMesh!: BodyMesh;
  private clock = 0;
  events: SiteEvents = {};
  /** Readbacks seen. */
  reads = 0;
  /** Each piece's state for the score: 0 standing, 1 down (moved or gone). */
  readonly down: Uint8Array;
  /** Totals by group (worth-weighted volume) and what's down of it. */
  private readonly worth: Float32Array;
  private readonly groupTotal = new Map<string, number>();
  /** Pieces moving at the last readback, and where (for the rubble loop). */
  moving = 0;
  movingAt: V3 | null = null;
  /** Kinetic energy of everything at the last readback (for a collapse's rumble). */
  energy = 0;
  /** Nothing may fly faster than this (m/s): a collapse's pieces never do; debris in a tornado is allowed more. */
  speedLimit = 40;

  private constructor(mill: Mill, s: Structure, data: PieceData, glass: THREE.Mesh, bridge: Bridge | null) {
    this.mill = mill;
    this.bridge = bridge;
    this.s = s;
    this.data = data;
    this.glass = glass;
    this.speeds = new Float32Array(s.pieces.length);
    this.bends = new Float32Array(s.welds.length);
    this.down = new Uint8Array(s.pieces.length);
    // Foundations don't count (the plinth and the footings stay, as on a real site)
    const FOUNDATION = new Set(['plinth', 'pad', 'footing']);
    this.worth = new Float32Array(s.pieces.map((p) => (FOUNDATION.has(p.role) ? 0 : p.size[0] * p.size[1] * p.size[2] * MATS[p.mat].worth)));
    s.pieces.forEach((p, i) => this.groupTotal.set(p.group, (this.groupTotal.get(p.group) ?? 0) + this.worth[i]));
  }

  static async create(view: View, onProgress: (share: number) => void): Promise<Site> {
    const bridge = LEVEL === 'bridge' ? buildBridge() : null;
    const mill: Mill = bridge ? { builder: bridge.builder, groundPosts: [], towerLegs: [], tank: [], chimney: [] } : buildMill();
    const sets = new Map<string, TextureSet>();
    await Promise.all(
      [...new Set(Object.values(LOOKS).map((l) => l?.set).filter((x): x is string => !!x))].map((name) =>
        loadSet(name).then((t) => sets.set(name, t)).catch((e) => console.warn('texture', name, e)),
      ),
    );
    onProgress(0.2);
    const s = await Structure.create(mill.builder, { renderer: view.renderer, spare: SPARE, ...(bridge ? BRIDGE_PHYSICS : {}), onProgress: (k) => onProgress(0.2 + 0.7 * k) });
    const data = new PieceData(s.world.maxBodies);
    s.pieces.forEach((p, i) => s.bodies[i] && data.set(s.bodies[i]!, p, paintOf(p)));
    // Glass: its own material, see-through and reflective (drawn from the same buffer)
    const glass = glassMesh(s);
    const site = new Site(mill, s, data, glass, bridge);
    for (const [mat, look] of Object.entries(LOOKS)) {
      if (!look) continue;
      const m = new PieceMesh(s.world, data, { ...look, set: look.set ? (sets.get(look.set) ?? null) : null } as MatLook, mat as Mat);
      m.setBodies(s.pieces.map((p, i) => (p.mat === mat ? s.bodies[i] : null)).filter((b): b is Body => !!b));
      site.meshes.set(mat, m);
      view.scene.add(m);
    }
    site.shardMesh = new PieceMesh(s.world, data, { set: null, scale: 1, bevel: 0.002, tint: new THREE.Color(0.75, 0.85, 0.85), rough: 0.1, metal: 0.2, grain: false }, 'shard', 1);
    site.shardMesh.castShadow = false;
    view.scene.add(site.shardMesh);
    // Cannonballs: real spheres (sphere colliders, drawn as spheres)
    site.ballMesh = new BodyMesh(s.world, { bodies: 'sphere', geometry: new THREE.IcosahedronGeometry(0.5, 5), material: new THREE.MeshStandardNodeMaterial({ color: 0x1c1c1f, roughness: 0.32, metalness: 0.85 }) });
    site.ballMesh.castShadow = site.ballMesh.receiveShadow = true;
    view.scene.add(site.ballMesh);
    (glass as { setList?: (b: Body[]) => void }).setList?.(s.pieces.map((p, i) => (p.mat === 'glass' ? s.bodies[i] : null)).filter((b): b is Body => !!b));
    view.scene.add(glass);
    const all = s.bodies.filter((b): b is Body => !!b && !b.fixed);
    s.world.track(null);
    void all;
    s.world.readbackEvery = READBACK_EVERY;
    s.world.onBreak((j) => site.broke(j));
    onProgress(1);
    return site;
  }

  get world() {
    return this.s.world;
  }

  private watching: Promise<void> | null = null;

  /** Steps the physics (fixed steps owed by `dt`). */
  update(dt: number): number {
    this.clock += dt;
    const n = this.s.update(dt);
    // When a readback the world started lands, look at what it brought
    const reading = (this.s.world as unknown as { reading: Promise<void> | null }).reading;
    if (reading && reading !== this.watching) {
      this.watching = reading;
      void reading.then(() => this.readback());
    }
    // Clear old shards and spent cannonballs
    for (const list of [this.shards, this.balls])
      for (let k = list.length - 1; k >= 0; k--)
        if (list[k].until < this.clock) {
          list[k].body.remove();
          list.splice(k, 1);
          if (list === this.shards) this.shardMesh.drop();
        }
    return n;
  }

  /** After a readback: impacts, motion, the score. Call when `world.stepCount` passed a readback. */
  readback(): void {
    const lapFrom = performance.now();
    this.reads++;
    const s = this.s;
    let moving = 0;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    let energy = 0;
    /** Pieces that lost a lot of speed since the last look (piece, how much), to be heard below. */
    const impacts: number[] = [];
    for (let i = 0; i < s.pieces.length; i++) {
      const b = s.bodies[i];
      const p = s.pieces[i];
      if (p.fixed) continue;
      if (!b) {
        if (!this.down[i]) this.down[i] = 1;
        continue;
      }
      const v = b.velocity;
      const speed = Math.hypot(v[0], v[1], v[2]);
      // Safety: nothing in a collapse flies faster than this, and nothing leaves the valley
      const at = b.position;
      if (Math.abs(at[0]) > 300 || Math.abs(at[1]) > 300 || at[2] > 150 || at[2] < -20 || !Number.isFinite(at[0])) {
        s.release(i);
        b.remove();
        s.bodies[i] = null;
        this.meshes.get(p.mat)?.drop();
        this.down[i] = 1;
        continue;
      }
      // (Slowed by an impulse: Body.set would also put it back where the last readback saw it, every
      // time, and a body put back every readback hangs in the air holding whatever is welded to it)
      if (speed > this.speedLimit) {
        const k = s.mass[i] * (1 - (this.speedLimit * 0.625) / speed);
        b.applyImpulse([-v[0] * k, -v[1] * k, -v[2] * k]);
      }
      const before = this.speeds[i];
      this.speeds[i] = speed;
      if (speed > 1.2) {
        moving++;
        const pos = b.position;
        cx += pos[0];
        cy += pos[1];
        cz += pos[2];
      }
      energy += 0.5 * s.mass[i] * speed * speed;
      // An impact: lost a lot of speed since the last look
      const dv = before - speed;
      if (dv > 2.2 && before > 2.5) impacts.push(i, dv);
      if (!this.down[i]) {
        const pos = b.position;
        const moved = Math.hypot(pos[0] - p.pos[0], pos[1] - p.pos[1], pos[2] - p.pos[2]);
        const r = b.rotation;
        // Turned more than 25° from how it was built (q·q0⁻¹'s w)
        const q0 = p.rot;
        const w = Math.abs(r[3] * q0[3] + r[0] * q0[0] + r[1] * q0[1] + r[2] * q0[2]);
        // Down: dropped well below where it was built, or knocked out of place low down (rubble)
        const dropped = p.pos[2] - pos[2];
        if (dropped > 1.2 || ((moved > 0.6 || w < 0.95) && pos[2] < 1.6)) this.down[i] = 1;
      }
    }
    // What hit something, heard and seen: the hardest hits of this look only. A storm lands hundreds of
    // pieces in one readback, and a sound and a puff for each took 20 to 90 ms; past a couple of dozen
    // nobody could tell them apart anyway (the sounds' own voice caps cut most of them off at once)
    if (impacts.length) {
      const t = performance.now();
      let order = Array.from({ length: impacts.length / 2 }, (_, k) => k);
      if (order.length > IMPACTS_HEARD) {
        const weight = (k: number) => impacts[2 * k + 1] * Math.sqrt(s.mass[impacts[2 * k]]);
        order = order.sort((a, b) => weight(b) - weight(a)).slice(0, IMPACTS_HEARD);
      }
      for (const k of order) {
        const i = impacts[2 * k];
        const b = s.bodies[i];
        if (b) this.events.onImpact?.(b.position as V3, impacts[2 * k + 1], s.pieces[i].mat, s.mass[i], i);
      }
      laps.impactFx = (laps.impactFx ?? 0) + performance.now() - t;
    }
    this.moving = moving;
    this.movingAt = moving ? [cx / moving, cy / moving, cz / moving] : null;
    this.energy = energy;
    // What's bending: the plastic welds that gave since the last look (the sag before a collapse)
    let worst = 0;
    let at = -1;
    for (let i = 0; i < s.joints.length; i++) {
      const j = s.joints[i];
      if (!j || !(this.s.yieldAt[i] < Infinity)) continue;
      const b = j.bend;
      const d = b - this.bends[i];
      this.bends[i] = b;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > 0.004 && at >= 0) this.events.onStrain?.(this.weldPoint(at), worst);
    laps.readback = (laps.readback ?? 0) + performance.now() - lapFrom;
  }

  /**
   * Sections hanging in the air: groups of pieces still welded together, not welded (through each
   * other) to the foundation, not moving, with nothing under their lowest piece. Rigid bodies
   * that stop in mid-air are always a fault somewhere; the game drops them (`dropHanging`) and the
   * tests count them.
   */
  hanging(): number[][] {
    const s = this.s;
    const n = s.pieces.length;
    const parent = new Int32Array(n);
    for (let i = 0; i < n; i++) parent[i] = i;
    const find = (x: number): number => {
      while (parent[x] !== x) x = parent[x] = parent[parent[x]];
      return x;
    };
    s.welds.forEach((w, i) => {
      if (s.joints[i]) parent[find(w.a)] = find(w.b);
    });
    // Per group (by its root): welded to the foundation (1), or moving (2: falling or settling, not hanging)
    const flag = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const b = s.bodies[i];
      if (!b) continue;
      const r = find(i);
      if (s.pieces[i].fixed) {
        flag[r] |= 1;
        continue;
      }
      if (flag[r] & 2) continue;
      const v = b.velocity;
      if (v[0] * v[0] + v[1] * v[1] + v[2] * v[2] > 0.0064) flag[r] |= 2;
    }
    const groups = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      if (!s.bodies[i] || s.pieces[i].fixed) continue;
      const r = find(i);
      if (flag[r]) continue;
      const list = groups.get(r);
      if (list) list.push(i);
      else groups.set(r, [i]);
    }
    const out: number[][] = [];
    if (!groups.size) return out;
    // Pieces' world bounds, worked out only for the ones asked about (after a storm thousands of loose pieces
    // lie about, each a group of one: every piece's box every time was 15 ms twice a second)
    const box = new Float32Array(n * 6);
    const have = new Uint8Array(n);
    const get = (i: number): boolean => {
      if (have[i]) return have[i] === 1;
      const b = s.bodies[i];
      if (!b) {
        have[i] = 2;
        return false;
      }
      const p = s.pieces[i];
      const q = b.rotation;
      const c = b.position;
      const [x, y, z, w] = [q[0], q[1], q[2], q[3]];
      const hx = p.size[0] / 2;
      const hy = p.size[1] / 2;
      const hz = p.size[2] / 2;
      const ex = Math.abs(1 - 2 * (y * y + z * z)) * hx + Math.abs(2 * (x * y - w * z)) * hy + Math.abs(2 * (x * z + w * y)) * hz;
      const ey = Math.abs(2 * (x * y + w * z)) * hx + Math.abs(1 - 2 * (x * x + z * z)) * hy + Math.abs(2 * (y * z - w * x)) * hz;
      const ez = Math.abs(2 * (x * z - w * y)) * hx + Math.abs(2 * (y * z + w * x)) * hy + Math.abs(1 - 2 * (x * x + y * y)) * hz;
      box.set([c[0] - ex, c[1] - ey, c[2] - ez, c[0] + ex, c[1] + ey, c[2] + ez], i * 6);
      have[i] = 1;
      return true;
    };
    // Every piece by the 2 m squares its box covers (linked lists in flat arrays: nothing allocated per
    // piece), made the first time something isn't simply on the ground
    const CELL = 2;
    const SPAN = 256;
    let head: Int32Array | null = null;
    const link: number[] = [];
    const item: number[] = [];
    const cell = (v: number) => Math.min(SPAN - 1, Math.max(0, Math.floor(v / CELL) + SPAN / 2));
    const near = (x0: number, y0: number, x1: number, y1: number, each: (k: number) => boolean): boolean => {
      if (!head) {
        head = new Int32Array(SPAN * SPAN).fill(-1);
        for (let k = 0; k < n; k++) {
          if (!get(k)) continue;
          const o = k * 6;
          for (let cx = cell(box[o]); cx <= cell(box[o + 3]); cx++)
            for (let cy = cell(box[o + 1]); cy <= cell(box[o + 4]); cy++) {
              item.push(k);
              link.push(head[cx * SPAN + cy]);
              head[cx * SPAN + cy] = item.length - 1;
            }
        }
      }
      for (let cx = cell(x0); cx <= cell(x1); cx++)
        for (let cy = cell(y0); cy <= cell(y1); cy++) for (let e = head[cx * SPAN + cy]; e >= 0; e = link[e]) if (each(item[e])) return true;
      return false;
    };
    for (const list of groups.values()) {
      // Anything (or the ground) touching any of its pieces from below: a box query under each
      // piece's footprint (world bounds), against every other piece's bounds
      let held = false;
      for (const i of list) {
        if (!get(i)) continue;
        const o = i * 6;
        if (box[o + 2] - terrainHeight((box[o] + box[o + 3]) / 2, (box[o + 1] + box[o + 4]) / 2) < 0.3) {
          held = true;
          break;
        }
      }
      if (!held) {
        const mine = new Set(list);
        for (const i of list.slice(0, 80)) {
          if (!get(i)) continue;
          const o = i * 6;
          const ux0 = box[o] - 0.04;
          const uy0 = box[o + 1] - 0.04;
          const uz0 = box[o + 2] - 0.15;
          const ux1 = box[o + 3] + 0.04;
          const uy1 = box[o + 4] + 0.04;
          const uz1 = box[o + 2] + Math.min(0.3, (box[o + 5] - box[o + 2]) * 0.5);
          const floor = box[o + 2] + 0.05;
          held = near(ux0, uy0, ux1, uy1, (k) => {
            if (mine.has(k)) return false;
            const q = k * 6;
            return box[q + 2] < floor && box[q] <= ux1 && box[q + 3] >= ux0 && box[q + 1] <= uy1 && box[q + 4] >= uy0 && box[q + 2] <= uz1 && box[q + 5] >= uz0;
          });
          if (held) break;
        }
      }
      if (!held) out.push(list);
    }
    return out;
  }

  /** Debug: what's under piece `i` (the nearest piece straight down from its middle, and how far). */
  under(i: number): { piece: string; d: number } | null {
    const b = this.s.bodies[i];
    if (!b) return null;
    const p = b.position;
    for (let d = 0.05; d < 3; d += 0.05) if (pickExcept(this, new THREE.Vector3(p[0], p[1], p[2]), new THREE.Vector3(0, 0, -1), d, new Set([i]))) return { piece: 'something', d };
    return null;
  }

  /** Let hanging sections fall: a nudge down (they stay in one piece). Returns pieces nudged. */
  dropHanging(): number {
    let n = 0;
    for (const list of this.hanging()) {
      for (const i of list) {
        this.s.bodies[i]?.applyImpulse([0, 0, -this.s.mass[i] * 0.4]);
        n++;
      }
    }
    return n;
  }

  /** A piece's world bounds now (null if gone). */
  bounds(i: number): THREE.Box3 | null {
    const b = this.s.bodies[i];
    if (!b) return null;
    const p = this.s.pieces[i];
    const r = b.rotation;
    const q = new THREE.Quaternion(r[0], r[1], r[2], r[3]);
    const m = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q)).elements;
    const h = [p.size[0] / 2, p.size[1] / 2, p.size[2] / 2];
    // Column-major: element (row, col) at col * 3 + row
    const ext = [0, 1, 2].map((row) => Math.abs(m[row]) * h[0] + Math.abs(m[3 + row]) * h[1] + Math.abs(m[6 + row]) * h[2]);
    const c = b.position;
    return new THREE.Box3(new THREE.Vector3(c[0] - ext[0], c[1] - ext[1], c[2] - ext[2]), new THREE.Vector3(c[0] + ext[0], c[1] + ext[1], c[2] + ext[2]));
  }

  /** Each weld's bend at the last look (rad). */
  private bends = new Float32Array(0);

  /** The share (0..1) of a group that's down. */
  share(group: string): number {
    let d = 0;
    this.s.pieces.forEach((p, i) => {
      if (p.group === group && this.down[i]) d += this.worth[i];
    });
    return d / (this.groupTotal.get(group) ?? 1);
  }

  /** A weld seen broken at a readback. */
  private broke(j: Joint): void {
    const i = this.s.markBroken(j);
    if (i < 0) return;
    const w = this.s.welds[i];
    const A = this.s.pieces[w.a];
    const B = this.s.pieces[w.b];
    // Where it is now: the first piece's pose, its anchor carried along
    const at = this.weldPoint(i);
    this.events.onWeld?.(at, A.mat, B.mat, this.s.strength[i]);
    for (const k of [w.a, w.b]) if (this.s.pieces[k].mat === 'glass') this.shatter(k);
  }

  /** Where a weld is now (world m). */
  weldPoint(i: number): V3 {
    const w = this.s.welds[i];
    const A = this.s.pieces[w.a];
    const body = this.s.bodies[w.a];
    if (!body || A.fixed) return w.at;
    const local = new THREE.Vector3(w.at[0] - A.pos[0], w.at[1] - A.pos[1], w.at[2] - A.pos[2]).applyQuaternion(new THREE.Quaternion(A.rot[0], A.rot[1], A.rot[2], A.rot[3]).invert());
    const r = body.rotation;
    local.applyQuaternion(new THREE.Quaternion(r[0], r[1], r[2], r[3]));
    const p = body.position;
    return [p[0] + local.x, p[1] + local.y, p[2] + local.z];
  }

  /** A pane goes: its body out, shards in its place, flung a little. */
  shatter(piece: number, push?: V3): void {
    const s = this.s;
    const body = s.bodies[piece];
    if (!body) return;
    s.release(piece);
    const p = s.pieces[piece];
    const pos = body.position;
    const rot = body.rotation;
    const vel = body.velocity;
    body.remove();
    s.bodies[piece] = null;
    this.down[piece] = 1;
    (this.glass as { drop?: () => void }).drop?.();
    // Shards: a grid of thin pieces over the pane, each turned a little, flying apart
    const q = new THREE.Quaternion(rot[0], rot[1], rot[2], rot[3]);
    const [sx, sy, sz] = p.size;
    // The pane's plane: its two long sides
    const axes = [0, 1, 2].sort((a, b) => p.size[b] - p.size[a]);
    const nu = Math.max(2, Math.min(4, Math.round(p.size[axes[0]] / 0.25)));
    const nv = Math.max(2, Math.min(4, Math.round(p.size[axes[1]] / 0.25)));
    void sx;
    void sy;
    void sz;
    for (let u = 0; u < nu; u++)
      for (let v = 0; v < nv; v++) {
        const local = [0, 0, 0];
        local[axes[0]] = ((u + 0.5) / nu - 0.5) * p.size[axes[0]];
        local[axes[1]] = ((v + 0.5) / nv - 0.5) * p.size[axes[1]];
        const size: V3 = [0, 0, 0];
        size[axes[0]] = (p.size[axes[0]] / nu) * (0.55 + Math.random() * 0.4);
        size[axes[1]] = (p.size[axes[1]] / nv) * (0.55 + Math.random() * 0.4);
        size[axes[2]] = 0.012;
        const at = new THREE.Vector3(local[0], local[1], local[2]).applyQuaternion(q).add(new THREE.Vector3(pos[0], pos[1], pos[2]));
        const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6)).premultiply(q);
        const k = push ? 1 : 0.4;
        const shard = s.world.addBox({
          size,
          position: at.toArray() as V3,
          rotation: tilt.toArray() as [number, number, number, number],
          velocity: [vel[0] + (push?.[0] ?? 0) * k + (Math.random() - 0.5) * 2, vel[1] + (push?.[1] ?? 0) * k + (Math.random() - 0.5) * 2, vel[2] + (push?.[2] ?? 0) * k + Math.random() * 1.5],
          angularVelocity: [(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12],
          density: 2.5,
          friction: 0.4,
          group: 2,
          collidesWith: 1,
        });
        if (!shard) continue;
        this.data.set(shard, { size, pos: at.toArray() as V3, seed: Math.random() }, 0);
        this.shards.push({ body: shard, until: this.clock + SHARD_LIFE + Math.random() * 2 });
      }
    this.shardMesh.setBodies(this.shards.map((x) => x.body));
    this.events.onShatter?.(pos as V3, p.size[axes[0]] * p.size[axes[1]]);
  }

  /** Warm-up: a shard drawn once, far below the ground, so its shader compiles behind the loader. */
  warmShard(): Body | null {
    const b = this.s.world.addBox({ size: [0.1, 0.1, 0.01], position: [0, -60, -30], fixed: true });
    if (!b) return null;
    this.data.set(b, { size: [0.1, 0.1, 0.01], pos: [0, -60, -30], seed: 0.5 }, 0);
    this.shards.push({ body: b, until: this.clock + 0.5 });
    this.shardMesh.setBodies(this.shards.map((x) => x.body));
    return b;
  }

  /** Fire a cannonball. */
  addBall(at: V3, velocity: V3, radius: number, density: number): Body | null {
    const b = this.s.world.addSphere({ radius, position: at, velocity, density, friction: 0.5, reportContacts: true });
    if (!b) return null;
    this.balls.push({ body: b, until: this.clock + 12 });
    return b;
  }

  /** A piece is gone altogether (burnt away): its body out, nothing in its place. */
  burnAway(piece: number): void {
    const s = this.s;
    const body = s.bodies[piece];
    if (!body) return;
    s.release(piece);
    body.remove();
    s.bodies[piece] = null;
    this.down[piece] = 1;
    this.meshes.get(s.pieces[piece].mat)?.drop();
  }

  /** Take a piece out (a charge splinters it), leaving offcuts in its place. Returns the offcuts' piece ids. */
  cutOut(piece: number, at: V3, kick: V3 | null = null, parts = 2, kerf = 0.3): number[] {
    const made: number[] = [];
    const s = this.s;
    const body = s.bodies[piece];
    if (!body) return made;
    s.release(piece);
    const p = s.pieces[piece];
    const pos = body.position;
    const rot = body.rotation;
    const vel = body.velocity;
    body.remove();
    s.bodies[piece] = null;
    this.down[piece] = 1;
    this.meshes.get(p.mat)?.drop();
    // Two offcuts either side of the cut, a kerf apart, as loose pieces
    const q = new THREE.Quaternion(rot[0], rot[1], rot[2], rot[3]);
    const long = p.size[0] >= p.size[1] && p.size[0] >= p.size[2] ? 0 : p.size[1] >= p.size[2] ? 1 : 2;
    const axis = new THREE.Vector3(long === 0 ? 1 : 0, long === 1 ? 1 : 0, long === 2 ? 1 : 0).applyQuaternion(q);
    const c = new THREE.Vector3(pos[0], pos[1], pos[2]);
    const along = new THREE.Vector3(at[0], at[1], at[2]).sub(c).dot(axis);
    const half = p.size[long] / 2;
    const cut = Math.max(-half + 0.15, Math.min(half - 0.15, along));
    // The cutter takes a section out (a cut that only parted the wood would go on carrying the
    // load: rigid pieces don't crush); a blast splinters it, more pieces and a wider gap
    const KERF = kerf;
    const cuts = [cut];
    for (let k = 2; k < parts; k++) cuts.push(-half + (2 * half * k) / parts + (Math.random() - 0.5) * 0.2);
    cuts.sort((x, y) => x - y);
    const bounds: [number, number][] = [];
    let from = -half;
    for (const x of cuts) {
      bounds.push([from, x - KERF / 2]);
      from = x + KERF / 2;
    }
    bounds.push([from, half]);
    for (const [a, b] of bounds) {
      const len = b - a;
      if (len < 0.08) continue;
      const size: V3 = [...p.size];
      size[long] = len;
      const centre = c.clone().addScaledVector(axis, (a + b) / 2);
      const k = kick ?? [0, 0, 0];
      const spin = kerf < 0.2 ? 6 : 1.5;
      const off = s.world.addBox({
        size,
        position: centre.toArray() as V3,
        rotation: [...rot] as [number, number, number, number],
        velocity: [vel[0] + k[0] * (0.7 + Math.random() * 0.6), vel[1] + k[1] * (0.7 + Math.random() * 0.6), vel[2] + k[2] * (0.7 + Math.random() * 0.6)],
        angularVelocity: [(Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin],
        density: p.density ?? MATS[p.mat].density,
        friction: MATS[p.mat].friction,
      });
      if (!off) continue;
      const id = s.addLoose({ ...p, size, pos: centre.toArray() as V3, rot: [...rot] as [number, number, number, number], role: `${p.role} offcut`, manual: true }, off);
      this.data.set(off, s.pieces[id], paintOf(p));
      this.grow();
      this.down[id] = 1;
      made.push(id);
      const m = this.meshes.get(p.mat);
      m?.setBodies([...m.bodies, off]);
    }
    return made;
  }

  /**
   * A stone breaks up (a cannonball square on it, a charge against it): it goes, and four rough
   * lumps of it are left loose where it was, each smaller than its share (the rest is dust), so
   * they drop out of the hole it leaves. Like `cutOut` for timber, it's a rule of the game, not
   * fracture: rigid pieces never crush, and a stone only parted from its mortar would go on
   * bearing where it sits.
   */
  crumble(piece: number, kick: V3 | null = null): void {
    const s = this.s;
    const body = s.bodies[piece];
    if (!body) return;
    s.release(piece);
    const p = s.pieces[piece];
    const pos = body.position;
    const rot = body.rotation;
    const vel = body.velocity;
    body.remove();
    s.bodies[piece] = null;
    this.down[piece] = 1;
    this.meshes.get(p.mat)?.drop();
    const q = new THREE.Quaternion(rot[0], rot[1], rot[2], rot[3]);
    // Halved along its two longer sides
    const order = [0, 1, 2].sort((a, b) => p.size[b] - p.size[a]);
    const added: Body[] = [];
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        const size: V3 = [0, 0, 0];
        size[order[0]] = (p.size[order[0]] / 2) * (0.5 + Math.random() * 0.14);
        size[order[1]] = (p.size[order[1]] / 2) * (0.5 + Math.random() * 0.14);
        size[order[2]] = p.size[order[2]] * (0.45 + Math.random() * 0.15);
        const local = new THREE.Vector3();
        local.setComponent(order[0], (u * p.size[order[0]]) / 4);
        local.setComponent(order[1], (v * p.size[order[1]]) / 4);
        const centre = local.applyQuaternion(q).add(new THREE.Vector3(pos[0], pos[1], pos[2]));
        const k = kick ?? [0, 0, 0];
        const lump = s.world.addBox({
          size,
          position: centre.toArray() as V3,
          rotation: [...rot] as [number, number, number, number],
          velocity: [vel[0] + k[0] * (0.5 + Math.random() * 0.8) + (Math.random() - 0.5), vel[1] + k[1] * (0.5 + Math.random() * 0.8) + (Math.random() - 0.5), vel[2] + k[2] * (0.5 + Math.random() * 0.8)],
          angularVelocity: [(Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5],
          density: p.density ?? MATS[p.mat].density,
          friction: MATS[p.mat].friction,
        });
        if (!lump) continue;
        const id = s.addLoose({ ...p, size, pos: centre.toArray() as V3, rot: [...rot] as [number, number, number, number], role: `${p.role} offcut`, manual: true }, lump);
        this.data.set(lump, s.pieces[id], paintOf(p));
        this.grow();
        this.down[id] = 1;
        added.push(lump);
      }
    const m = this.meshes.get(p.mat);
    if (m && added.length) m.setBodies([...m.bodies, ...added]);
  }

  /** The per-piece arrays follow the structure as loose pieces join it. */
  private grow(): void {
    const n = this.s.pieces.length;
    if (this.speeds.length >= n) return;
    const sp = new Float32Array(n + 64);
    sp.set(this.speeds);
    this.speeds = sp;
    const d = new Uint8Array(n + 64);
    d.set(this.down);
    (this as { down: Uint8Array }).down = d;
    const w = new Float32Array(n + 64);
    w.set(this.worth);
    (this as unknown as { worth: Float32Array }).worth = w;
  }

  /** Mesh of a material (for the hover highlight). */
  mesh(mat: Mat): PieceMesh | undefined {
    return this.meshes.get(mat);
  }
}

/** Glass: the panes, see-through, drawn from the body buffer like the rest. */
function glassMesh(s: Structure): THREE.Mesh {
  const data = new PieceData(s.world.maxBodies);
  const m = new PieceMesh(s.world, data, { set: null, scale: 1, bevel: 0.004, tint: new THREE.Color(0.55, 0.68, 0.7), rough: 0.04, metal: 0.1, grain: false }, 'glass', 1);
  m.material.transparent = true;
  m.material.opacity = 0.32;
  m.material.depthWrite = false;
  m.castShadow = false;
  m.renderOrder = 2;
  const list = () => s.pieces.map((p, i) => (p.mat === 'glass' ? s.bodies[i] : null)).filter((b): b is Body => !!b);
  m.setBodies(list());
  Object.assign(m, { drop: () => m.setBodies(list()) });
  return m;
}

/** The nearest piece along a ray that isn't one of `skip` (pieces of the group being tested). */
function pickExcept(site: Site, origin: THREE.Vector3, dir: THREE.Vector3, max: number, skip: Set<number>): boolean {
  const s = site.s;
  const q = new THREE.Quaternion();
  const o = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i < s.pieces.length; i++) {
    const body = s.bodies[i];
    if (!body || skip.has(i)) continue;
    const p = s.pieces[i];
    const pos = body.position;
    const half = [p.size[0] / 2, p.size[1] / 2, p.size[2] / 2];
    const r = Math.hypot(half[0], half[1], half[2]);
    const cx = pos[0] - origin.x;
    const cy = pos[1] - origin.y;
    const cz = pos[2] - origin.z;
    const t0 = cx * dir.x + cy * dir.y + cz * dir.z;
    if (t0 < -r || t0 - r > max) continue;
    if (cx * cx + cy * cy + cz * cz - t0 * t0 > r * r) continue;
    const rot = body.rotation;
    q.set(rot[0], rot[1], rot[2], rot[3]).invert();
    o.set(-cx, -cy, -cz).applyQuaternion(q);
    d.copy(dir).applyQuaternion(q);
    let tmin = -Infinity;
    let tmax = Infinity;
    let ok = true;
    for (let k = 0; k < 3; k++) {
      const ok_ = o.getComponent(k);
      const dk = d.getComponent(k);
      if (Math.abs(dk) < 1e-9) {
        if (Math.abs(ok_) > half[k]) ok = false;
        continue;
      }
      const a = (-half[k] - ok_) / dk;
      const b = (half[k] - ok_) / dk;
      tmin = Math.max(tmin, Math.min(a, b));
      tmax = Math.min(tmax, Math.max(a, b));
    }
    if (ok && tmin <= tmax && tmax >= 0 && tmin <= max) return true;
  }
  return false;
}
