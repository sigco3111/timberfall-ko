// Record a collapse: wire the south posts, stand back, blow them, record. Muted, pointer-lock guarded.
//   node scripts/clip.mjs <out.mp4> [seconds=9]   (run under the GPU lock)
import { launch, startRecorder, watch } from './lib.mjs';
const [out = 'shots/tmp/clip.mp4', secs = '9'] = process.argv.slice(2);
const url = process.env.GAME_URL ?? 'http://127.0.0.1:5341/';
const W = Number(process.env.W ?? 1280), H = Number(process.env.H ?? 720);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
const w = watch(page, url);
await page.goto(url + (process.env.Q ?? '?autostart=1'));
await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 90000 });
const g = (f, a) => page.evaluate(f, a);
const wait = (ms) => page.waitForTimeout(ms);
await g(() => window.__game.select('charge'));
const targets = process.env.CHARGES ? JSON.parse(process.env.CHARGES) : [[-6, -4.16, 1.6], [-3, -4.16, 1.6], [0, -4.16, 1.6], [3, -4.16, 1.6]];
for (const p of targets) {
  await g((p) => { const G = window.__game; G.teleport(p[0] + 0.6, p[1] - 2.2, 0); G.aimAt(p); }, p);
  await wait(100);
  await g(() => window.__game.press());
  await wait(80);
  await g(() => window.__game.release());
  await wait(120);
}
const cam = process.env.CAM ? JSON.parse(process.env.CAM) : [6, -21, -2, 0, 4];
await g(([c, tool]) => { const G = window.__game; G.teleport(c[0], c[1], 0); G.aimAt([c[2], c[3], c[4]]); G.select(tool); }, [cam, process.env.TOOL ?? 'charge']);
await wait(1200);
const rec = await startRecorder(page, out, { fps: 30, width: W, height: H });
await wait(1200);
await g(() => window.__game.detonate());
const fps = [];
for (let k = 0; k < Number(secs) * 2; k++) { await wait(500); fps.push(await g(() => window.__game.fps)); }
await rec.stop();
console.log('frames', rec.frames(), 'fps', fps.map((x) => Math.round(x)).join(' '));
console.log(JSON.stringify(await g(() => window.__game.stats())));
console.log('errors', w.errors.slice(0, 5));
await browser.close();
