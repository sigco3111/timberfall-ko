// First-person walker. z up. Stands on the ground (terrain.ts height) and on any piece of the
// structure or its rubble: the pieces' poses come from the solver's readback, and the player is
// three stacked spheres pushed out of the pieces' boxes (so it climbs onto low rubble and slides
// along walls without snagging on seams). Bumping into loose pieces nudges them.

import * as THREE from 'three/webgpu';
import type { Structure } from '../physics/structure.ts';
import { terrainHeight } from '../render/view.ts';

export interface Input {
  forward: number;
  right: number;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
}

const RADIUS = 0.32;
const TALL = 1.75;
const LOW = 1.15;
const EYE = 0.12;
const GRAVITY = 22;
const JUMP = 6.8;
const WALK = 5.2;
const RUN = 8.6;
const CREEP = 2.6;
const ACCEL = 14;
const AIR = 4;
const COYOTE = 0.12;
const BUFFER = 0.14;
/** Distance per footstep (m), walking and running. */
const STRIDE = [0.78, 1.15];

export class Player {
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  height = TALL;
  grounded = false;
  /** Steps taken (for footstep sounds): the caller watches it change. */
  steps = 0;
  /** A landing's speed (m/s), set on the frame it lands. */
  landed = 0;
  private stepCarry = 0;
  private coyote = 0;
  private buffered = 0;
  bounds = 60;

  constructor(private readonly s: Structure) {}

  place(x: number, y: number, yaw: number): void {
    this.position.set(x, y, terrainHeight(x, y));
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
  }

  get eye(): THREE.Vector3 {
    return new THREE.Vector3(this.position.x, this.position.y, this.position.z + this.height - EYE);
  }

  /** The way the camera looks. */
  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.cos(this.pitch) * Math.cos(this.yaw), Math.cos(this.pitch) * Math.sin(this.yaw), Math.sin(this.pitch));
  }

  update(dt: number, input: Input): void {
    this.landed = 0;
    const want = input.crouch ? LOW : TALL;
    this.height += (want - this.height) * Math.min(1, dt * 10);
    const speed = input.crouch ? CREEP : input.sprint ? RUN : WALK;
    const fx = Math.cos(this.yaw);
    const fy = Math.sin(this.yaw);
    let wx = fx * input.forward + fy * input.right;
    let wy = fy * input.forward - fx * input.right;
    const l = Math.hypot(wx, wy);
    if (l > 1) {
      wx /= l;
      wy /= l;
    }
    const accel = (this.grounded ? ACCEL : AIR) * dt;
    this.velocity.x += (wx * speed - this.velocity.x) * Math.min(1, accel);
    this.velocity.y += (wy * speed - this.velocity.y) * Math.min(1, accel);
    this.velocity.z -= GRAVITY * dt;
    this.coyote = this.grounded ? COYOTE : this.coyote - dt;
    this.buffered = input.jump ? BUFFER : this.buffered - dt;
    if (this.buffered > 0 && this.coyote > 0) {
      this.velocity.z = JUMP;
      this.buffered = 0;
      this.coyote = 0;
      this.grounded = false;
    }
    const fallSpeed = -this.velocity.z;
    const before = this.position.clone();
    // Substeps so a fast fall never passes through a plank
    const n = Math.max(1, Math.ceil((this.velocity.length() * dt) / 0.15));
    let ground = false;
    for (let k = 0; k < n; k++) {
      this.position.addScaledVector(this.velocity, dt / n);
      ground = this.collide() || ground;
    }
    const floor = terrainHeight(this.position.x, this.position.y);
    if (this.position.z <= floor) {
      this.position.z = floor;
      ground = true;
    }
    if (ground && this.velocity.z <= 0) {
      if (!this.grounded && fallSpeed > 4) this.landed = fallSpeed;
      this.velocity.z = Math.max(this.velocity.z, -1);
    }
    this.grounded = ground && this.velocity.z <= 0.5;
    // Keep to the site
    const r = Math.hypot(this.position.x + 4, this.position.y);
    if (r > this.bounds) {
      this.position.x = -4 + ((this.position.x + 4) / r) * this.bounds;
      this.position.y = (this.position.y / r) * this.bounds;
    }
    if (this.grounded) {
      this.stepCarry += Math.hypot(this.position.x - before.x, this.position.y - before.y);
      const stride = STRIDE[input.sprint ? 1 : 0];
      if (this.stepCarry > stride) {
        this.stepCarry -= stride;
        this.steps++;
      }
    }
  }

  /** Push the player's spheres out of every piece they overlap. True if one held it up. */
  private collide(): boolean {
    const s = this.s;
    let ground = false;
    const p = this.position;
    const spheres = [RADIUS, this.height * 0.5, this.height - RADIUS];
    const c = new THREE.Vector3();
    const local = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const qi = new THREE.Quaternion();
    for (let i = 0; i < s.pieces.length; i++) {
      const piece = s.pieces[i];
      const body = s.bodies[i];
      if (!body || piece.fixed) continue;
      const pos = body.position;
      const reach = Math.max(piece.size[0], piece.size[1], piece.size[2]) * 0.5 + this.height + RADIUS;
      const dx = pos[0] - p.x;
      const dy = pos[1] - p.y;
      if (dx * dx + dy * dy > reach * reach) continue;
      const dz = pos[2] - (p.z + this.height / 2);
      if (Math.abs(dz) > reach) continue;
      const rot = body.rotation;
      q.set(rot[0], rot[1], rot[2], rot[3]);
      qi.copy(q).invert();
      const hx = piece.size[0] / 2;
      const hy = piece.size[1] / 2;
      const hz = piece.size[2] / 2;
      for (const h of spheres) {
        c.set(p.x, p.y, p.z + h);
        local.set(c.x - pos[0], c.y - pos[1], c.z - pos[2]).applyQuaternion(qi);
        const cx = Math.max(-hx, Math.min(hx, local.x));
        const cy = Math.max(-hy, Math.min(hy, local.y));
        const cz = Math.max(-hz, Math.min(hz, local.z));
        let nx = local.x - cx;
        let ny = local.y - cy;
        let nz = local.z - cz;
        let d = Math.hypot(nx, ny, nz);
        if (d >= RADIUS) continue;
        if (d < 1e-5) {
          // The centre is inside the box: out by the nearest face
          const ox = hx - Math.abs(local.x);
          const oy = hy - Math.abs(local.y);
          const oz = hz - Math.abs(local.z);
          if (oz <= ox && oz <= oy) [nx, ny, nz, d] = [0, 0, Math.sign(local.z) || 1, -oz];
          else if (ox <= oy) [nx, ny, nz, d] = [Math.sign(local.x) || 1, 0, 0, -ox];
          else [nx, ny, nz, d] = [0, Math.sign(local.y) || 1, 0, -oy];
        } else {
          nx /= d;
          ny /= d;
          nz /= d;
        }
        const push = RADIUS - d;
        const n = new THREE.Vector3(nx, ny, nz).applyQuaternion(q);
        // Low steps: the bottom sphere rides up onto them rather than stopping
        if (h === spheres[0] && n.z > 0.2) n.set(0, 0, 1);
        p.addScaledVector(n, push);
        const into = this.velocity.dot(n);
        if (into < 0) this.velocity.addScaledVector(n, -into);
        if (n.z > 0.6) ground = true;
        // Nudge what's loose (light pieces only), a fraction of the player's push
        if (into < -0.5 && s.mass[i] < 0.12 && s.holding(i).length === 0) {
          body.applyImpulse([-n.x * 0.08 * -into * s.mass[i] * 10, -n.y * 0.08 * -into * s.mass[i] * 10, 0]);
        }
      }
    }
    return ground;
  }
}
