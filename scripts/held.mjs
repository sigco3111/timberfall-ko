// Close-ups of the tools held in view (no hands): for each tool the player's view at rest, a side
// view of the hand pass, and the player's view every few frames of a walk (the game clock stepped by
// hand), so nothing reads as floating. Muted, pointer-lock guarded.
//   node scripts/held.mjs [url] [out-prefix]
import { launch } from './lib.mjs';
const [url = 'http://127.0.0.1:5341/', out = 'shots/tmp/held'] = process.argv.slice(2);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('PAGEERR', e.message));
await page.goto(`${url}?autostart=1`);
await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 90000 });
await page.waitForTimeout(1000);
const g = (f, a) => page.evaluate(f, a);
for (const t of ['sledge', 'charge', 'cannon']) {
  await g((t) => { const G = window.__game; G.teleport(-4, -24, Math.PI / 2); G.aimAt([-4, 0, 3]); G.cinema(false); G.select(t); document.getElementById('hud').style.display = 'none'; G.freeze(true); }, t);
  await g(() => window.__game.stepFrames(40, 1 / 30));
  await page.waitForTimeout(300);
  await g(() => window.__game.stepFrames(1, 1 / 30));
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}-${t}.png` });
  // From the side (the hand pass only moves its camera)
  await g(() => window.__game.handLook([0.95, -0.05, -0.3], [0.1, -0.25, -0.5]));
  await g(() => window.__game.stepFrames(1, 1 / 30));
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}-${t}-side.png` });
  await g(() => window.__game.handLook(null));
  // Walking forward: a frame every 0.1 s
  await page.keyboard.down('KeyW');
  for (let k = 0; k < 6; k++) {
    await g(() => window.__game.stepFrames(3, 1 / 30));
    await page.waitForTimeout(120);
    await page.screenshot({ path: `${out}-${t}-walk${k}.png` });
  }
  await page.keyboard.up('KeyW');
  await g(() => window.__game.freeze(false));
}
console.log(JSON.stringify(await g(() => window.__game.stats().state)));
await browser.close();
