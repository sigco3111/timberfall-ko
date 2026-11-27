// Physics lab: the mill in flat colours, an orbit camera and test hooks (window.__t), for tuning
// the welds headless. Not shipped (lab.html is not in the build).
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BodyMesh, recommendedLimits } from 'three-avbd';
import { buildBridge } from '../level/bridge.ts';
import { LEVEL } from '../level/level.ts';
import { buildMill } from '../level/mill.ts';
import { buildWalls } from './wall.ts';
import { Structure } from '../physics/structure.ts';
import type { Mat } from '../physics/materials.ts';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGPURenderer({ antialias: true, requiredLimits: await recommendedLimits() });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
await renderer.init();
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb3c8);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 500);
camera.up.set(0, 0, 1);
camera.position.set(...(q.has('wall') ? [30, -70, 30] : LEVEL === 'bridge' ? [9, -24, 3] : [14, -26, 12]) as [number, number, number]);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(...(LEVEL === 'bridge' ? [0, 0, -2.5] : [-2, 0, 4]) as [number, number, number]);
scene.add(new THREE.HemisphereLight(0xdde8ff, 0x403020, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.position.set(-10, -20, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 100 });
scene.add(sun);

const mill = q.has('wall') ? buildWalls(Number(q.get('wall'))) : LEVEL === 'bridge' ? buildBridge() : buildMill();
const b = mill.builder;
const s = await Structure.create(b, { renderer, spare: 500, marginScale: Number(q.get('m') ?? 1), floorScale: Number(q.get('f') ?? 1), rules: q.has('rules') ? JSON.parse(q.get('rules')!) : undefined, iterations: q.has('it') ? Number(q.get('it')) : undefined, settle: q.has('settle') ? Number(q.get('settle')) : undefined });
const cal = { loads: s.loadLin.map((v, i) => Math.max(v, s.loadAng[i])), ms: s.settleMs };
const world = s.world;
const COL: Record<Mat, number> = { timber: 0x8a6440, board: 0xb08a5a, brick: 0xa4553a, stone: 0xb8ad98, glass: 0x9fd4e8, steel: 0x55606a, tile: 0x9a4a32, plaster: 0xe8e0d0, ground: 0x5d6b3a };
const mesh = new BodyMesh(world, { bodies: 'box', material: new THREE.MeshStandardNodeMaterial({ roughness: 0.8 }) });
mesh.castShadow = mesh.receiveShadow = true;
s.pieces.forEach((p, i) => s.bodies[i] && mesh.setColor(s.bodies[i]!, COL[p.mat]));
scene.add(mesh);
const balls = new BodyMesh(world, { bodies: 'sphere', material: new THREE.MeshStandardNodeMaterial({ color: 0x222222, metalness: 0.6, roughness: 0.3 }) });
scene.add(balls);

const all = s.bodies.filter((x): x is NonNullable<typeof x> => !!x);
world.track(all);
world.readbackEvery = 6;
const breaks: number[] = [];
const brokenKinds: Record<string, number> = {};
const firstBreaks: string[] = [];
world.onBreak((j) => {
  const i = s.markBroken(j);
  breaks.push(world.stepCount);
  if (i >= 0) {
    const w = s.welds[i];
    // Panes shatter when their putty goes (the game replaces them with shards)
    for (const k of [w.a, w.b]) if (s.pieces[k].mat === 'glass' && s.bodies[k]) {
      s.release(k);
      s.bodies[k]!.remove();
      s.bodies[k] = null;
    }
    brokenKinds[w.kind] = (brokenKinds[w.kind] ?? 0) + 1;
    if (firstBreaks.length < 12) firstBreaks.push(`${world.stepCount} ${w.kind} ${s.pieces[w.a].role}-${s.pieces[w.b].role} str ${s.strength[i].toFixed(2)} load ${cal?.loads[i].toFixed(2)} f ${j.force.linear.toFixed(2)}/${j.force.angular.toFixed(2)}`);
  }
});

/** Pieces displaced from where they were built (m) or turned (rad). */
function displaced(group?: string, metres = 0.5): { moved: number; total: number } {
  let moved = 0;
  let total = 0;
  s.pieces.forEach((p, i) => {
    if (p.fixed || (group && p.group !== group)) return;
    total++;
    const pos = s.position(i);
    if (Math.hypot(pos[0] - p.pos[0], pos[1] - p.pos[1], pos[2] - p.pos[2]) > metres) moved++;
  });
  return { moved, total };
}
const kinds: Record<string, number> = {};
b.welds.forEach((w) => (kinds[w.kind] = (kinds[w.kind] ?? 0) + 1));
const loadsByKind: Record<string, number[]> = {};
if (cal) b.welds.forEach((w, i) => (loadsByKind[w.kind] ??= []).push(cal.loads[i]));
const pct = (a: number[], p: number) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * p)] ?? 0;
const loadStats = Object.fromEntries(Object.entries(loadsByKind).map(([k, a]) => [k, { n: a.length, p50: +pct(a, 0.5).toFixed(3), p90: +pct(a, 0.9).toFixed(3), max: +Math.max(...a).toFixed(3) }]));

let frames = 0;
let fpsT = performance.now();
let fps = 0;
let paused = q.has('paused');
const clock = new THREE.Clock();
const stepMs: number[] = [];
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!paused) {
    const t = performance.now();
    s.update(dt);
    stepMs.push(performance.now() - t);
    if (stepMs.length > 120) stepMs.shift();
  }
  controls.update();
  renderer.render(scene, camera);
  frames++;
  const now = performance.now();
  if (now - fpsT > 1000) {
    fps = (frames * 1000) / (now - fpsT);
    frames = 0;
    fpsT = now;
    const d = displaced('mill');
    const tw = displaced('tower');
    (document.getElementById('info') as HTMLElement).textContent = `pieces ${s.pieces.length} welds ${s.welds.length} fps ${fps.toFixed(0)} broken ${s.broken}\nmill displaced ${d.moved}/${d.total} tower ${tw.moved}/${tw.total}\ncalibration ${cal?.ms.toFixed(0)} ms`;
  }
});

function ids(role: string, f: (p: (typeof s.pieces)[number]) => boolean = () => true): number[] {
  return s.pieces.filter((p) => p.role === role && f(p)).map((p) => p.id);
}
Object.assign(window, {
  __t: {
    s,
    world,
    b,
    get fps() {
      return fps;
    },
    /** How far anything has moved from where it was built (m), how fast anything is going (m/s), and by group. */
    drift: () => {
      let far = 0;
      let fast = 0;
      let who = -1;
      s.pieces.forEach((p, i) => {
        const body = s.bodies[i];
        if (p.fixed || !body) return;
        const pos = body.position;
        const d = Math.hypot(pos[0] - p.pos[0], pos[1] - p.pos[1], pos[2] - p.pos[2]);
        if (d > far) {
          far = d;
          who = i;
        }
        const v = body.velocity;
        fast = Math.max(fast, Math.hypot(v[0], v[1], v[2]));
      });
      const groups: Record<string, { moved: number; total: number }> = {};
      for (const g of new Set(s.pieces.map((p) => p.group))) groups[g] = displaced(g);
      return { far: +far.toFixed(4), fast: +fast.toFixed(4), who: who >= 0 ? `${s.pieces[who].role} @ ${s.pieces[who].pos.map((v) => v.toFixed(1))}` : '', groups, broken: s.broken, step: world.stepCount, fps: Math.round(fps) };
    },
    stats: () => ({ brokenKinds, firstBreaks, pieces: s.pieces.length, welds: s.welds.length, kinds, loadStats, broken: s.broken, mill: displaced('mill'), tower: displaced('tower'), step: world.stepCount, fps, calMs: cal?.ms }),
    ids,
    /** Loads, strengths and yields of the welds of these pieces. */
    weldInfo: (list: number[]) => list.flatMap((k) => s.weldsOf[k].map((i) => ({ i, kind: s.welds[i].kind, a: s.pieces[s.welds[i].a].role, b: s.pieces[s.welds[i].b].role, lin: +s.loadLin[i].toFixed(2), ang: +s.loadAng[i].toFixed(2), str: +s.strength[i].toFixed(2), yld: +s.yieldAt[i].toFixed(2), held: !!s.joints[i], bend: +(s.joints[i]?.bend ?? -1).toFixed(3), f: s.joints[i] ? [+s.joints[i]!.force.linear.toFixed(1), +s.joints[i]!.force.angular.toFixed(2)] : null }))),
    /** Remove pieces outright (as a saw cut through each would). */
    remove: (list: number[]) => list.forEach((i) => {
      s.release(i);
      s.bodies[i]?.remove();
      s.bodies[i] = null;
    }),
    release: (list: number[]) => list.forEach((i) => s.release(i)),
    fire: (from: number[], to: number[], speed = 40, radius = 0.35, density = 8) => {
      const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
      const l = Math.hypot(...d);
      world.addSphere({ radius, density, position: from as [number, number, number], velocity: d.map((v) => (v / l) * speed) as [number, number, number] });
    },
    look: (p: number[], t: number[]) => {
      camera.position.set(p[0], p[1], p[2]);
      controls.target.set(t[0], t[1], t[2]);
    },
    pause: (v: boolean) => (paused = v),
    /** A charge: welds within r cut, bodies within 2r thrown out (impulse falls off with distance). */
    blast: (at: number[], r = 1.4, power = 1) => {
      let cut = 0;
      s.pieces.forEach((p, i) => {
        const body = s.bodies[i];
        if (!body || p.fixed) return;
        const pos = s.position(i);
        const d = [pos[0] - at[0], pos[1] - at[1], pos[2] - at[2]];
        const l = Math.hypot(...d);
        if (l < r) cut += s.release(i);
        if (l < 2 * r) {
          const m = s.mass[i];
          const k = power * 6 * m * (1 - l / (2 * r)) ** 2;
          body.applyImpulse([(d[0] / (l || 1)) * k, (d[1] / (l || 1)) * k, (d[2] / (l || 1)) * k + k * 0.3]);
        }
      });
      return cut;
    },
    breaks,
  },
});
