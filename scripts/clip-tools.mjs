// Record a tool in use, for before/after review (muted, pointer-lock guarded; under the GPU lock):
//   node scripts/clip-tools.mjs <sledge|cannon|charges> <out.mp4> [url]
// Also writes <out>-frames/ with frames every 1/30 s of the sledge's swing (for frame-by-frame review).
import fs from 'node:fs';
import { launch, startRecorder, watch } from './lib.mjs';
const [what = 'sledge', out = 'shots/tmp/tool.mp4', url = 'http://127.0.0.1:5342/'] = process.argv.slice(2);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const w = watch(page, url);
await page.goto(url + '?autostart=1');
await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 90000 });
await page.waitForTimeout(1500);
const g = (f, a) => page.evaluate(f, a);
const wait = (ms) => page.waitForTimeout(ms);
if (what === 'sledge') {
  await g(() => { const G = window.__game; G.teleport(-1.6, -6.0, 0); G.select('sledge'); G.aimAt([-1.5, -4.1, 1.3]); });
  await wait(800);
  const rec = await startRecorder(page, out, { fps: 30, width: 1280, height: 720 });
  for (let k = 0; k < 3; k++) {
    await wait(500);
    await g(() => window.__game.press());
    await wait(600);
    await g(() => window.__game.release());
    await wait(900);
  }
  await rec.stop();
  // Frame-stepped: a swing in 1/30 s frames (pausing the game clock isn't possible, so screenshots as fast as they come)
  const dir = out.replace(/\.mp4$/, '-frames');
  fs.mkdirSync(dir, { recursive: true });
  await g(() => window.__game.press());
  await wait(600);
  await g(() => window.__game.release());
  for (let k = 0; k < 14; k++) await page.screenshot({ path: `${dir}/${String(k).padStart(2, '0')}.png` });
}
if (what === 'cannon') {
  await g(() => { const G = window.__game; G.teleport(-2, -17, 0); G.select('cannon'); G.aimAt([-1.5, -4.1, 2.2]); });
  await wait(800);
  const rec = await startRecorder(page, out, { fps: 30, width: 1280, height: 720 });
  for (const [x, z] of [[-4.5, 1.2], [-1.5, 2.4], [1.5, 1.2], [4.5, 5.5], [-4.5, 5.5]]) {
    await g(([x, z]) => window.__game.aimAt([x, -4.1, z]), [x, z]);
    await wait(250);
    await g(() => window.__game.press());
    await wait(60);
    await g(() => window.__game.release());
    await wait(1100);
  }
  await wait(1500);
  await rec.stop();
}
console.log(what, JSON.stringify(await g(() => window.__game.stats())));
console.log('errors', w.errors.slice(0, 4));
await browser.close();
