// The tools in hand, drawn in their own pass (view.ts handScene) with their own near plane, with no
// hands or arms: each is held low in the view with the end you'd hold running off the edge of the
// screen, so it reads as carried. A sledge with an ash handle and a forged head, a charge bundle on
// the right and a plunger blasting machine on the left with their leads trailing off the bottom, a
// riveted iron hand cannon shouldered from the lower right. They sway with the look, bob with the
// walk and breathe at rest; the sledge winds up over the shoulder and strikes forward and down onto
// the crosshair. (The same approach as Brickfall's viewmodel.)

import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ToolId } from './tools.ts';

const std = (color: number, rough: number, metal = 0, extra: Partial<THREE.MeshStandardNodeMaterial> = {}) => Object.assign(new THREE.MeshStandardNodeMaterial({ color, roughness: rough, metalness: metal }), extra);
/** A material from one of the game's Poly Haven sets (textures/<set>_*.webp), tinted, `repeat` times over a unit of UV. */
const loader = new THREE.TextureLoader();
function textured(set: string, tint: number, rough: number, metal = 0, repeat = 1): THREE.MeshStandardNodeMaterial {
  const t = (kind: string, srgb: boolean) => {
    const x = loader.load(`textures/${set}_${kind}.webp`);
    x.wrapS = x.wrapT = THREE.RepeatWrapping;
    x.repeat.set(repeat, repeat);
    x.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return x;
  };
  return new THREE.MeshStandardNodeMaterial({ color: tint, map: t('diff', true), normalMap: t('nor', false), roughnessMap: t('arm', false), roughness: rough, metalness: metal });
}
const ASH = textured('fine_grained_wood', 0xffe2c0, 1, 0, 0.35);
const WALNUT = textured('fine_grained_wood', 0x8a6a55, 0.9, 0, 0.5);
const IRON = textured('rusty_metal_sheet', 0x55504c, 1, 0.75, 0.6);
const STEEL = std(0x8d9196, 0.3, 0.9);
const BRASS = std(0xb08a3a, 0.32, 0.9);
const BLACK = std(0x141414, 0.5);
const RUBBER = std(0x1c1c1c, 0.85);
/** Waxed red paper round each stick, and the scuffed olive paint of an old blasting machine. */
const PAPER = textured('rough_concrete', 0xc23a2a, 1, 0, 0.25);
const KRAFT = textured('rough_concrete', 0xc8a878, 1, 0, 0.3);
const OLIVE = textured('green_metal_rust', 0xb8c0a0, 1, 0.35, 0.5);
const TAPE = std(0x1b1b1b, 0.42);
const WIRE_RED = std(0xa01a14, 0.5);
const WIRE_WHITE = std(0xd8d4c8, 0.55);
const LED = new THREE.MeshStandardNodeMaterial({ color: 0x220000, emissive: 0xff2010, emissiveIntensity: 3 });

function part(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}
const rbox = (w: number, h: number, d: number, r = 0.01) => new RoundedBoxGeometry(w, h, d, 2, r);
const cyl = (r0: number, r1: number, h: number, n = 16) => new THREE.CylinderGeometry(r0, r1, h, n);

/** A wire from `from` along `pts`, as a thin tube. */
function wire(pts: THREE.Vector3[], r: number, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 5, false), mat);
}

/**
 * A charge: four sticks wrapped in red paper, bound by two turns of black tape on a kraft-paper
 * wrap, a blasting cap pushed into the bundle and its two leads curling out. 0.2 m long; its face
 * (+z) goes against the wall. Used in hand and stuck on the mill.
 */
export function chargeModel(withLeds = true): THREE.Group {
  const g = new THREE.Group();
  const stick = cyl(0.021, 0.021, 0.2, 14);
  const SPOTS = [[-0.022, 0.021], [0.022, 0.021], [-0.022, 0.063], [0.022, 0.063]];
  for (const [y, z] of SPOTS) g.add(part(stick, PAPER, 0, y, z, 0, 0, Math.PI / 2));
  // Paper ends: a little paler, crimped
  for (const x of [-0.1, 0.1]) for (const [y, z] of SPOTS) g.add(part(cyl(0.019, 0.016, 0.006, 12), KRAFT, x + Math.sign(x) * 0.003, y, z, 0, 0, Math.PI / 2));
  // The wrap and the tape round it
  g.add(part(cyl(0.05, 0.05, 0.07, 18), KRAFT, 0, 0, 0.042, 0, 0, Math.PI / 2));
  for (const x of [-0.045, 0.045]) g.add(part(cyl(0.052, 0.052, 0.014, 18), TAPE, x, 0, 0.042, 0, 0, Math.PI / 2));
  // The cap and its leads
  g.add(part(cyl(0.006, 0.006, 0.05, 8), STEEL, 0.07, 0.02, 0.07, 0.6, 0, 0));
  g.add(wire([new THREE.Vector3(0.07, 0.035, 0.09), new THREE.Vector3(0.09, 0.07, 0.12), new THREE.Vector3(0.05, 0.1, 0.15), new THREE.Vector3(0.0, 0.08, 0.17)], 0.0028, WIRE_RED));
  g.add(wire([new THREE.Vector3(0.072, 0.03, 0.09), new THREE.Vector3(0.1, 0.06, 0.115), new THREE.Vector3(0.07, 0.11, 0.14), new THREE.Vector3(0.02, 0.1, 0.17)], 0.0028, WIRE_WHITE));
  if (withLeds) {
    const led = part(new THREE.SphereGeometry(0.006, 8, 6), LED, 0.07, 0.022, 0.1);
    led.name = 'led';
    g.add(led);
  }
  return g;
}

// ---- The tools --------------------------------------------------------------------------------

/**
 * The sledge, pivoting where it's held (the group's origin): the handle up its y, running a long
 * way down past the pivot so its end is always off the bottom of the screen, the head across the top
 * with its striking faces fore and aft (z), so pitching it forward drives a face into what's ahead.
 */
function sledge(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(cyl(0.017, 0.022, 1.5), ASH, 0, -0.07, 0));
  g.add(part(rbox(0.09, 0.09, 0.22, 0.012), IRON, 0, 0.66, 0));
  for (const z of [-0.115, 0.115]) g.add(part(cyl(0.047, 0.047, 0.012, 20), STEEL, 0, 0.66, z, Math.PI / 2, 0, 0));
  // A worn black grip band where the top hand would go
  g.add(part(cyl(0.021, 0.021, 0.1), RUBBER, 0, -0.02, 0));
  return g;
}

/** The charge bundle, its leads trailing down out of view (to the blasting machine). */
function chargeHeld(): THREE.Group {
  const g = new THREE.Group();
  const c = chargeModel(false);
  // The bundle stood up, its leads up and back
  c.rotation.set(0, 0, Math.PI / 2);
  c.position.set(0, 0, -0.036);
  c.scale.setScalar(0.85);
  g.add(c);
  // The leads carry on from the cap, curl down behind the bundle and away off the bottom of the view
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  g.add(wire([v(-0.068, 0, 0.108), v(-0.1, -0.06, 0.13), v(-0.07, -0.25, 0.12), v(-0.02, -0.5, 0.1), v(0.02, -0.75, 0.08)], 0.0028, WIRE_RED));
  g.add(wire([v(-0.085, 0.017, 0.108), v(-0.115, -0.05, 0.14), v(-0.085, -0.25, 0.135), v(-0.035, -0.5, 0.115), v(0.0, -0.75, 0.095)], 0.0028, WIRE_WHITE));
  return g;
}

/** The plunger blasting machine, its two firing leads curving down out of view (to the charges). */
function detonator(): THREE.Group {
  const d = new THREE.Group();
  d.add(part(rbox(0.082, 0.11, 0.064, 0.008), OLIVE, 0, 0, 0));
  d.add(part(rbox(0.086, 0.012, 0.068, 0.004), BLACK, 0, 0.05, 0));
  d.add(part(rbox(0.05, 0.026, 0.002, 0.001), BRASS, 0, 0.0, -0.033));
  d.add(part(cyl(0.006, 0.006, 0.1, 10), STEEL, 0, 0.1, 0));
  d.add(part(cyl(0.011, 0.011, 0.11, 12), WALNUT, 0, 0.15, 0, 0, 0, Math.PI / 2));
  for (const x of [-0.028, 0.028]) d.add(part(cyl(0.007, 0.007, 0.014, 10), BRASS, x, 0.067, 0.025));
  // The firing line: two leads out of the terminals, over the back and down, away past the bottom edge
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  d.add(wire([v(-0.028, 0.072, 0.025), v(-0.04, 0.09, 0.07), v(-0.07, 0.02, 0.12), v(-0.06, -0.3, 0.16), v(-0.03, -0.75, 0.18)], 0.0028, WIRE_RED));
  d.add(wire([v(0.028, 0.072, 0.025), v(0.01, 0.1, 0.07), v(-0.06, 0.03, 0.125), v(-0.05, -0.3, 0.17), v(-0.015, -0.75, 0.19)], 0.0028, WIRE_WHITE));
  return d;
}

/**
 * The hand cannon, shouldered: the barrel along -z, a short pistol grip under the breech, and a
 * walnut stock running back and down from the breech to the shoulder, out of view.
 */
function cannon(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(cyl(0.05, 0.058, 0.62, 28), IRON, 0, 0, -0.18, Math.PI / 2, 0, 0));
  for (const z of [-0.46, -0.24, 0.04]) g.add(part(new THREE.TorusGeometry(0.059, 0.0105, 10, 28), BRASS, 0, 0, z));
  g.add(part(cyl(0.038, 0.038, 0.02, 24), BLACK, 0, 0, -0.495, Math.PI / 2, 0, 0));
  g.add(part(new THREE.SphereGeometry(0.052, 20, 14), IRON, 0, 0, 0.13));
  g.add(part(rbox(0.035, 0.04, 0.035, 0.006), BRASS, 0, 0.065, 0.05));
  // The stock: from under the breech back and down past the shoulder
  const from = new THREE.Vector3(0, -0.03, 0.1);
  const to = new THREE.Vector3(0, -0.3, 0.75);
  const stock = part(rbox(0.05, 0.075, from.distanceTo(to), 0.016), WALNUT, 0, 0, 0);
  stock.position.copy(from).add(to).multiplyScalar(0.5);
  stock.lookAt(stock.position.clone().add(to.clone().sub(from)));
  g.add(stock);
  // A short pistol grip and its trigger guard
  g.add(part(rbox(0.032, 0.11, 0.04, 0.01), WALNUT, 0, -0.1, 0.12, 0.35, 0, 0));
  g.add(part(new THREE.TorusGeometry(0.022, 0.004, 6, 16, Math.PI), BRASS, 0, -0.055, 0.075, 0, Math.PI / 2, Math.PI));
  return g;
}

// ---- Poses ------------------------------------------------------------------------------------

interface Pose {
  p: THREE.Vector3;
  r: THREE.Vector3;
}
const pose = (x: number, y: number, z: number, rx: number, ry: number, rz: number): Pose => ({ p: new THREE.Vector3(x, y, z), r: new THREE.Vector3(rx, ry, rz) });
const mixPose = (a: Pose, b: Pose, t: number): Pose => ({ p: a.p.clone().lerp(b.p, t), r: a.r.clone().lerp(b.r, t) });
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * The sledge, pivoting where it's held: at rest low on the right, the head up by the shoulder and
 * the handle running off the bottom of the screen; wound up back over the shoulder; the strike a fast
 * arc forward and down that puts a face of the head on the crosshair at the moment of impact
 * (SWING_HIT s after release, when tools.ts lands the blow); a short follow-through; a smooth
 * recovery. Every phase starts where the last ended: no snaps.
 */
const SLEDGE = {
  idle: pose(0.24, -0.3, -0.66, 0.1, 0, -0.62),
  wound: pose(0.36, -0.3, -0.48, 0.95, 0.15, -0.62),
  hit: pose(0.06, -0.32, -0.5, -1.2, 0, 0),
  follow: pose(0.05, -0.4, -0.52, -1.48, 0, 0.03),
};
export const SWING_HIT = 0.12;
const FOLLOW_END = 0.22;
const RECOVER_END = 0.6;

/** Where each other tool sits (its group's pose). */
const REST: Record<'chargeRight' | 'chargeLeft' | 'cannon', Pose> = {
  chargeRight: pose(0.25, -0.22, -0.58, 0.25, -0.3, 0.1),
  chargeLeft: pose(-0.25, -0.23, -0.58, 0.3, 0.35, -0.08),
  cannon: pose(0.24, -0.17, -0.52, 0.04, 0.07, 0),
};
// (Tuning: ?cannonpose=x,y,z,rx,ry,rz)
const cp = new URLSearchParams(location.search).get('cannonpose');
if (cp) {
  const v = cp.split(',').map(Number);
  REST.cannon = pose(v[0], v[1], v[2], v[3], v[4], v[5]);
}

export class ViewModel {
  private current: ToolId = 'sledge';
  private switchT = 1;
  private bobT = 0;
  private sway = new THREE.Vector2();
  private readonly root = new THREE.Group();
  private readonly sledge = sledge();
  private readonly chargeRight = chargeHeld();
  private readonly chargeLeft = detonator();
  private readonly cannon = cannon();
  /** The sledge's pose at the moment of release, so the strike starts from where the wind-up was. */
  private released: Pose = SLEDGE.idle;
  private lastSwing = -1;
  private lastWind = 0;
  /** Exposed for the frame-stepped swing check: the sledge head's place in view (hand camera). */
  readonly head = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.root.add(this.sledge, this.chargeRight, this.chargeLeft, this.cannon);
    scene.add(this.root);
    this.show();
  }

  private show(): void {
    this.sledge.visible = this.current === 'sledge';
    this.chargeRight.visible = this.chargeLeft.visible = this.current === 'charge';
    this.cannon.visible = this.current === 'cannon';
  }

  set(tool: ToolId): void {
    if (tool === this.current) return;
    this.current = tool;
    this.switchT = 0;
    this.show();
  }

  private apply(g: THREE.Object3D, p: Pose, offset: THREE.Vector3, tilt = new THREE.Vector3()): void {
    g.position.copy(p.p).add(offset);
    g.rotation.set(p.r.x + tilt.x, p.r.y + tilt.y, p.r.z + tilt.z);
  }

  /** The sledge's pose for a wind-up `wind` (0..1) and a swing `swing` s after release (-1: none). */
  private sledgePose(wind: number, swing: number): Pose {
    if (swing < 0) return mixPose(SLEDGE.idle, SLEDGE.wound, smooth(wind));
    if (swing < SWING_HIT) {
      // Accelerating into the blow
      const t = swing / SWING_HIT;
      return mixPose(this.released, SLEDGE.hit, t * t);
    }
    if (swing < FOLLOW_END) return mixPose(SLEDGE.hit, SLEDGE.follow, smooth((swing - SWING_HIT) / (FOLLOW_END - SWING_HIT)));
    return mixPose(SLEDGE.follow, SLEDGE.idle, smooth(Math.min(1, (swing - FOLLOW_END) / (RECOVER_END - FOLLOW_END))));
  }

  /**
   * `look` the mouse's movement this frame (px), `speed` the walk (m/s), `wind` the sledge's
   * wind-up, `swing` its swing time (s, -1 none), `kick` recoil (0..1).
   */
  update(dt: number, look: { x: number; y: number }, speed: number, wind: number, swing: number, kick: number, time: number): void {
    this.switchT = Math.min(1, this.switchT + dt * 4);
    this.bobT += dt * (1.6 + speed * 1.1);
    this.sway.x += (-look.x * 0.0006 - this.sway.x) * Math.min(1, dt * 10);
    this.sway.y += (look.y * 0.0006 - this.sway.y) * Math.min(1, dt * 10);
    const bob = Math.min(1, speed / 6);
    // Carried: a step's bob and sway while walking, a slow breath at rest, a lag behind the look
    const breath = Math.sin(time * 1.7) * 0.004;
    const offset = new THREE.Vector3(
      Math.sin(this.bobT) * 0.012 * bob + this.sway.x,
      Math.abs(Math.cos(this.bobT)) * 0.016 * bob + this.sway.y + breath - (1 - smooth(this.switchT)) * 0.35,
      0,
    );
    const tilt = new THREE.Vector3(this.sway.y * 1.5 + breath * 1.5, this.sway.x * 1.5, Math.sin(this.bobT) * 0.02 * bob + Math.sin(time * 1.1) * 0.006);
    if (this.current === 'sledge') {
      if (swing >= 0 && this.lastSwing < 0) this.released = mixPose(SLEDGE.idle, SLEDGE.wound, smooth(this.lastWind));
      this.lastSwing = swing;
      this.lastWind = wind;
      const p = this.sledgePose(wind, swing);
      // The impact jolts it back a touch, then it settles
      const jolt = swing >= SWING_HIT && swing < FOLLOW_END ? Math.sin(((swing - SWING_HIT) / (FOLLOW_END - SWING_HIT)) * Math.PI) * 0.02 : 0;
      offset.z += jolt;
      // (no look tilt mid-swing: the blow has to land on the crosshair)
      this.apply(this.sledge, p, offset, swing >= 0 ? new THREE.Vector3() : tilt);
      this.sledge.updateMatrixWorld(true);
      this.sledge.localToWorld(this.head.set(0, 0.66, -0.115));
    } else if (this.current === 'charge') {
      this.apply(this.chargeRight, REST.chargeRight, offset.clone().add(new THREE.Vector3(0, 0, kick * 0.08)), tilt);
      this.apply(this.chargeLeft, REST.chargeLeft, offset.clone().multiply(new THREE.Vector3(-1, 1, 1)), tilt.clone().multiply(new THREE.Vector3(1, -1, -1)));
    } else {
      this.apply(this.cannon, REST.cannon, offset.clone().add(new THREE.Vector3(0, 0, kick * 0.12)), tilt);
      this.cannon.rotation.x += kick * 0.25;
    }
  }
}
