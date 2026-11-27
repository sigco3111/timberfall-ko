// The bridge level in the game itself, headless (muted, pointer-lock guarded):
//   node scripts/bridge.mjs look              stills of it standing, from several places
//   node scripts/bridge.mjs stand             20 s untouched, stepped a frame at a time: drift and shake
//   node scripts/bridge.mjs keystone|abutment|deck [run]   one way of bringing it down, with a contact sheet
//   node scripts/bridge.mjs fps               frame rate at rest and through a collapse (run under the GPU lock)
// Options: --url, --out <folder>, --size 1920x1080.
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { CHROME, CHROME_ARGS, arg, watch } from './lib.mjs';
import { guard } from './no-pointer-lock.mjs';
guard(chromium);

const [what = 'look', run = '1'] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] ?? '').startsWith('--'));
const base = String(arg('url', 'http://127.0.0.1:5371/'));
const out = String(arg('out', 'shots/bridge'));
const [W, H] = String(arg('size', '1920x1080')).split('x').map(Number);
mkdirSync(out, { recursive: true });
const uncapped = process.argv.includes('--uncapped');
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [...CHROME_ARGS, ...(uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const w = watch(page, base);
const g = (f, a) => page.evaluate(f, a);
const wait = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

async function boot(extra = '') {
  await page.goto(`${base}?level=bridge&autostart=1${extra}`);
  await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 120000 });
  await wait(600);
}
/** Stand at (x, y) (on the ground there, or at height z: on the road) and look at a point. */
const stand = (x, y, at, z) => g(([x, y, at, z]) => { const G = window.__game; G.teleport(x, y, 0); if (z !== null) G.player.position.z = z; G.aimAt(at); }, [x, y, at, z ?? null]);
/** Every loose piece's place, as of the last readback. */
const places = () => g(() => { const s = window.__game.site.s; const out = []; for (let i = 0; i < s.pieces.length; i++) { if (s.pieces[i].fixed || !s.bodies[i]) { out.push(null); continue; } const p = s.bodies[i].position; out.push([p[0], p[1], p[2]]); } return out; });
/** Step the frozen game n frames of 1/60 s, then let the readback land. */
async function step(n) {
  await g((n) => window.__game.stepFrames(n, 1 / 60), n);
  await wait(60);
}
const stats = () => g(() => { const G = window.__game; const s = G.site.s; return { ...G.stats(), span: +G.site.share('span').toFixed(3), heldWelds: s.joints.filter(Boolean).length, pieces: s.pieces.length }; });
/** A row of stills side by side (ffmpeg). */
function sheet(files, to, cols = 4) {
  const rows = [];
  for (let i = 0; i < files.length; i += cols) rows.push(files.slice(i, i + cols));
  const inputs = files.flatMap((f) => ['-i', f]);
  let k = 0;
  const parts = rows.map((r, ri) => { const tags = r.map(() => `[${k++}]`).join(''); return `${tags}hstack=${r.length}[r${ri}]`; });
  const filter = rows.length > 1 ? `${parts.join(';')};${rows.map((_, ri) => `[r${ri}]`).join('')}vstack=${rows.length},scale=3200:-2` : `${parts[0].replace('[r0]', '')},scale=3200:-2`;
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, to], { stdio: 'inherit' });
  return r.status === 0;
}

// Where things are (bridge.ts): the crown's underside is at z = -0.8, the springing at -3.8, the bed at -5.7
// The camera for the sheets: down in the beck, south of the bridge, square on to its arch
const VIEW = { from: [-2.5, -15.5], at: [0, 0, -2.3] };

if (what === 'look') {
  await boot();
  await g(() => window.__game.cinema(true));
  const views = { 'standing-bank': [[-15.5, -8.5], [0, 0, -2.2]], 'standing-beck': [[-1.5, -17], [0, 0, -2.6]], 'standing-road': [[-17, 0.4], [0, 0, 0.6]], 'standing-under': [[0.5, -4.5], [0, 0.5, -0.8]], 'standing-far': [[10, -26], [0, 0, -2.5]] };
  for (const [name, [from, at]] of Object.entries(views)) {
    await stand(from[0], from[1], at);
    await wait(700);
    await shot(name);
  }
  console.log(JSON.stringify(await stats()));
}

if (what === 'stand') {
  await boot('&nonet');
  await g(() => window.__game.cinema(true));
  await stand(VIEW.from[0], VIEW.from[1], VIEW.at);
  await g(() => window.__game.freeze(true));
  await step(3);
  const first = await places();
  let before = first;
  const rows = [];
  let worstStep = 0;
  await shot('stand-00s');
  for (let t = 1; t <= 20; t++) {
    // Six looks a second (every 10 frames): the most any piece moved between two looks, and from the start
    let moved = 0;
    for (let k = 0; k < 6; k++) {
      await step(10);
      const now = await places();
      now.forEach((p, i) => { if (p && before[i]) moved = Math.max(moved, Math.hypot(p[0] - before[i][0], p[1] - before[i][1], p[2] - before[i][2])); });
      before = now;
    }
    let drift = 0;
    let who = -1;
    before.forEach((p, i) => { if (p && first[i]) { const d = Math.hypot(p[0] - first[i][0], p[1] - first[i][1], p[2] - first[i][2]); if (d > drift) { drift = d; who = i; } } });
    worstStep = Math.max(worstStep, moved);
    const s = await stats();
    rows.push({ t, driftMm: +(drift * 1000).toFixed(2), mostMovedIn10FramesMm: +(moved * 1000).toFixed(3), broken: s.broken, moving: s.moving });
    console.log(JSON.stringify(rows[rows.length - 1]), who >= 0 ? await g((i) => window.__game.site.s.pieces[i].role, who) : '');
  }
  await shot('stand-20s');
  const built = await g(() => { const s = window.__game.site.s; let far = 0; for (let i = 0; i < s.pieces.length; i++) { const b = s.bodies[i]; const p = s.pieces[i]; if (p.fixed || !b) continue; far = Math.max(far, Math.hypot(b.position[0] - p.pos[0], b.position[1] - p.pos[1], b.position[2] - p.pos[2])); } return far; });
  const result = { seconds: 20, frames: 1200, driftFromStartMm: rows[rows.length - 1].driftMm, mostAnyPieceMovedIn10FramesMm: +(worstStep * 1000).toFixed(3), fromAsBuiltMm: +(built * 1000).toFixed(1), brokenWelds: rows[rows.length - 1].broken, rows };
  writeFileSync(`${out}/stand.json`, JSON.stringify(result, null, 1));
  console.log(JSON.stringify({ ...result, rows: undefined }));
  sheet([`${out}/stand-00s.png`, `${out}/stand-20s.png`], `${out}/stand-sheet.png`, 2);
}

/** Fire the cannon at a point from where the player stands. */
async function fire(at) {
  await g((at) => window.__game.aimAt(at), at);
  await wait(120);
  await g(() => window.__game.press());
  await wait(60);
  await g(() => window.__game.release());
}
/** Stick a charge on what's at a point, from a place within reach. */
async function charge(from, at, z) {
  await g(() => window.__game.select('charge'));
  await stand(from[0], from[1], at, z);
  await wait(150);
  const aim = await g(() => { const G = window.__game; const a = G.tools.aim; return a && { role: G.site.s.pieces[a.piece].role, at: a.point.map((v) => +v.toFixed(2)) }; });
  await g(() => window.__game.press());
  await wait(60);
  await g(() => window.__game.release());
  await wait(150);
  return aim;
}

// COUNT=1 or 2: fewer shots or charges than the usual three (for setting the stars)
const COUNT = Number(process.env.COUNT ?? 3);
const across = (ys) => (COUNT >= 3 ? ys : COUNT === 2 ? [ys[0], ys[2]] : [ys[1]]);
const WAYS = {
  // Cannonballs up at the keystone course from the beck, one stone after another
  async keystone(log) {
    await g(() => window.__game.select('cannon'));
    await stand(-2.2, -6.5, [0, 0, -0.8]);
    await wait(300);
    const keys = await g(() => { const G = window.__game; return G.site.bridge.keystones.map((i) => G.site.s.pieces[i].pos); });
    return async (act) => {
      // (The nearest keystone first; each takes a ball from below, at its underside)
      const order = across([...keys].sort((a, b) => b[1] - a[1]));
      let shots = 0;
      for (const k of order) {
        await fire([k[0], k[1], -0.82]);
        shots++;
        await act(700);
      }
      // Any keystone still in its place takes another
      for (let again = 0; again < (COUNT >= 3 ? 2 : 0); again++) {
        const left = await g(() => { const G = window.__game; const s = G.site.s; return G.site.bridge.keystones.filter((i) => s.bodies[i] && Math.hypot(s.bodies[i].position[0] - s.pieces[i].pos[0], s.bodies[i].position[2] - s.pieces[i].pos[2]) < 0.25).map((i) => s.bodies[i].position); });
        for (const k of left) {
          await fire([k[0], k[1], k[2] - 0.3]);
          shots++;
          await act(700);
        }
      }
      log.shots = shots;
    };
  },
  // Charges on the west springing, from under the arch, across the ring's width
  async abutment(log) {
    log.aims = [];
    for (const y of across([-1.1, 0, 1.1])) log.aims.push(await charge([-3.2, y * 0.8], [-4.75, y, -3.3]));
    await g(() => window.__game.select('cannon'));
    await stand(VIEW.from[0], VIEW.from[1], VIEW.at);
    await wait(400);
    return async () => { await g(() => window.__game.detonate()); };
  },
  // Charges wherever CHARGES says: [[from x, from y, from z or null, at x, at y, at z], ...]
  async at(log) {
    log.aims = [];
    for (const c of JSON.parse(process.env.CHARGES ?? '[]')) log.aims.push(await charge([c[0], c[1]], [c[3], c[4], c[5]], c[2] ?? undefined));
    await g(() => window.__game.select('cannon'));
    await stand(VIEW.from[0], VIEW.from[1], VIEW.at);
    await wait(400);
    return async () => { await g(() => window.__game.detonate()); };
  },
  // Charges on the road at mid-span, across its width
  async deck(log) {
    log.aims = [];
    for (const y of across([-1.0, 0, 1.0])) log.aims.push(await charge([-2.2, y], [0, y, 0.2], 0.22));
    await g(() => window.__game.select('cannon'));
    await stand(VIEW.from[0], VIEW.from[1], VIEW.at);
    await wait(400);
    return async () => { await g(() => window.__game.detonate()); };
  },
};

if (WAYS[what]) {
  await boot();
  const log = { way: what, run: Number(run) };
  const go = await WAYS[what](log);
  await g(() => window.__game.cinema(true));
  if (what !== 'keystone') await stand(VIEW.from[0], VIEW.from[1], VIEW.at);
  await wait(300);
  // Stepped: a frame is 1/60 s whatever the machine is doing, and the same every run
  await g(() => window.__game.freeze(true));
  const name = `${what}-${run}`;
  const frames = [];
  let t = 0;
  const still = async () => { const f = `${out}/${name}-${String(Math.round(t * 10)).padStart(3, '0')}.png`; await page.screenshot({ path: f }); frames.push(f); };
  const act = async (ms) => { const n = Math.round((ms / 1000) * 60); for (let k = 0; k < n; k += 6) { await step(6); t += 0.1; } };
  await still();
  await go(act);
  if (what === 'keystone') { await g(() => window.__game.cinema(true)); await stand(VIEW.from[0], VIEW.from[1], VIEW.at); t = 0; }
  const marks = [0.5, 1.0, 1.5, 2.0, 3.0, 4.5, 7.0];
  const history = [];
  for (const m of marks) {
    while (t < m - 1e-6) { await step(6); t += 0.1; }
    await still();
    history.push({ t: m, ...(await g(() => { const G = window.__game; return { span: +G.site.share('span').toFixed(3), broken: G.site.s.broken }; })) });
  }
  while (t < 10) { await step(6); t += 0.1; }
  const end = await stats();
  // What the hanging check sees at the end: each group's pieces, where, and how far they've come
  const hung = await g(() => { const G = window.__game; const s = G.site.s; return G.site.hanging().map((list) => ({ n: list.length, pieces: list.slice(0, 6).map((i) => { const p = s.pieces[i]; const at = s.bodies[i].position; return `${p.role}/${p.group} at ${at.map((v) => v.toFixed(2))} built ${p.pos.map((v) => v.toFixed(2))} size ${p.size.map((v) => v.toFixed(2))} welds ${s.holding(i).length}`; }) })); });
  if (process.env.DEBUG_HANG) {
    const near = await g(() => { const G = window.__game; const s = G.site.s; return G.site.hanging().map((list) => { const i = list[0]; const bb = G.site.bounds(i); const v = s.bodies[i].velocity; const out = { piece: i, vel: v.map((x) => +x.toFixed(3)), box: [bb.min.toArray().map((x) => +x.toFixed(2)), bb.max.toArray().map((x) => +x.toFixed(2))], rot: s.bodies[i].rotation.map((x) => +x.toFixed(2)), near: [] }; for (let k = 0; k < s.pieces.length; k++) { if (k === i || !s.bodies[k]) continue; const ob = G.site.bounds(k); if (!ob) continue; if (ob.min.x > bb.max.x + 0.1 || ob.max.x < bb.min.x - 0.1 || ob.min.y > bb.max.y + 0.1 || ob.max.y < bb.min.y - 0.1 || ob.min.z > bb.max.z + 0.1 || ob.max.z < bb.min.z - 0.4) continue; out.near.push(`${s.pieces[k].role}${s.pieces[k].fixed ? ' FIXED' : ''} z ${ob.min.z.toFixed(2)}..${ob.max.z.toFixed(2)} x ${ob.min.x.toFixed(2)}..${ob.max.x.toFixed(2)} y ${ob.min.y.toFixed(2)}..${ob.max.y.toFixed(2)} welds ${s.holding(k).length}`); } return out; }); });
    console.log(JSON.stringify(near, null, 1));
    // Pushed down at 1.5 m/s, does it go anywhere? (Held by what's round it, or standing on air)
    for (const h of near) { const before = await g((i) => window.__game.site.s.bodies[i].position.slice(), h.piece); await g((i) => { const s = window.__game.site.s; s.bodies[i].applyImpulse([0, 0, -s.mass[i] * 1.5]); }, h.piece); for (let k = 0; k < 10; k++) await step(6); const after = await g((i) => window.__game.site.s.bodies[i].position.slice(), h.piece); console.log('pushed down: piece', h.piece, 'moved', Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2]).toFixed(3), 'm, dz', (after[2] - before[2]).toFixed(3)); }
    await g(() => { document.getElementById('card').hidden = true; });
    for (const [k, h] of near.entries()) { const c = [(h.box[0][0] + h.box[1][0]) / 2, (h.box[0][1] + h.box[1][1]) / 2, (h.box[0][2] + h.box[1][2]) / 2]; await g(() => window.__game.freeze(false)); await stand(c[0] + (c[0] < 0 ? 2.2 : -2.2), c[1] + Math.sign(c[1]) * 4.5, c); await wait(500); await page.screenshot({ path: `${out}/hang-${k}.png` }); }
  }
  Object.assign(log, { count: COUNT, stars: end.stars, history, spanDown: end.span, weldsBroken: end.broken, weldsLeft: end.heldWelds, hanging: end.hanging, dropped: end.dropped, hung });
  writeFileSync(`${out}/${name}.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  sheet(frames, `${out}/${name}-sheet.png`, 4);
}

if (what === 'fps') {
  await boot();
  const sample = (ms) => g((ms) => new Promise((res) => { const t = []; let last = performance.now(); const end = last + ms; const f = () => { const n = performance.now(); t.push(n - last); last = n; if (n < end) requestAnimationFrame(f); else res(t); }; requestAnimationFrame(f); }), ms);
  const summary = (t) => { const s = [...t].sort((a, b) => a - b); const avg = t.reduce((a, b) => a + b, 0) / t.length; return { fps: +(1000 / avg).toFixed(1), p95ms: +s[Math.floor(s.length * 0.95)].toFixed(1), worstMs: +s[s.length - 1].toFixed(1), over16ms: t.filter((x) => x > 16.7).length, frames: t.length }; };
  await stand(VIEW.from[0], VIEW.from[1], VIEW.at);
  await wait(1500);
  const idle = summary(await sample(4000));
  const idleStep = await g(() => window.__game.profile());
  const log = {};
  const go = await WAYS.deck(log);
  await wait(500);
  const sampling = sample(8000);
  await go();
  const profiles = [];
  for (let k = 0; k < 6; k++) { await wait(900); profiles.push(await g(() => window.__game.profile())); }
  const collapse = summary(await sampling);
  const physics = profiles.filter(Boolean);
  const end = await stats();
  console.log(JSON.stringify({ size: `${W}x${H}`, uncapped, idle, idleStepMs: idleStep && +idleStep.total.toFixed(2), collapse, gpuStepMsMean: physics.length ? +(physics.reduce((a, p) => a + p.total, 0) / physics.length).toFixed(2) : null, gpuStepMsMax: physics.length ? +Math.max(...physics.map((p) => p.total)).toFixed(2) : null, bodies: end.bodies, welds: end.heldWelds, span: end.span }, null, 1));
}

console.log('errors', w.errors.slice(0, 6));
await browser.close();
