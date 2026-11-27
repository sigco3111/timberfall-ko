// What every event looks, sounds and feels like: dust and debris by material, a blast's fireball,
// light and boom, glass, sparks, wood snapping, and the camera's trauma. Sound is layered real
// recordings (audio/sounds.ts, from Brickfall's Sonniss-built set), panned where it happens.

import * as THREE from 'three/webgpu';
import type { At, Material } from '../audio/sounds.ts';
import { Sounds } from '../audio/sounds.ts';
import { Particles } from '../fx/particles.ts';
import type { V3 } from '../physics/builder.ts';
import { type Mat, MATS } from '../physics/materials.ts';
import type { View } from '../render/view.ts';

/** A material's sound (audio/sounds.ts Material). */
export const soundOf = (m: Mat): Material => {
  const s = MATS[m].sound;
  return s === 'wood' ? 'wood' : s === 'glass' ? 'glass' : s === 'metal' ? 'metal' : s === 'plaster' ? 'plaster' : s === 'concrete' ? 'concrete' : 'brick';
};

/** Dust colour of a material, linear. */
function dustOf(m: Mat): THREE.Color {
  // Paler and greyer than the material: dust is fine and catches the light
  const c = new THREE.Color(MATS[m].dust).convertSRGBToLinear();
  const grey = (c.r + c.g + c.b) / 3;
  return c.lerp(new THREE.Color(grey, grey, grey), 0.45).multiplyScalar(0.75);
}

export class Fx {
  readonly sounds = new Sounds();
  readonly particles: Particles;
  /** Camera trauma (0..1): shake is its square, rotating not translating. */
  trauma = 0;
  /** Hit-stop: the world freezes this long (s) on a big hit. */
  hitstop = 0;
  private readonly view: View;
  private readonly wind = new THREE.Vector3(1.4, 2.1, 0);
  /** Weld breaks heard lately (per material, s): a collapse of hundreds is a few cracks, not hundreds. */
  private cracks = new Map<string, number>();
  private dustBudget = 0;
  private clock = 0;
  /** Recent impacts per area (for collapse sets). */
  private impacts: { at: V3; t: number; n: number; mat: Mat }[] = [];

  constructor(view: View) {
    this.view = view;
    this.particles = new Particles(view.renderer, 65536, view.sceneDepth);
    view.smokeScene.add(this.particles.object);
    this.sounds.preload();
    // Profiling: ?nodust spawns no particles (to see what dust costs a collapse)
    if (new URLSearchParams(location.search).has('nodust')) for (const k of ['explosion', 'dust', 'sparks', 'impact', 'smoulder'] as const) (this.particles as unknown as Record<string, () => void>)[k] = () => {};
  }

  get ear(): At {
    return this.sounds.ear;
  }

  update(dt: number, camera: THREE.Camera): void {
    this.clock += dt;
    this.trauma = Math.max(0, this.trauma - dt * 0.9);
    this.dustBudget = Math.min(24, this.dustBudget + dt * 30);
    // (From the lights as they are now: a storm or the night dims them, and the dust with them)
    this.particles.sunColour.value.copy(this.view.sun.color).multiplyScalar((0.5 * this.view.sun.intensity) / 1.05);
    this.particles.skyAmbient.value.copy((this.view.scene.fog as THREE.FogExp2).color).multiplyScalar(0.8 / 0.85);
    this.particles.update(dt, camera, this.view.sunDirection, this.wind);
    this.impacts = this.impacts.filter((i) => this.clock - i.t < 0.6);
  }

  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private dist(at: ArrayLike<number>): number {
    return this.sounds.distanceTo(at as At);
  }

  /** A charge goes off. */
  blast(at: V3, size = 1): void {
    this.particles.explosion(at, 2.2 * size);
    this.particles.sparks(at, 40, 16);
    this.particles.dust([at[0], at[1], at[2]], 12, new THREE.Color(0.36, 0.33, 0.29));
    this.view.flash(at, 900 * size, 0.55);
    this.sounds.charge(this.dist(at), size, at);
    const d = this.dist(at);
    this.shake(Math.min(0.85, 9 / (6 + d)));
    this.view.pulse.value = 1 + 0.6 / (1 + d / 12);
    this.hitstop = Math.max(this.hitstop, d < 20 ? 0.05 : 0);
  }

  /** A weld broke: a crack of the material, a puff of dust. Rate-limited per material. */
  weld(at: V3, a: Mat, b: Mat): void {
    const m = a === 'glass' || b === 'glass' ? 'glass' : MATS[a].hardness >= MATS[b].hardness ? a : b;
    const key = soundOf(m);
    const last = this.cracks.get(key) ?? -1;
    if (this.clock - last > 0.07) {
      this.cracks.set(key, this.clock);
      const d = this.dist(at);
      if (m === 'timber') {
        // Timber splits across the grain: a recorded snap, big ones lower
        this.sounds.play('wood_snap', 0.7, d, { rate: 0.85 + Math.random() * 0.25, send: 0.25, at, spread: 0.08 });
        if (Math.random() < 0.35) this.sounds.creak('wood', 0.95, at);
      } else if (m === 'board') this.sounds.play('hit_wood', 0.3, d, { rate: 1.2, send: 0.12, at, spread: 0.1 }); else if (m === 'steel') this.sounds.creak('steel', 0.9, at);
      else if (m !== 'glass') this.sounds.debrisHit(key, 'S', 4, 1, at);
    }
    if (this.dustBudget > 1 && m !== 'glass' && m !== 'steel') {
      this.dustBudget -= 1;
      this.particles.dust(at, m === 'brick' || m === 'stone' || m === 'plaster' ? 1.6 : 0.8, dustOf(m));
    }
  }

  /** A piece hit something hard enough to hear. */
  impact(at: V3, dv: number, mat: Mat, mass: number): void {
    const tier = mass > 0.25 ? 'L' : mass > 0.03 ? 'M' : 'S';
    // A big timber landing: the recorded beam drop
    if (mat === 'timber' && mass > 0.06 && dv > 3.5) this.sounds.play('beam_drop', Math.min(1, 0.35 + dv * 0.05), this.dist(at), { rate: 1.05 - Math.min(0.2, mass), send: 0.25, at });
    else this.sounds.debrisHit(soundOf(mat), tier, dv, mass * 400, at);
    if (this.dustBudget > 1 && mat !== 'glass' && mat !== 'steel') {
      this.dustBudget -= tier === 'L' ? 2 : 1;
      this.particles.dust(at, Math.min(6, 1 + dv * 0.3 * (tier === 'L' ? 3 : 1)), dustOf(mat));
    }
    if (mat === 'steel' && dv > 5) this.particles.sparks(at, 8, 5);
    // Many impacts close together: a collapse set (one big designed sound, a rumble)
    const near = this.impacts.find((i) => Math.hypot(i.at[0] - at[0], i.at[1] - at[1], i.at[2] - at[2]) < 6);
    if (near) {
      near.n += tier === 'L' ? 4 : 1;
      if (near.n > 14) {
        if (this.sounds.collapseSet(soundOf(mat), near.n * 20, at)) this.shake(Math.min(0.4, 6 / (10 + this.dist(at))));
        near.n = 0;
      }
    } else this.impacts.push({ at, t: this.clock, n: 1, mat });
  }

  /** A pane shattered (several at once are one sound: a blast takes out a row of windows). */
  private lastGlass = -1;
  shatter(at: V3, size: number): void {
    if (this.clock - this.lastGlass < 0.05) return;
    this.lastGlass = this.clock;
    const d = this.dist(at);
    this.sounds.play('glass_break', 0.55, d, { send: 0.2, at, spread: 0.08 });
    this.sounds.glass(Math.max(1, Math.round(size * 6)), d, 1, at);
  }

  /** A frame under load: timber straining as it bends (a plastic weld giving). */
  private lastStrain = -10;
  strain(at: V3, amount: number): void {
    if (this.clock - this.lastStrain < 0.9) return;
    this.lastStrain = this.clock;
    this.sounds.play('strain', Math.min(0.9, 0.35 + amount * 4), this.dist(at), { send: 0.3, at, spread: 0.1, rate: 0.9 + Math.random() * 0.2 });
    this.sounds.creak('wood', 0.85 + Math.min(0.15, amount), at);
    this.particles.dust(at, 1.5, new THREE.Color(0.45, 0.4, 0.33));
  }

  /** The rubble loop and the sense of a collapse under way: call at each readback. */
  rubble(moving: number, at: V3 | null): void {
    this.sounds.rubble(moving, at);
    if (moving > 60 && at) this.shake(Math.min(0.02, moving / 30000) / (1 + this.dist(at) / 25));
  }

  /** Steel sparks (the cutter on steel, the sledge on stone). */
  sparks(at: V3, n = 12, speed = 6): void {
    this.particles.sparks(at, n, speed);
  }

  /** Sawdust (the cutter in timber). */
  sawdust(at: V3): void {
    this.particles.dust(at, 1.2, new THREE.Color(0.55, 0.45, 0.3));
  }

  /** A puff where a tool hit. */
  puff(at: V3, mat: Mat, amount = 2): void {
    this.particles.dust(at, amount, dustOf(mat));
  }
}
