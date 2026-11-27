// The tools, each with a job (materials have hardness: a tool that's too weak bounces, and
// you hear it):
//   1 Sledge   hold to wind up, release to swing: knocks bricks, boards, glass and tiles loose,
//              cracks timber joints; rings off stone and steel.
//   2 Charges  stick them on anything (up to five), then blow them all: cuts every weld round each
//              one and throws what's there outwards. Takes out posts, legs, the chimney's foot.
//   3 Cannon   twenty iron balls at 55 m/s: punches through walls and windows, knocks things over.
//              A ball flies as a swept projectile until the first piece in its path (no tunnelling
//              through a brick at 0.9 m a step), hits it there, and goes on as a real sphere body.
// And three disasters (disasters/): a tornado sent through where you point, an earthquake, and fire.

import * as THREE from 'three/webgpu';
import type { ContactEvent } from 'three-avbd';
import type { Disasters } from '../disasters/index.ts';
import { EF, LENGTHS, MAGNITUDES } from '../disasters/index.ts';
import { BRIDGE_STONE } from '../level/bridge.ts';
import { LEVEL } from '../level/level.ts';
import type { V3 } from '../physics/builder.ts';
import { MATS } from '../physics/materials.ts';
import type { Fx } from './fx.ts';
import { soundOf } from './fx.ts';
import type { Site } from './site.ts';
import { terrainHeight } from '../render/view.ts';

const GRAVITY = 9.81;
import { chargeModel, SWING_HIT } from './viewmodel.ts';

export type ToolId = 'sledge' | 'charge' | 'cannon' | 'tornado' | 'quake' | 'fire';
export const TOOLS: ToolId[] = ['sledge', 'charge', 'cannon', 'tornado', 'quake', 'fire'];
/** The scored jobs' tools: the three in the hand. The disasters are the Disasters mode's (level.ts). */
export const JOB_TOOLS: ToolId[] = ['sledge', 'charge', 'cannon'];
/** The disasters: nothing is held in the hand for them. */
export const isDisaster = (t: ToolId): boolean => t === 'tornado' || t === 'quake' || t === 'fire';

export interface Hit {
  piece: number;
  point: V3;
  normal: V3;
  distance: number;
}

/** The nearest piece along a ray, against the poses of the last readback. */
export function pick(site: Site, origin: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null {
  const s = site.s;
  let best: Hit | null = null;
  const q = new THREE.Quaternion();
  const o = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i < s.pieces.length; i++) {
    const body = s.bodies[i];
    const p = s.pieces[i];
    if (!body || p.fixed) continue;
    const pos = body.position;
    const half = [p.size[0] / 2, p.size[1] / 2, p.size[2] / 2];
    const r = Math.hypot(half[0], half[1], half[2]);
    // Cull by the bounding sphere
    const cx = pos[0] - origin.x;
    const cy = pos[1] - origin.y;
    const cz = pos[2] - origin.z;
    const t0 = cx * dir.x + cy * dir.y + cz * dir.z;
    if (t0 < -r || t0 - r > (best?.distance ?? max)) continue;
    const dd = cx * cx + cy * cy + cz * cz - t0 * t0;
    if (dd > r * r) continue;
    const rot = body.rotation;
    q.set(rot[0], rot[1], rot[2], rot[3]).invert();
    o.set(-cx, -cy, -cz).applyQuaternion(q);
    d.copy(dir).applyQuaternion(q);
    let tmin = -Infinity;
    let tmax = Infinity;
    let axis = 0;
    let sign = 1;
    let ok = true;
    for (let k = 0; k < 3; k++) {
      const ok_ = o.getComponent(k);
      const dk = d.getComponent(k);
      if (Math.abs(dk) < 1e-9) {
        if (Math.abs(ok_) > half[k]) ok = false;
        continue;
      }
      let a = (-half[k] - ok_) / dk;
      let b = (half[k] - ok_) / dk;
      let sg = -1;
      if (a > b) {
        [a, b] = [b, a];
        sg = 1;
      }
      if (a > tmin) {
        tmin = a;
        axis = k;
        sign = sg;
      }
      tmax = Math.min(tmax, b);
    }
    if (!ok || tmin > tmax || tmax < 0) continue;
    const t = Math.max(0, tmin);
    if (t > (best?.distance ?? max)) continue;
    const n = new THREE.Vector3(axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0).applyQuaternion(q.invert());
    best = { piece: i, distance: t, point: [origin.x + dir.x * t, origin.y + dir.y * t, origin.z + dir.z * t], normal: [n.x, n.y, n.z] };
  }
  return best;
}

/** A charge stuck on a piece: where on it (in its own frame), and the face's normal (its frame). */
interface Charge {
  piece: number;
  local: THREE.Vector3;
  normal: THREE.Vector3;
  mesh: THREE.Object3D;
}

export interface ToolInput {
  /** Primary held, pressed this frame, released this frame. */
  held: boolean;
  pressed: boolean;
  released: boolean;
  /** Detonate (right click or Q), pressed this frame. For a disaster: its strength. */
  detonate: boolean;
  /** The tool's other setting (E), pressed this frame. */
  alt?: boolean;
}

export const LIMITS = { charges: 5, balls: 20 };
const SLEDGE_REACH = 2.7;
const CHARGE_REACH = 4.5;
const FIRE_REACH = 9;
const BALL = { radius: 0.2, density: 7.8, speed: 55 };
/** Stone breaks up under charges and cannonballs on the bridge's level only: the rule and its numbers are the level's (bridge.ts, BRIDGE_STONE). */
const STONE = { breaks: LEVEL === 'bridge', ...BRIDGE_STONE };

export class Tools {
  current: ToolId = 'sledge';
  chargesLeft = LIMITS.charges;
  ballsLeft = LIMITS.balls;
  /** Charges stuck and waiting. */
  readonly charges: Charge[] = [];
  /** Sledge wind-up (0..1) while held, and the swing's progress after release (s). */
  wind = 0;
  swingT = -1;
  private swingPower = 0;
  /** Cannonballs in flight (swept on the CPU until they hit something). */
  private readonly flying: { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; age: number; shot: number }[] = [];
  private readonly ballGeo = new THREE.SphereGeometry(BALL.radius, 32, 24);
  private readonly ballMat = new THREE.MeshStandardNodeMaterial({ color: 0x1c1c1f, roughness: 0.32, metalness: 0.85 });
  /** Every ball's first hit (for the tests): the piece's role, and where. */
  readonly firstHits: { role: string; at: V3; shot: number }[] = [];
  /** What the crosshair is on (for the HUD), and whether this tool can do anything to it. */
  aim: Hit | null = null;
  aimOk = true;
  /** For the HUD: a word on what just happened ("Too hard for the sledge"). */
  note = '';
  noteT = 0;
  /** Detonations queued (a ripple), with when. */
  private ripple: { charge: Charge; at: number }[] = [];
  private clock = 0;
  /** Kicks for the viewmodel (recoil, swing landing). */
  kick = 0;
  /** Counters for the test hooks. */
  readonly stats = { swings: 0, hits: 0, blasts: 0, shots: 0, ballHits: 0, disasters: 0 };
  /** The disasters (set by the level once they're made). */
  disasters: Disasters | null = null;

  constructor(
    private readonly site: Site,
    private readonly fx: Fx,
    private readonly scene: THREE.Scene,
  ) {
    site.world.onContact((e) => this.contact(e));
  }

  select(t: ToolId): void {
    if (t === this.current) return;
    this.current = t;
    this.wind = 0;
    this.swingT = -1;
    this.fx.sounds.click();
  }

  private say(text: string): void {
    this.note = text;
    this.noteT = 2.2;
  }

  update(dt: number, eye: THREE.Vector3, dir: THREE.Vector3, input: ToolInput): void {
    this.clock += dt;
    this.noteT = Math.max(0, this.noteT - dt);
    this.kick = Math.max(0, this.kick - dt * 4);
    const reach = this.current === 'sledge' ? SLEDGE_REACH : this.current === 'charge' ? CHARGE_REACH : this.current === 'fire' ? FIRE_REACH : this.current === 'quake' ? 0 : 120;
    this.aim = reach > 0 ? pick(this.site, eye, dir, reach) : null;
    this.aimOk = this.canAffect(this.aim);
    if (input.detonate && !isDisaster(this.current)) this.detonate();
    switch (this.current) {
      case 'tornado':
      case 'quake':
      case 'fire':
        this.disaster(eye, dir, input);
        break;
      case 'sledge':
        this.sledge(dt, eye, dir, input);
        break;
      case 'charge':
        if (input.pressed) this.place();
        break;
      case 'cannon':
        if (input.pressed) this.fire(eye, dir);
        break;
    }
    this.fly(dt);
    // Charges ride on their pieces; blinking
    for (const c of this.charges) this.placeCharge(c);
    // The ripple
    for (let k = this.ripple.length - 1; k >= 0; k--)
      if (this.ripple[k].at <= this.clock) {
        this.blow(this.ripple[k].charge);
        this.ripple.splice(k, 1);
      }
  }

  private canAffect(hit: Hit | null): boolean {
    if (!hit) return true;
    const m = this.site.s.pieces[hit.piece].mat;
    const h = MATS[m].hardness;
    if (this.current === 'sledge') return h < 2;
    if (this.current === 'fire') return m === 'timber' || m === 'board';
    return true;
  }

  // ---- Disasters ----
  /** Where the crosshair meets the structure or the ground (m). */
  private ground(eye: THREE.Vector3, dir: THREE.Vector3): V3 {
    if (this.aim) return this.aim.point;
    let t = dir.z < -0.02 ? Math.min(140, -eye.z / dir.z) : 70;
    for (let k = 0; k < 3 && dir.z < -0.02; k++) t = Math.min(140, (terrainHeight(eye.x + dir.x * t, eye.y + dir.y * t) - eye.z) / dir.z);
    const x = eye.x + dir.x * t;
    const y = eye.y + dir.y * t;
    return [x, y, terrainHeight(x, y)];
  }

  private disaster(eye: THREE.Vector3, dir: THREE.Vector3, input: ToolInput): void {
    const d = this.disasters;
    if (!d) return;
    if (this.current === 'tornado') {
      if (input.detonate) {
        d.tornado.level = (d.tornado.level + 1) % EF.length;
        this.fx.sounds.click();
      }
      if (input.alt) d.tornado.end();
      if (input.pressed) {
        d.tornado.send(this.ground(eye, dir), [eye.x, eye.y, eye.z]);
        this.stats.disasters++;
      }
    } else if (this.current === 'quake') {
      if (input.detonate) {
        d.quake.level = (d.quake.level + 1) % MAGNITUDES.length;
        this.fx.sounds.click();
      }
      if (input.alt) {
        d.quake.length = (d.quake.length + 1) % LENGTHS.length;
        this.fx.sounds.click();
      }
      if (input.pressed) {
        if (d.quake.active) d.quake.stop();
        else {
          d.quake.start();
          this.stats.disasters++;
        }
      }
    } else {
      if (input.alt) d.fire.douse();
      if (input.pressed) {
        if (!this.aim) this.say('너무 멀어서 불을 붙일 수 없습니다.');
        else if (d.fire.light(this.aim.piece)) {
          this.stats.disasters++;
          this.fx.particles.sparks(this.aim.point, 14, 3);
          this.fx.sounds.play('hit_wood', 0.25, 0, { rate: 1.5 });
        } else if (!this.aimOk) this.say('불에 타지 않습니다. 목재나 널빤지에 불을 붙이세요.');
      }
    }
  }

  // ---- Sledge ----
  private sledge(dt: number, eye: THREE.Vector3, dir: THREE.Vector3, input: ToolInput): void {
    if (this.swingT >= 0) {
      this.swingT += dt;
      if (this.swingT >= SWING_HIT && this.swingPower >= 0) {
        const power = this.swingPower;
        this.swingPower = -1;
        this.land(eye, dir, power);
      }
      if (this.swingT > 0.6) this.swingT = -1;
      return;
    }
    if (input.held) this.wind = Math.min(1, this.wind + dt / 0.55);
    if (input.released || (!input.held && this.wind > 0)) {
      this.swingPower = Math.max(0.3, this.wind);
      this.wind = 0;
      this.swingT = 0;
      this.stats.swings++;
      this.fx.sounds.swing(this.swingPower);
    }
  }

  private land(eye: THREE.Vector3, dir: THREE.Vector3, power: number): void {
    const hit = pick(this.site, eye, dir, SLEDGE_REACH);
    if (!hit) return;
    const s = this.site.s;
    const p = s.pieces[hit.piece];
    const m = p.mat;
    const body = s.bodies[hit.piece];
    if (!body) return;
    this.stats.hits++;
    this.kick = 1;
    const d = this.fx.sounds.distanceTo(hit.point);
    if (MATS[m].hardness >= 2) {
      this.fx.sounds.bounce(soundOf(m), d, hit.point);
      this.fx.sparks(hit.point, 10, 5);
      this.fx.shake(0.12);
      this.say(m === 'steel' ? '강철은 큰 망치로 부술 수 없습니다. 자르거나 폭약을 쓰세요.' : '돌은 큰 망치로 부술 수 없습니다. 폭약을 쓰세요.');
      return;
    }
    // Knock loose what's near the blow: softer pieces and weaker welds give first
    const radius = 0.18 + 0.32 * power;
    let broken = 0;
    const force = 14 * power; // kN the blow puts through a weld
    for (const i of this.near(hit.point, radius + 0.35)) {
      const q = s.pieces[i];
      if (MATS[q.mat].hardness >= 2) continue;
      const pos = s.position(i);
      const dist = Math.hypot(pos[0] - hit.point[0], pos[1] - hit.point[1], pos[2] - hit.point[2]) - Math.max(...q.size) * 0.25;
      if (dist > radius && i !== hit.piece) continue;
      if (q.mat === 'glass') {
        this.site.shatter(i, [dir.x * 4, dir.y * 4, dir.z * 4]);
        broken += 4;
        continue;
      }
      for (const w of s.holding(i)) {
        // Timber holds against all but its weaker joints; masonry, boards and tiles come away
        const soft = MATS[q.mat].hardness === 0 || q.mat === 'brick';
        if (soft || s.strength[w] < force) {
          s.cut(w);
          broken++;
        }
      }
      const b = s.bodies[i];
      if (b) {
        const k = Math.min(0.32, s.mass[i] * 9) * power * (i === hit.piece ? 1 : 0.4);
        b.applyImpulse([dir.x * k, dir.y * k, dir.z * k], hit.point);
      }
    }
    this.fx.sounds.sledgeHit(soundOf(m), power, d, broken * 6, hit.point);
    this.fx.puff(hit.point, m, 2 + broken);
    this.fx.shake(0.15 + 0.15 * power);
    this.fx.hitstop = Math.max(this.fx.hitstop, 0.035 + 0.03 * power);
    if (broken === 0 && m === 'timber') this.say('단단한 참나무입니다. 힘껏 휘둘러 이음매를 치거나 잘라 내세요.');
  }

  /** Pieces whose centres are within `r` of a point. */
  private near(at: V3, r: number): number[] {
    const s = this.site.s;
    const out: number[] = [];
    for (let i = 0; i < s.pieces.length; i++) {
      const b = s.bodies[i];
      if (!b || s.pieces[i].fixed) continue;
      const p = b.position;
      const reach = r + Math.max(...s.pieces[i].size) * 0.5;
      if (Math.abs(p[0] - at[0]) > reach || Math.abs(p[1] - at[1]) > reach || Math.abs(p[2] - at[2]) > reach) continue;
      if (Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) < reach) out.push(i);
    }
    return out;
  }

  // ---- Charges ----
  private place(): void {
    const hit = this.aim;
    if (!hit) return;
    if (this.chargesLeft <= 0) {
      this.say('폭약이 남지 않았습니다. 우클릭으로 설치한 폭약을 터뜨리세요.');
      return;
    }
    const s = this.site.s;
    const body = s.bodies[hit.piece];
    if (!body) return;
    const rot = body.rotation;
    const qi = new THREE.Quaternion(rot[0], rot[1], rot[2], rot[3]).invert();
    const pos = body.position;
    const local = new THREE.Vector3(hit.point[0] - pos[0], hit.point[1] - pos[1], hit.point[2] - pos[2]).applyQuaternion(qi);
    const normal = new THREE.Vector3(...hit.normal).applyQuaternion(qi);
    const mesh = chargeModel();
    mesh.traverse((o) => (o.castShadow = true));
    this.scene.add(mesh);
    const c: Charge = { piece: hit.piece, local, normal, mesh };
    this.charges.push(c);
    this.placeCharge(c);
    this.chargesLeft--;
    this.fx.sounds.play('clack', 0.35, 0, { rate: 1.6 });
    this.fx.sounds.blip(1400, 0.04, 0.05);
    this.kick = 0.5;
  }

  /** Where a stuck charge is now (on its piece, or where it was if the piece is gone). */
  private chargeWorld(c: Charge): { at: THREE.Vector3; n: THREE.Vector3 } {
    const body = this.site.s.bodies[c.piece];
    if (!body) return { at: c.mesh.position.clone(), n: new THREE.Vector3(0, 0, 1).applyQuaternion(c.mesh.quaternion) };
    const r = body.rotation;
    const q = new THREE.Quaternion(r[0], r[1], r[2], r[3]);
    const p = body.position;
    return { at: c.local.clone().applyQuaternion(q).add(new THREE.Vector3(p[0], p[1], p[2])), n: c.normal.clone().applyQuaternion(q) };
  }

  private placeCharge(c: Charge): void {
    const { at, n } = this.chargeWorld(c);
    c.mesh.position.copy(at).addScaledVector(n, 0.004);
    c.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    const led = c.mesh.getObjectByName('led');
    if (led) led.visible = Math.sin(this.clock * 9) > 0;
  }

  /** Blow every charge, a ripple 90 ms apart. */
  detonate(): void {
    if (!this.charges.length) return;
    this.fx.sounds.blip(880, 0.05, 0.06);
    this.charges.forEach((c, k) => this.ripple.push({ charge: c, at: this.clock + 0.12 + k * 0.09 }));
    this.charges.length = 0;
  }

  private blow(c: Charge): void {
    const { at, n } = this.chargeWorld(c);
    this.scene.remove(c.mesh);
    this.stats.blasts++;
    const s = this.site.s;
    const o: V3 = [at.x + n.x * 0.1, at.y + n.y * 0.1, at.z + n.z * 0.1];
    const CUT = 1.35;
    const PUSH = 3.6;
    const SHATTER = 0.45;
    let freed = 0;
    for (const i of this.near(o, PUSH)) {
      const b = s.bodies[i];
      if (!b) continue;
      const pos = b.position;
      const d = new THREE.Vector3(pos[0] - o[0], pos[1] - o[1], pos[2] - o[2]);
      // Measured to the piece's nearest part, roughly (a long beam with a charge on its end)
      const reach = Math.max(0.05, d.length() - Math.min(...s.pieces[i].size) * 0.5);
      const p = s.pieces[i];
      if (p.mat === 'glass' && reach < 4.5) {
        this.site.shatter(i, d.clone().normalize().multiplyScalar(9).toArray() as V3);
        continue;
      }
      // Timber and steel right by the charge are blown apart; everything else in reach comes loose
      if (STONE.breaks && p.mat === 'stone' && reach < STONE.charge && !p.role.includes('offcut')) {
        const dir = d.clone().normalize();
        const v = 5 * (1 - reach / STONE.charge) + 1.5;
        this.site.crumble(i, [dir.x * v, dir.y * v, dir.z * v]);
        freed++;
        continue;
      }
      if (reach < SHATTER && (p.mat === 'timber' || p.mat === 'steel' || p.mat === 'board') && !p.role.includes('offcut')) {
        const dir = d.clone().normalize();
        const v = (p.mat === 'steel' ? 5 : 9) * (1 - reach / SHATTER) + 2;
        this.site.cutOut(i, o, [dir.x * v, dir.y * v, dir.z * v + 2], p.mat === 'board' ? 2 : 3, 0.16);
        freed++;
        continue;
      }
      if (reach < CUT) freed += s.release(i);
      if (reach < CUT * 1.2) this.site.data.char(b, 0.5 * (1 - reach / (CUT * 1.2)));
      if (reach < PUSH) {
        const f = (1 - reach / PUSH) ** 2;
        // Heavy pieces move less, but not in proportion (the blast's pressure is on their face)
        const v = 15 * f / Math.max(1, Math.sqrt(s.mass[i] / 0.04));
        d.normalize();
        d.z = d.z * 0.7 + 0.35;
        const k = s.mass[i] * v;
        b.applyImpulse([d.x * k, d.y * k, d.z * k], [pos[0] + (Math.random() - 0.5) * 0.1, pos[1] + (Math.random() - 0.5) * 0.1, pos[2] + (Math.random() - 0.5) * 0.1]);
      }
    }
    this.fx.blast(o, 1);
    void freed;
  }

  // ---- Cannon ----
  private fire(eye: THREE.Vector3, dir: THREE.Vector3): void {
    if (this.ballsLeft <= 0) {
      this.say('포탄이 떨어졌습니다.');
      return;
    }
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 0, 1)).normalize();
    const from = eye.clone().addScaledVector(dir, 0.6).addScaledVector(right, 0.16).add(new THREE.Vector3(0, 0, -0.14));
    // Aim where the crosshair is: the ray's hit, or far along it; lifted so gravity drops it there
    const target = this.aim ? new THREE.Vector3(...this.aim.point) : eye.clone().addScaledVector(dir, 80);
    const T = from.distanceTo(target) / BALL.speed;
    const vel = target.sub(from).divideScalar(Math.max(T, 1e-3));
    vel.z += 0.5 * GRAVITY * T;
    const mesh = new THREE.Mesh(this.ballGeo, this.ballMat);
    mesh.castShadow = true;
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.flying.push({ pos: from.clone(), vel, mesh, age: 0, shot: this.stats.shots + 1 });
    this.ballsLeft--;
    this.stats.shots++;
    this.kick = 1;
    this.fx.sounds.cannonFire();
    this.fx.shake(0.32);
    this.fx.particles.explosion(from.clone().addScaledVector(dir, 0.3).toArray(), 0.35);
  }

  /**
   * Balls in flight: swept in small steps against the pieces (as last read back) and the ground.
   * The first piece in a ball's path takes the hit there; the ball then carries on as a real
   * sphere in the solver, slower, from just short of the surface.
   */
  private fly(dt: number): void {
    const s = this.site.s;
    for (let k = this.flying.length - 1; k >= 0; k--) {
      const b = this.flying[k];
      b.age += dt;
      const n = Math.max(1, Math.ceil((b.vel.length() * dt) / 0.25));
      let done = false;
      for (let i = 0; i < n && !done; i++) {
        const h = dt / n;
        const step = b.vel.clone().multiplyScalar(h);
        const len = step.length();
        const dir = step.clone().divideScalar(len || 1);
        // The ray from the ball's centre, as far as its leading edge goes this step
        const hit = pick(this.site, b.pos, dir, len + BALL.radius);
        if (hit) {
          const p = s.pieces[hit.piece];
          if (p.mat === 'glass') {
            // A pane barely slows it
            this.firstHits.push({ role: p.role, at: hit.point, shot: b.shot });
            this.site.shatter(hit.piece, b.vel.clone().multiplyScalar(0.25).toArray() as V3);
            b.vel.multiplyScalar(0.9);
            continue;
          }
          this.strike(b, hit, dir);
          done = true;
          break;
        }
        b.pos.add(step);
        b.vel.z -= GRAVITY * h;
        const ground = terrainHeight(b.pos.x, b.pos.y);
        if (b.pos.z - BALL.radius < ground) {
          // Into the ground: a thump and a spray of dirt, and it rolls on as a body
          b.pos.z = ground + BALL.radius + 0.01;
          this.fx.sounds.debrisHit('concrete', 'L', b.vel.length(), 50, b.pos.toArray() as V3);
          this.fx.particles.dust(b.pos.toArray(), 4, new THREE.Color(0.32, 0.27, 0.2));
          this.handOver(b, new THREE.Vector3(b.vel.x * 0.5, b.vel.y * 0.5, Math.abs(b.vel.z) * 0.25));
          done = true;
        }
      }
      if (done || b.age > 5) {
        this.scene.remove(b.mesh);
        this.flying.splice(k, 1);
      } else b.mesh.position.copy(b.pos);
    }
  }

  /** The ball goes on as a real sphere in the solver. */
  private handOver(b: { pos: THREE.Vector3 }, vel: THREE.Vector3): void {
    this.site.addBall(b.pos.toArray() as V3, vel.toArray() as V3, BALL.radius, BALL.density);
  }

  /** A ball meets a piece: holes by hardness round the hit, its momentum into what it hit. */
  private strike(b: { pos: THREE.Vector3; vel: THREE.Vector3; shot: number }, hit: Hit, dir: THREE.Vector3): void {
    const s = this.site.s;
    const p = s.pieces[hit.piece];
    const at = hit.point;
    const speed = b.vel.length();
    const energy = Math.min(1, speed / 45);
    const h = MATS[p.mat].hardness;
    const radius = h >= 2 ? 0 : 0.3 + 0.4 * energy;
    let broken = 0;
    const kept = h >= 2 ? 0.25 : 0.45;
    const mass = (4 / 3) * Math.PI * BALL.radius ** 3 * BALL.density;
    if (STONE.breaks && p.mat === 'stone' && !p.role.includes('offcut') && speed > STONE.speed && s.mass[hit.piece] < STONE.ball) {
      // The stone it hit breaks up, its lumps knocked the ball's way
      const v = Math.min(6, (mass * speed * (1 - kept) * 0.6) / s.mass[hit.piece]);
      this.site.crumble(hit.piece, [dir.x * v, dir.y * v, dir.z * v]);
      this.stats.ballHits++;
      this.firstHits.push({ role: p.role, at, shot: b.shot });
      const far = this.fx.sounds.distanceTo(at);
      this.fx.sounds.impact(soundOf(p.mat), energy, far, 30, at);
      this.fx.puff(at, p.mat, 9);
      this.fx.sparks(at, 10, 6);
      this.fx.shake(Math.min(0.3, 4 / (8 + far)));
      this.handOver({ pos: new THREE.Vector3(...at).add(new THREE.Vector3(...hit.normal).multiplyScalar(BALL.radius + 0.03)) }, b.vel.clone().multiplyScalar(kept));
      return;
    }
    // What it hit takes the momentum it loses; the pieces round the hit come away with a share
    const J = mass * speed * (1 - kept);
    const struck = this.near(at, radius + 0.25);
    if (!struck.includes(hit.piece)) struck.push(hit.piece);
    for (const i of struck) {
      const q = s.pieces[i];
      const body = s.bodies[i];
      if (!body) continue;
      const pos = body.position;
      const dist = Math.hypot(pos[0] - at[0], pos[1] - at[1], pos[2] - at[2]) - Math.min(...q.size) * 0.5;
      if (dist > radius && i !== hit.piece) continue;
      if (q.mat === 'glass') {
        this.site.shatter(i, dir.clone().multiplyScalar(speed * 0.25).toArray() as V3);
        continue;
      }
      if (MATS[q.mat].hardness < 2) broken += q.mat === 'timber' ? s.holding(i).filter((w) => s.strength[w] < 80 * energy && s.cut(w)).length : s.release(i);
      const share = i === hit.piece ? 0.6 : 0.4 / 6;
      const k = Math.min(J * share, s.mass[i] * 14);
      body.applyImpulse([dir.x * k, dir.y * k, dir.z * k], at);
    }
    this.stats.ballHits++;
    this.firstHits.push({ role: p.role, at, shot: b.shot });
    const d = this.fx.sounds.distanceTo(at);
    this.fx.sounds.impact(soundOf(p.mat), energy, d, broken * 8, at);
    this.fx.puff(at, p.mat, 3 + broken);
    this.fx.shake(Math.min(0.3, 4 / (8 + d)));
    if (p.mat === 'steel' || p.mat === 'stone') this.fx.sparks(at, 14, 7);
    // On as a body, from just short of the surface, at what speed it kept
    const back = new THREE.Vector3(...hit.normal).multiplyScalar(BALL.radius + 0.03);
    this.handOver({ pos: new THREE.Vector3(...at).add(back) }, b.vel.clone().multiplyScalar(kept));
  }

  /** A cannonball body (after its first hit) struck another piece: smaller holes. */
  private contact(e: ContactEvent): void {
    if (e.type !== 'begin' || e.impulse < 1.2) return;
    const s = this.site.s;
    const other = s.pieceAt.get(e.a.shape === 'sphere' ? e.b.index : e.a.index);
    if (other === undefined) return;
    const p = s.pieces[other];
    const at = e.point as V3;
    const energy = Math.min(1, e.impulse / 12);
    if (MATS[p.mat].hardness >= 2 || energy < 0.2) return;
    let broken = 0;
    for (const i of this.near(at, 0.2 + 0.3 * energy)) {
      const q = s.pieces[i];
      if (MATS[q.mat].hardness >= 2) continue;
      if (q.mat === 'glass') {
        this.site.shatter(i);
        continue;
      }
      broken += q.mat === 'timber' ? 0 : s.release(i);
    }
    this.fx.sounds.impact(soundOf(p.mat), energy * 0.7, this.fx.sounds.distanceTo(at), broken * 6, at);
    this.fx.puff(at, p.mat, 2 + broken);
  }
}
