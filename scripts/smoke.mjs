// The 1–2 minute smoke check (muted, pointer-lock guarded): boots from the title with a real click,
// no console errors, no requests to other hosts, then a big collapse (six charges on the ground
// posts and two tower legs) while the frame rate is sampled. With --uncapped, Chrome's vsync and
// frame cap are off so the samples show headroom. Run under the GPU lock for timing.
//   node scripts/smoke.mjs [url] [--uncapped] [--size 1920x1080]
import { CHROME, CHROME_ARGS, arg, watch } from './lib.mjs';
import { chromium } from 'playwright';
import { guard } from './no-pointer-lock.mjs';
guard(chromium);
const url = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5341/';
const [W, H] = String(arg('size', '1920x1080')).split('x').map(Number);
const args = [...CHROME_ARGS, ...(process.argv.includes('--uncapped') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])];
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const w = watch(page, url);
const t0 = Date.now();
await page.goto(url + (process.env.Q ?? ''));
await page.waitForSelector('#start', { timeout: 90000 });
const boot = (Date.now() - t0) / 1000;
await page.click('#start');
await page.waitForTimeout(1000);
const g = (f, a) => page.evaluate(f, a);
const sample = async (ms) => g((ms) => new Promise((res) => { const t = []; let last = performance.now(); const end = last + ms; const f = () => { const n = performance.now(); t.push(n - last); last = n; if (n < end) requestAnimationFrame(f); else res(t); }; requestAnimationFrame(f); }), ms);
const summary = (t) => { const s = [...t].sort((a, b) => a - b); const avg = t.reduce((a, b) => a + b, 0) / t.length; return { fps: +(1000 / avg).toFixed(1), p95ms: +s[Math.floor(s.length * 0.95)].toFixed(1), worstMs: +s[s.length - 1].toFixed(1), over16ms: t.filter((x) => x > 16.7).length, frames: t.length }; };
const idle = summary(await sample(3000));
await g(() => window.__game.select('charge'));
const targets = [[-6, -4.16, 1.6], [-3, -4.16, 1.6], [0, -4.16, 1.6], [3, -4.16, 1.6], [-12.05, -0.07, 1.3, 0.8, 1.6], [-12.05, 2.83, 1.3, 0.8, 1.6]];
for (const p of targets) {
  await g((p) => { const G = window.__game; G.teleport(p[0] + (p[3] ?? 0.6), p[1] - (p[4] ?? 2.2), 0); G.aimAt(p); }, p);
  await page.waitForTimeout(100);
  await g(() => window.__game.press());
  await page.waitForTimeout(60);
  await g(() => window.__game.release());
  await page.waitForTimeout(100);
}
await g(() => { const G = window.__game; G.teleport(4, -20, 0); G.aimAt([-5, 0, 4]); });
await page.waitForTimeout(500);
await g(() => window.__game.detonate());
const profiles = [];
const sampling = sample(8000);
for (let k = 0; k < 6; k++) { await page.waitForTimeout(900); profiles.push(await g(() => window.__game.profile())); }
const collapse = summary(await sampling);
const physics = profiles.filter(Boolean);
const after = await g(() => window.__game.stats());
const gpuStep = physics.length ? { samples: physics.length, totalMsMax: +Math.max(...physics.map((p) => p.total)).toFixed(2), totalMsMean: +(physics.reduce((a, p) => a + p.total, 0) / physics.length).toFixed(2), last: physics[physics.length - 1] } : null;
console.log(JSON.stringify({ size: `${W}x${H}`, uncapped: args.length > CHROME_ARGS.length, bootSeconds: boot, idle, collapse, gpuStep, after }, null, 1));
console.log('errors', w.errors.slice(0, 8));
console.log('offHost', w.offHost.slice(0, 5));
await browser.close();
process.exit(w.errors.length || w.offHost.length ? 1 : 0);
