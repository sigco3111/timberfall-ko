// Timberfall: first-person demolition of a timber-framed mill on three-avbd's GPU rigid bodies.
// Boot, the loop, input and the job (the clock, the stars, the results).

import * as THREE from 'three/webgpu';
import { lap } from './dev/laps.ts';
import { Disasters, TIME_NAME } from './disasters/index.ts';
import { Fx } from './game/fx.ts';
import { Hud, PAD_KEYS } from './game/hud.ts';
import { Pad } from './game/pad.ts';
import { Player } from './game/player.ts';
import { Site } from './game/site.ts';
import { isDisaster, JOB_TOOLS, LIMITS, type ToolId, TOOLS, Tools } from './game/tools.ts';
import { chargeModel, ViewModel } from './game/viewmodel.ts';
import { BRIDGE, BRIDGE_CLEAN, BRIDGE_STARS } from './level/bridge.ts';
import { DISASTERS, goLevel, goMode, LEVEL, LEVEL_INDEX, LEVELS, NEXT_LEVEL } from './level/level.ts';
import { SITE } from './level/mill.ts';
import { View } from './render/view.ts';

const q = new URLSearchParams(location.search);
/**
 * ?patch-test=1: Patch's test opens the game with it, and looks on the console for "pass <name>"
 * or "fail <name>: why" for each name in patch.json's test.checks. With it the game plays the job
 * by itself (the self-test in boot, below) and takes no input from keys, the mouse or a pad:
 * the test sends its own, and a real pad on the PC would be read too. Nothing here runs without it.
 */
const PATCH_TEST = q.has('patch-test');
const TIME = 180;
/**
 * The tools on the bar: the job's three, or in the Disasters mode all of them (no fire on the bridge:
 * nothing there burns).
 */
const BAR: ToolId[] = DISASTERS ? TOOLS.filter((t) => t !== 'fire' || LEVEL !== 'bridge') : JOB_TOOLS;
const STARS: [number, number, number] = LEVEL === 'bridge' ? BRIDGE_STARS : [0.5, 0.75, 0.92];

const loading = document.getElementById('loading') as HTMLElement;
const fill = loading.querySelector('.f') as HTMLElement;
const phase = loading.querySelector('.s') as HTMLElement;
const progress = (share: number, text?: string) => {
  fill.style.width = `${Math.round(share * 100)}%`;
  if (text) phase.textContent = text;
};
function fail(e: unknown): void {
  console.warn(e);
  const msg = e instanceof Error ? e.message : String(e);
  (loading.querySelector('.e') as HTMLElement).innerHTML = `Timberfall은 WebGPU가 필요합니다. 방앗간의 모든 조각이 그래픽 카드에서 계산되는 강체이기 때문입니다. Windows의 Chrome·Edge 113 이상, Safari 26, Firefox 141 이상에서 실행됩니다.<br><small>${msg}</small>`;
  phase.textContent = '시작할 수 없습니다';
}

async function boot(): Promise<void> {
  const hud = new Hud(BAR);
  if (!(navigator as Navigator & { gpu?: unknown }).gpu) throw new Error('This browser has no WebGPU');
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  hud.visible(false);
  const view = new View(canvas);
  view.setSize(innerWidth, innerHeight);
  progress(0.05, 'GPU를 시작하는 중…');
  await view.init((s) => progress(0.05 + 0.25 * s, '마당에 조명을 켜는 중…'));
  progress(0.3, '방앗간을 짓는 중…');
  const site = await Site.create(view, (s) => progress(0.3 + 0.55 * s, s < 0.2 ? '방앗간을 짓는 중…' : '안정시키는 중…'));
  // (A breath between the heavy parts of setting up, so none of them adds to the next's hold on the page)
  const breathe = () => new Promise((r) => setTimeout(r));
  await breathe();
  const fx = new Fx(view);
  await breathe();
  const tools = new Tools(site, fx, view.scene);
  const disasters = new Disasters(site, view, fx);
  tools.disasters = disasters;
  // (No counting charges and cannonballs where there's no score)
  if (DISASTERS) tools.chargesLeft = tools.ballsLeft = 99;
  await breathe();
  const player = new Player(site.s);
  if (LEVEL === 'bridge') player.place(BRIDGE.spawn[0], BRIDGE.spawn[1], BRIDGE.spawnYaw);
  else player.place(SITE.spawn[0], SITE.spawn[1], Math.PI / 2 + SITE.spawnYaw);
  player.pitch = LEVEL === 'bridge' ? 0.12 : 0.08;
  await breathe();
  const vm = new ViewModel(view.handScene);
  await breathe();
  // The renderer is on WebGPU and the solver has built and settled the level on it
  if (PATCH_TEST) console.log('pass webgpu');
  /** Welds that have broken under load (not cut by a tool), for the self-test. */
  let snapped = 0;
  site.events = {
    onWeld: (at, a, b) => {
      snapped++;
      fx.weld(at, a, b);
    },
    onImpact: (at, dv, mat, mass) => fx.impact(at, dv, mat, mass),
    onShatter: (at, size) => fx.shatter(at, size),
    onStrain: (at, amount) => fx.strain(at, amount),
  };

  // ---- The job
  const game = {
    state: 'title' as 'title' | 'play' | 'paused' | 'end' | 'free',
    time: TIME,
    stars: 0,
    mill: 0,
    tower: false,
    roof: false,
    endAt: -1,
    elapsed: 0,
    fps: [] as number[],
    /** Pieces the hanging check let fall (it should stay 0). */
    dropped: 0,
  };

  // ---- Input
  const keys = new Set<string>();
  const look = { x: 0, y: 0 };
  let held = false;
  let pressed = false;
  let released = false;
  let detonate = false;
  let alt = false;
  let timeKey = false;
  const SENS = 0.0021;
  const locked = () => document.pointerLockElement === canvas;
  const lock = () => {
    const p = canvas.requestPointerLock?.() as Promise<void> | undefined;
    if (p && typeof p.catch === 'function') p.catch(() => {});
  };
  addEventListener('keydown', (e) => {
    if (PATCH_TEST) return;
    keys.add(e.code);
    if (game.state !== 'play' && game.state !== 'free') return;
    const n = Number(e.key);
    if (n >= 1 && n <= BAR.length) tools.select(BAR[n - 1]);
    if (e.code === 'KeyQ') detonate = true;
    if (e.code === 'KeyE') alt = true;
    if (e.code === 'KeyT' && DISASTERS) timeKey = true;
    if (e.code === 'KeyR') restart();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', (e) => {
    if (PATCH_TEST || (game.state !== 'play' && game.state !== 'free')) return;
    if (!locked()) {
      lock();
      return;
    }
    if (e.button === 0) {
      held = true;
      pressed = true;
    }
    if (e.button === 2) detonate = true;
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0 && held) {
      held = false;
      released = true;
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mousemove', (e) => {
    if (!locked()) return;
    look.x += e.movementX;
    look.y += e.movementY;
  });
  addEventListener(
    'wheel',
    (e) => {
      if (PATCH_TEST || (game.state !== 'play' && game.state !== 'free')) return;
      const k = BAR.indexOf(tools.current);
      tools.select(BAR[(k + (e.deltaY > 0 ? 1 : BAR.length - 1)) % BAR.length]);
    },
    { passive: true },
  );
  document.addEventListener('pointerlockchange', () => {
    if (!locked() && !q.has('autostart')) pause();
  });
  /** Losing the pointer lock pauses, and so does Start on a pad, which has no lock to lose. */
  function pause(): void {
    if (PATCH_TEST || (game.state !== 'play' && game.state !== 'free')) return;
    const was = game.state;
    game.state = 'paused';
    held = false;
    hud.paused(
      () => {
        game.state = was;
        lock();
      },
      () => restart(),
      () => goMode(false),
    );
    if (locked()) document.exitPointerLock?.();
  }
  const pad = new Pad();
  let padWords = false;
  addEventListener('resize', () => view.setSize(innerWidth, innerHeight));

  function restart(): void {
    const u = new URL(location.href);
    u.searchParams.set('go', '1');
    location.href = u.toString();
  }

  function start(): void {
    // (The Disasters mode has no job to time or score: it starts where a finished job goes on, free)
    game.state = DISASTERS ? 'free' : 'play';
    hud.visible(true);
    fx.sounds.resume();
    fx.sounds.music(true);
    lock();
    hud.toast(LEVELS[LEVEL_INDEX].name, DISASTERS ? '재해 모드' : LEVEL === 'bridge' ? '상판을 떨어뜨리세요' : '무너뜨리세요');
  }

  function results(): void {
    game.state = 'end';
    document.exitPointerLock?.();
    hud.end(
      { stars: game.stars, mill: game.mill, tower: game.tower, welds: site.s.broken, time: TIME - game.time, charges: LIMITS.charges - tools.chargesLeft, balls: LIMITS.balls - tools.ballsLeft },
      () => {
        game.state = 'free';
        lock();
      },
      () => restart(),
      () => goLevel(NEXT_LEVEL.id),
    );
  }

  /** The score, from the last readback. */
  function judge(): void {
    if (LEVEL === 'bridge') {
      // The bridge: how much of the span is down in the beck
      game.mill = site.share('span');
      // The third star is for a clean job: the span down with few charges and cannonballs
      const used = LIMITS.charges - tools.chargesLeft + LIMITS.balls - tools.ballsLeft;
      game.tower = used <= BRIDGE_CLEAN;
      const stars = (game.mill >= STARS[0] ? 1 : 0) + (game.mill >= STARS[1] ? 1 : 0) + (game.mill >= STARS[2] && game.tower ? 1 : 0);
      if (stars > game.stars && game.state === 'play') {
        hud.toast('★'.repeat(stars), stars === 3 ? '완전 철거' : stars === 2 ? '별 두 개' : '별 한 개');
        fx.sounds.blip(660, 0.06, 0.12);
        fx.sounds.blip(990, 0.05, 0.16);
        if (stars === 3) game.endAt = game.elapsed + 5;
      }
      game.stars = Math.max(game.stars, stars);
      hud.job(game.mill, game.tower);
      hud.shots(used);
      return;
    }
    game.mill = site.share('mill');
    const tankFloor = site.mill.tank[0];
    const tz = site.s.position(tankFloor)[2];
    game.tower = tz < 4.5;
    const stars = (game.mill >= STARS[0] ? 1 : 0) + (game.mill >= STARS[1] && game.tower ? 1 : 0) + (game.mill >= STARS[2] && game.tower ? 1 : 0);
    if (stars > game.stars && game.state === 'play') {
      hud.toast('★'.repeat(stars), stars === 3 ? '완전 철거' : stars === 2 ? '별 두 개' : '별 한 개');
      fx.sounds.blip(660, 0.06, 0.12);
      fx.sounds.blip(990, 0.05, 0.16);
      if (stars === 3) game.endAt = game.elapsed + 5;
    }
    game.stars = Math.max(game.stars, stars);
    // The tank through the roof
    const tp = site.s.position(tankFloor);
    if (!game.roof && Math.abs(tp[0]) < 6.5 && Math.abs(tp[1]) < 4.5 && tp[2] < 7.5) {
      game.roof = true;
      hud.toast('지붕 관통', '물탱크가 방앗간 위로 떨어졌습니다');
    }
    hud.job(game.mill, game.tower);
  }

  // ---- Warm up behind the loader: draw every material once (shader compiles), effects included
  progress(0.9, '준비 운동 중…');
  const warm = site.addBall([0, 0, -40], [0, 0, 0], 0.2, 7.8);
  site.warmShard();
  const warmCharge = chargeModel();
  warmCharge.position.copy(player.eye).add(new THREE.Vector3(0, 6, 0));
  view.scene.add(warmCharge);
  fx.particles.explosion([0, -60, -8], 1);
  fx.particles.dust([0, -60, -8], 2);
  fx.particles.sparks([0, -60, -8], 4, 3);
  // A part of the scene a frame, and a tool a frame: drawn all at once for the first time, every
  // texture is sent to the GPU and every shader compiled in one frame, which held the page's main
  // thread for 2.5 to 4 s (Patch's test counts 3 s as the game not responding)
  const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
  const drawOnce = async (tool: ToolId): Promise<void> => {
    vm.set(tool);
    vm.update(0.016, { x: 0, y: 0 }, 0, 0, -1, 0, 0);
    view.camera.position.copy(player.eye);
    view.camera.lookAt(...(LEVEL === 'bridge' ? BRIDGE.centre : ([0, 0, 4] as [number, number, number])));
    fx.update(0.016, view.camera);
    view.render(0.016);
    await nextFrame();
  };
  const parts = view.scene.children.filter((o) => o.visible && !(o as THREE.Light).isLight);
  for (const o of parts) o.visible = false;
  await nextFrame();
  view.handScene.visible = false;
  view.smokeScene.visible = false;
  await drawOnce(TOOLS[0]);
  // (The disasters' own first draws and passes with it: the rain, the wind's forces, the weld strengths)
  disasters.warm(true);
  view.smokeScene.visible = true;
  await drawOnce(TOOLS[0]);
  view.handScene.visible = true;
  for (let k = 0; k < parts.length; k += 3) {
    for (const o of parts.slice(k, k + 3)) o.visible = true;
    await drawOnce(TOOLS[0]);
  }
  for (const t of TOOLS) await drawOnce(t);
  disasters.warm(false);
  warm?.remove();
  view.scene.remove(warmCharge);
  vm.set('sledge');
  progress(1, '준비 완료');
  loading.classList.add('done');

  if (q.has('go') || q.has('autostart')) start();
  else hud.title(() => start(), () => goLevel(NEXT_LEVEL.id), () => goMode(!DISASTERS));
  // Under Patch's test the title stays up for a second and a half, then its own Start button is pressed
  if (PATCH_TEST) setTimeout(() => document.querySelector<HTMLElement>('#card #start')?.click(), 1500);

  // ---- ?patch-test=1: the game plays the job by itself, with the real tools, and says what happened.
  // Called every frame of play, before the player and the tools take the frame's input: each step
  // puts the player somewhere, aims, and sets the same press or detonate a click or a key would.
  // Every line is logged once, and only when it is so:
  //   welds-break  welds have snapped under load (beyond those the charges cut)
  //   collapse     a fifth of the level has come down (Site.share)
  //   score        the job card's score, the share brought down, is above zero
  //   frame-rate   the frames drawn over the whole run, a second, are 20 or more
  // (webgpu is logged above, once the level stands in the solver.) Anything not so 40 s after the
  // charges go is logged as failed, with why, so a broken build ends the test and doesn't stall it.
  const aimAt = (p: number[]): void => {
    const e = player.eye;
    const d = new THREE.Vector3(p[0] - e.x, p[1] - e.y, p[2] - e.z).normalize();
    player.yaw = Math.atan2(d.y, d.x);
    player.pitch = Math.asin(d.z);
  };
  // Where the charges go (stand at x, y; aim at a point), where to watch from, and what the cannon shoots at
  const PLAN = LEVEL === 'bridge'
    ? { group: 'span', charges: [[-3.2, 0, -4.75, 0, -3.3]], watch: [-2.5, -15.5, 0, 0, -2.3], shot: [0, 1.2, -0.82] }
    : { group: 'mill', charges: [[-5.4, -6.36, -6, -4.16, 1.6], [-2.4, -6.36, -3, -4.16, 1.6], [0.6, -6.36, 0, -4.16, 1.6], [3.6, -6.36, 3, -4.16, 1.6]], watch: [4, -20, -5, 0, 4], shot: [-1.5, -4.1, 5.3] };
  const run = { began: 0, frames: 0, step: 0, next: 0, blownAt: 0, reported: new Set<string>() };
  const report = (name: string, ok: boolean, why = ''): void => {
    if (run.reported.has(name)) return;
    run.reported.add(name);
    console.log(ok ? `pass ${name}` : `fail ${name}: ${why}`);
  };
  function selfTest(): void {
    const now = performance.now();
    if (!run.began) {
      run.began = now;
      run.next = now + 400;
    }
    run.frames++;
    if (now >= run.next && run.step <= PLAN.charges.length + 1) {
      const c = PLAN.charges[run.step];
      if (c) {
        // A charge on the next post (or under the ring's foot): stand by it, aim, click
        tools.select('charge');
        player.place(c[0], c[1], player.yaw);
        aimAt([c[2], c[3], c[4]]);
        pressed = true;
        run.next = now + 250;
      } else if (run.step === PLAN.charges.length) {
        // Stand back and blow them
        player.place(PLAN.watch[0], PLAN.watch[1], player.yaw);
        aimAt([PLAN.watch[2], PLAN.watch[3], PLAN.watch[4]]);
        detonate = true;
        run.blownAt = now;
        run.next = now + 1500;
      } else {
        // And a cannonball into it, then back to watching
        tools.select('cannon');
        aimAt(PLAN.shot);
        pressed = true;
        setTimeout(() => aimAt([PLAN.watch[2], PLAN.watch[3], PLAN.watch[4]]), 400);
      }
      run.step++;
    }
    if (!run.blownAt) return;
    const down = site.share(PLAN.group);
    if (snapped > 0) report('welds-break', true);
    if (down >= 0.2) report('collapse', true);
    if (Math.round(game.mill * 100) > 0) report('score', true);
    const after = (now - run.blownAt) / 1000;
    const settled = ['welds-break', 'collapse', 'score'].every((n) => run.reported.has(n));
    if (after > 40 && !settled) {
      report('welds-break', false, `no weld snapped under load in ${Math.round(after)} s after ${tools.stats.blasts} charges went off`);
      report('collapse', false, `${Math.round(down * 100)}% of it came down in ${Math.round(after)} s, not the 20% a collapse is`);
      report('score', false, `the job card still says ${Math.round(game.mill * 100)}%`);
    }
    // The rate over the whole run, once everything else is said and the collapse has had two and a half seconds on screen
    if ((settled || after > 40) && after > 2.5) {
      const fps = run.frames / ((now - run.began) / 1000);
      report('frame-rate', fps >= 20, `${fps.toFixed(1)} frames a second over ${((now - run.began) / 1000).toFixed(0)} s of play, under 20`);
    }
  }

  // ---- The loop
  const clock = new THREE.Timer();
  const fwd = new THREE.Vector3();
  let cinema = false;
  let frames = 0;
  let fpsAt = performance.now();
  let fps = 0;
  let stepMs = 0;
  let lastReads = 0;
  let hangSeen = false;
  let hangDue = false;
  const debug = q.has('debug') ? document.body.appendChild(Object.assign(document.createElement('div'), { style: 'position:fixed;right:8px;top:8px;font:12px monospace;color:#fff;background:#0008;padding:6px;white-space:pre;z-index:9;pointer-events:none' })) : null;
  renderer();
  function renderer(): void {
    view.renderer.setAnimationLoop(frame);
  }
  let frozen = false;
  function frame(): void {
    clock.update();
    if (frozen) return;
    tick(Math.min(clock.getDelta(), 0.05));
  }
  function tick(dt: number): void {
    if (!PATCH_TEST) pad.poll(hud.cardOpen ? document.getElementById('card') : null, performance.now());
    if (pad.used !== padWords) {
      padWords = pad.used;
      hud.padText = pad.used ? (s) => pad.text(s) : null;
    }
    const keysEl = hud.cardOpen ? document.querySelector<HTMLElement>('#card .keys') : null;
    if (keysEl) {
      keysEl.dataset.kbm ??= keysEl.innerHTML;
      const want = pad.used ? pad.text(PAD_KEYS) : keysEl.dataset.kbm;
      if (keysEl.innerHTML !== want) keysEl.innerHTML = want;
    }
    if (pad.pause) pause();
    const playing = game.state === 'play' || game.state === 'free';
    if (playing) {
      if (PATCH_TEST) selfTest();
      look.x += pad.look.x;
      look.y += pad.look.y;
      if (pad.tool) {
        const k = BAR.indexOf(tools.current);
        tools.select(BAR[(k + pad.tool + BAR.length) % BAR.length]);
      }
      player.yaw -= look.x * SENS;
      player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - look.y * SENS));
      const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const input = {
        forward: forward || pad.move.forward,
        right: right || pad.move.right,
        jump: keys.has('Space') || pad.jump,
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') || pad.sprint,
        crouch: keys.has('KeyC') || keys.has('ControlLeft') || pad.crouch,
      };
      const steps = player.steps;
      player.update(dt, input);
      if (player.steps !== steps) fx.sounds.step(input.sprint);
      if (player.landed) fx.sounds.land(player.landed);
      player.forward(fwd);
      const t0 = performance.now();
      tools.update(dt, player.eye, fwd, { held: held || pad.use, pressed: pressed || pad.usePressed, released: (released && !pad.use) || (pad.useReleased && !held), detonate: detonate || pad.detonate, alt: alt || pad.alt });
      if (DISASTERS && (timeKey || pad.time)) hud.toast(TIME_NAME[disasters.weather.next()]);
      lap('tools', () => performance.now() - t0);
      if (game.state === 'play') {
        game.time -= dt;
        if (game.time <= 0) results();
        if (game.endAt > 0 && game.elapsed > game.endAt) {
          game.endAt = -1;
          results();
        }
      }
      game.elapsed += dt;
    }
    pressed = false;
    released = false;
    detonate = false;
    alt = false;
    timeKey = false;
    lap('disasters', () => disasters.update(dt, player.eye));
    const vmLook = { ...look };
    look.x = 0;
    look.y = 0;
    // Physics (frozen for a hit-stop; and on the title, settled already, it runs on: it's alive)
    if (fx.hitstop > 0) fx.hitstop -= dt;
    else {
      const t0 = performance.now();
      lap('physics', () => site.update(dt));
      stepMs = stepMs * 0.9 + (performance.now() - t0) * 0.1;
    }
    if (hangDue && site.reads === lastReads) {
      hangDue = false;
      const now = lap('hanging', () => site.hanging().length);
      if (now && hangSeen) game.dropped += site.dropHanging();
      hangSeen = now > 0;
    }
    if (site.reads !== lastReads) {
      lastReads = site.reads;
      // Twice a second: nothing may hang in the air (two looks in a row, so a section caught at
      // the top of a bounce isn't dropped). The solver can leave a body that comes to rest with no
      // contact or weld left standing still where it is (site.ts hanging, structure.ts wake)
      // (Looked for in the next frame, not this one: this one already carries the readback's own work)
      if (site.reads % 10 === 0 && !q.has('nonet')) hangDue = true;
      fx.rubble(site.moving, site.movingAt);
      disasters.readback();
      lap('judge', judge);
    }
    // Camera: the player's eye, shaken by trauma (rotation only)
    const eye = player.eye;
    view.camera.position.copy(eye);
    // (An earthquake throws whoever's watching about with everything else)
    view.camera.position.x += disasters.sway[0];
    view.camera.position.y += disasters.sway[1];
    view.camera.position.z += disasters.sway[2];
    const tr = fx.trauma * fx.trauma;
    const t = performance.now() / 1000;
    const n = (f: number, o: number) => Math.sin(t * f + o) * 0.6 + Math.sin(t * f * 2.31 + o * 1.7) * 0.4;
    view.camera.up.set(0, 0, 1);
    view.camera.lookAt(view.camera.position.clone().add(player.forward(fwd)));
    // On the title: a slow drift round the yard, no tool in hand
    view.handScene.visible = game.state !== 'title' && !cinema && !isDisaster(tools.current);
    if (game.state === 'title' && LEVEL === 'bridge') {
      // Down in the beck, drifting a little from side to side, the arch to the right of the card
      const o = BRIDGE.title;
      view.camera.position.set(o.from[0] + Math.sin(t * 0.05) * o.sway, o.from[1], o.from[2]);
      view.camera.lookAt(o.at[0], o.at[1], o.at[2]);
    } else if (game.state === 'title') {
      const a = -1.05 + Math.sin(t * 0.05) * 0.35;
      view.camera.position.set(-4 + Math.cos(a) * 26, Math.sin(a) * 26, 7.5);
      view.camera.lookAt(-5, 0, 4.2);
    }
    // About 2° of yaw and pitch and 3.5° of roll at full trauma
    view.camera.rotateY(tr * 0.035 * n(23, 1));
    view.camera.rotateX(tr * 0.035 * n(19, 4));
    view.camera.rotateZ(tr * 0.06 * n(17, 9));
    view.pulse.value += (1 - view.pulse.value) * Math.min(1, dt * 6);
    const ear = view.camera.position;
    const f = player.forward();
    fx.sounds.listen([ear.x, ear.y, ear.z], [f.x, f.y, f.z], [0, 0, 1]);
    lap('particles', () => fx.update(dt, view.camera));
    // The tool in hand, the HUD
    vm.set(tools.current);
    vm.update(dt, vmLook, Math.hypot(player.velocity.x, player.velocity.y), tools.wind, tools.swingT, tools.kick, t);
    hud.setTool(tools.current, tools.chargesLeft, tools.ballsLeft, tools.charges.length, disasters.status);
    hud.clock(game.state === 'free' ? 0 : game.time);
    if (DISASTERS) hud.word(TIME_NAME[disasters.weather.time]);
    const aim = tools.aim;
    const label = aim ? labelOf(site.s.pieces[aim.piece].role, site.s.pieces[aim.piece].mat) : '';
    hud.cross(tools.aimOk, tools.current === 'sledge' ? tools.wind : 0, label);
    // Advice: what to try, while nothing much has happened yet
    if (game.state === 'play') {
      const tip = LEVEL === 'bridge' ? (game.elapsed > 22 && site.s.broken < 40 ? '이렇게 해 보세요: 개울바닥으로 내려가 아치 꼭대기의 쐐기돌을 쏘아 빼내세요 (3).' : '')
        : game.elapsed > 22 && site.s.broken < 40 ? '이렇게 해 보세요: 1층 기둥에 폭약을 붙이고 (2) 물러선 뒤 우클릭하세요.'
        : game.elapsed > 50 && !game.tower && game.mill > 0.2 ? '급수탑은 강철 다리 네 개로 서 있습니다. 한쪽 다리 두 개에 폭약을 붙이세요 (2).'
        : '';
      hud.note(tools.noteT > 0 ? tools.note : tip, tools.noteT > 0 || !!tip);
    } else hud.note(tools.note, tools.noteT > 0);
    hud.update(dt);
    lap('render', () => view.render(dt));
    // Frame rate
    frames++;
    const now = performance.now();
    if (now - fpsAt > 500) {
      fps = (frames * 1000) / (now - fpsAt);
      frames = 0;
      fpsAt = now;
      if (playing) game.fps.push(fps);
      if (debug) debug.textContent = `fps ${fps.toFixed(0)}\nbodies ${site.s.world.bodies.length}\nwelds ${site.s.joints.filter(Boolean).length}\nbroken ${site.s.broken}\nmoving ${site.moving}\nphysics cpu ${stepMs.toFixed(2)} ms\nmill ${(game.mill * 100).toFixed(0)}% tower ${game.tower}`;
    }
  }

  Object.assign(window, {
    __game: {
      get state() {
        return game.state;
      },
      game,
      site,
      tools,
      disasters,
      player,
      fx,
      view,
      start,
      results,
      get fps() {
        return fps;
      },
      select: (t: ToolId) => tools.select(t),
      /** GPU time of the next physics step (ms per phase), if the device has timestamp queries. */
      profile: () =>
        new Promise((res) => {
          const solver = site.s.world.solver as unknown as { profileNextStep: (cb: (p: unknown) => void) => void };
          solver.profileNextStep(res);
          setTimeout(() => res(null), 1500);
        }),
      /** Frame-by-frame review: stop the loop, then step it by hand. */
      freeze: (on: boolean) => (frozen = on),
      stepFrames: (n: number, dt: number) => {
        for (let k = 0; k < n; k++) tick(dt);
      },
      vmHead: () => vm.head.toArray(),
      handLook: (from: number[] | null, at?: number[]) => {
        view.handLook = from && at ? { from: new THREE.Vector3(...from), at: new THREE.Vector3(...at) } : null;
      },
      /** Media: no HUD and no tool in hand. */
      cinema: (on: boolean) => {
        cinema = on;
        hud.visible(!on);
      },
      /** Test hooks: aim at a world point; press, hold and release the primary; detonate. */
      aimAt,
      press: () => {
        held = true;
        pressed = true;
      },
      release: () => {
        held = false;
        released = true;
      },
      detonate: () => (detonate = true),
      teleport: (x: number, y: number, yaw?: number) => player.place(x, y, yaw ?? player.yaw),
      stats: () => ({
        state: game.state,
        fps: Math.round(fps),
        bodies: site.s.world.bodies.length,
        welds: site.s.joints.filter(Boolean).length,
        broken: site.s.broken,
        mill: +game.mill.toFixed(3),
        tower: game.tower,
        stars: game.stars,
        time: +game.time.toFixed(1),
        moving: site.moving,
        stepMs: +stepMs.toFixed(2),
        tools: tools.stats,
        sounds: fx.sounds.loaded,
        settleMs: Math.round(site.s.settleMs),
        hanging: site.hanging().length,
        dropped: game.dropped,
        firstHits: tools.firstHits.length,
      }),
    },
  });
}

/** What the crosshair says a piece is. */
const ROLE_KO: Record<string, string> = {
  beam: '들보', brace: '버팀대', cap: '갓돌', crate: '상자', door: '문', 'fence post': '울타리 기둥', 'fence rail': '울타리 가로대',
  finial: '지붕 장식', floorboard: '마룻널', footing: '기초', gable: '박공', board: '널빤지', girt: '중방', joist: '장선', 'king post': '왕대공',
  ledge: '턱', leg: '다리', lid: '뚜껑', mullion: '문설주', pad: '받침돌', pane: '유리', paving: '포장석', plate: '도리', plinth: '주춧돌',
  post: '기둥', rafter: '서까래', rail: '가로대', ridge: '용마루', sill: '토대', sole: '밑깃', strut: '지주', stud: '샛기둥',
  tank: '물탱크', 'tank floor': '물탱크 바닥', 'tank plate': '물탱크 판', 'tie beam': '보', tile: '지붕 기와', voussoir: '아치돌', weatherboard: '비막이 판자',
  keystone: '쐐기돌', spandrel: '아치 어깨벽', abutment: '교대', parapet: '난간벽', fill: '채움돌', ground: '땅',
};
function labelOf(role: string, mat: string): string {
  const r = role.replace(' offcut', '');
  if (r === 'brick' || r === 'chimney') return '벽돌';
  if (r === 'pane') return '유리';
  if (r === 'tile') return '지붕 기와';
  if (r === 'plinth' || r === 'pad' || r === 'footing') return '돌';
  if (r === 'voussoir') return '아치돌';
  if (r === 'spandrel' || r === 'abutment' || r === 'parapet') return '돌';
  if (r === 'fill') return '채움돌';
  const ko = ROLE_KO[r] ?? r;
  if (mat === 'steel') return `강철 ${ko}`;
  return ko;
}

boot().catch(fail);
