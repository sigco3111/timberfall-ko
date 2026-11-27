// The mix by numbers (agents can't listen): start with a real click (audio needs a gesture), let the
// music run, then a four-charge collapse; the output's peak and RMS every 50 ms. Muted browser:
// --mute-audio silences the speakers, not the graph.   node scripts/audio-check.mjs [url]
import { launch, watch } from './lib.mjs';
const url = process.argv[2] ?? 'http://127.0.0.1:5341/';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const w = watch(page, url);
await page.goto(url);
await page.waitForSelector('#start', { timeout: 90000 });
await page.click('#start');
await page.waitForTimeout(4000);
const g = (f, a) => page.evaluate(f, a);
const meter = (ms) => g((ms) => new Promise((res) => { const out = []; const t0 = performance.now(); const id = setInterval(() => { out.push(window.__game.fx.sounds.meter()); if (performance.now() - t0 > ms) { clearInterval(id); res(out); } }, 50); }), ms);
const db = (v) => (v > 0 ? +(20 * Math.log10(v)).toFixed(1) : -120);
const sum = (m) => ({ peakDb: db(Math.max(...m.map((x) => x.peak))), rmsMaxDb: db(Math.max(...m.map((x) => x.rms))), rmsMeanDb: db(Math.sqrt(m.reduce((a, x) => a + x.rms * x.rms, 0) / m.length)), clipped: m.filter((x) => x.peak >= 0.999).length });
const music = sum(await meter(3000));
await g(() => window.__game.select('charge'));
for (const p of [[-6, -4.16, 1.6], [-3, -4.16, 1.6], [0, -4.16, 1.6], [3, -4.16, 1.6]]) {
  await g((p) => { const G = window.__game; G.teleport(p[0] + 0.6, p[1] - 2.2, 0); G.aimAt(p); }, p);
  await page.waitForTimeout(100); await g(() => window.__game.press()); await page.waitForTimeout(60); await g(() => window.__game.release()); await page.waitForTimeout(100);
}
await g(() => { const G = window.__game; G.teleport(4, -16, 0); G.aimAt([-3, 0, 3]); });
await page.waitForTimeout(500);
await g(() => window.__game.detonate());
const blast = sum(await meter(1500));
const collapse = sum(await meter(6000));
console.log(JSON.stringify({ music, blast, collapse, loaded: await g(() => window.__game.fx.sounds.loaded) }));
console.log('errors', w.errors.slice(0, 4));
await browser.close();
