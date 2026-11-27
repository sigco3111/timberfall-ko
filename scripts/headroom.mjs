// How many bodies and welds the engine carries on this PC before the frame rate drops below 60:
// rows of welded stone walls in the physics lab (flat colours, so this is the physics and a plain
// draw, not the game's renderer), at rest and while one wall in four falls apart as loose blocks.
// Vsync and the frame cap are off. Run under the GPU lock:
//   node scripts/headroom.mjs [iterations=10] [sizes=2000,4000,8000,12000,16000]
import { chromium } from 'playwright';
import { CHROME, CHROME_ARGS } from './lib.mjs';
import { guard } from './no-pointer-lock.mjs';
guard(chromium);
const [iterations = '10', sizes = '2000,4000,8000,12000,16000'] = process.argv.slice(2);
const base = process.env.LAB_URL ?? 'http://127.0.0.1:5371/lab.html';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [...CHROME_ARGS, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const summary = (t) => { const s = [...t].sort((a, b) => a - b); const avg = t.reduce((a, b) => a + b, 0) / t.length; return { fps: +(1000 / avg).toFixed(0), p95ms: +s[Math.floor(s.length * 0.95)].toFixed(1), worstMs: +s[s.length - 1].toFixed(0) }; };
for (const n of sizes.split(',').map(Number)) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?wall=${n}&it=${iterations}`);
  const ok = await page.waitForFunction(() => window.__t, null, { timeout: 240000 }).then(() => true).catch(() => false);
  if (!ok) { console.log(JSON.stringify({ n, failed: errors.slice(0, 2) })); await page.close(); continue; }
  const g = (f, a) => page.evaluate(f, a);
  const sample = (ms) => g((ms) => new Promise((res) => { const t = []; let last = performance.now(); const end = last + ms; const f = () => { const n = performance.now(); t.push(n - last); last = n; if (n < end) requestAnimationFrame(f); else res(t); }; requestAnimationFrame(f); }), ms);
  const profile = () => g(() => new Promise((res) => { window.__t.world.solver.profileNextStep((p) => res(p && p.total)); setTimeout(() => res(null), 1500); }));
  await page.waitForTimeout(2000);
  const s0 = await g(() => { const s = window.__t.stats(); return { pieces: s.pieces, welds: s.welds, settleMs: Math.round(s.calMs) }; });
  const rest = summary(await sample(3000));
  const restStep = await profile();
  // One wall in four comes apart altogether (every weld cut) and is shoved over: a quarter of the
  // blocks loose and falling at once, onto the ground and into the walls beside them
  await g(() => { const t = window.__t; const s = t.s; const ys = [...new Set(s.pieces.filter((p) => !p.fixed).map((p) => p.pos[1]))].sort((a, b) => a - b).filter((_, k) => k % 4 === 0); s.pieces.forEach((p, i) => { if (p.fixed || !ys.includes(p.pos[1])) return; s.release(i); s.bodies[i]?.applyImpulse([0, s.mass[i] * (1.5 + p.pos[2] * 0.6), 0]); }); });
  const sampling = sample(7000);
  const steps = [];
  for (let k = 0; k < 5; k++) { await page.waitForTimeout(1100); steps.push(await profile()); }
  const collapse = summary(await sampling);
  const end = await g(async () => { const s = window.__t.stats(); const c = await window.__t.world.solver.readCounters(); return { broken: s.broken, moved: s.mill.moved, contactsAtEnd: c.contacts }; });
  const gpu = steps.filter((x) => x != null);
  console.log(JSON.stringify({ iterations: Number(iterations), ...s0, rest, restStepMs: restStep && +restStep.toFixed(2), collapse, collapseStepMsMax: gpu.length ? +Math.max(...gpu).toFixed(2) : null, ...end, errors: errors.slice(0, 1) }));
  await page.close();
}
await browser.close();
