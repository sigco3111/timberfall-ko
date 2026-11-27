// Listing media at 1920x1080 (muted, pointer-lock guarded, run under the GPU lock): a cover and six
// stills, each from a fresh load.   node scripts/media.mjs [url] [only,names]
import { launch, watch } from './lib.mjs';
const url = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5343/';
const only = process.argv[3]?.split(',');
const OUT = 'shots/listing';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
const browser = await launch();
async function session(name, fn) {
  if (only && !only.includes(name)) return;
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const w = watch(page, url);
  await page.goto(url + '?autostart=1');
  await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const g = (f, a) => page.evaluate(f, a);
  const wire = async (targets) => {
    await g(() => window.__game.select('charge'));
    for (const p of targets) {
      await g((p) => { const G = window.__game; G.teleport(p[0] + (p[3] ?? 0.6), p[1] - (p[4] ?? 2.2), 0); G.aimAt(p); }, p);
      await page.waitForTimeout(100);
      await g(() => window.__game.press());
      await page.waitForTimeout(60);
      await g(() => window.__game.release());
      await page.waitForTimeout(100);
    }
  };
  const view = async (x, y, at, tool) => { await g(([x, y, at, tool]) => { const G = window.__game; G.teleport(x, y, 0); G.aimAt(at); if (tool) G.select(tool); }, [x, y, at, tool]); await page.waitForTimeout(700); };
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  await fn({ page, g, wire, view, shot, wait: (ms) => page.waitForTimeout(ms) });
  console.log(name, 'errors', w.errors.slice(0, 3));
  await page.close();
}
const SOUTH = [[-6, -4.16, 1.6], [-3, -4.16, 1.6], [0, -4.16, 1.6], [3, -4.16, 1.6]];
await session('cover', async ({ g, wire, view, shot, wait }) => {
  await wire(SOUTH);
  await g(() => window.__game.cinema(true));
  await view(9, -17, [-3, 0, 4.2]);
  await g(() => window.__game.detonate());
  await wait(Number(process.env.COVER_MS ?? 1500));
  await shot('cover');
});
await session('mill', async ({ view, shot }) => { await view(-1, -19.5, [-4, 0, 4.2], 'sledge'); await shot('mill'); });
await session('sledge', async ({ g, view, shot, wait }) => {
  await view(-1.6, -5.9, [-1.5, -4.1, 1.2], 'sledge');
  for (let k = 0; k < 3; k++) { await g(() => window.__game.press()); await wait(650); await g(() => window.__game.release()); await wait(550); }
  // Back at rest, both hands on the handle, with the hole it made
  await wait(400);
  await shot('sledge');
});
await session('wired', async ({ wire, view, shot }) => { await wire(SOUTH.slice(0, 3)); await view(-4.4, -7.2, [-4.5, -4, 2.1], 'charge'); await shot('wired'); });
await session('collapse', async ({ g, wire, view, shot, wait }) => {
  await wire(SOUTH);
  await view(-14, -13, [-3, -1, 4.5], 'charge');
  await g(() => window.__game.detonate());
  await wait(Number(process.env.COLLAPSE_MS ?? 2600));
  await shot('collapse');
});
await session('tower', async ({ g, wire, view, shot, wait }) => {
  await wire([[-12.05, -0.07, 1.3, 0.8, -1.6], [-12.05, 2.83, 1.3, 0.9, -1.2]]);
  await view(-4, -12.5, [-13, 1.5, 6], 'cannon');
  await g(() => window.__game.detonate());
  // Until the tank is on its way down
  for (let k = 0; k < 60; k++) { await wait(200); const z = await g(() => window.__game.site.s.position(window.__game.site.mill.tank[0])[2]); if (z < 8.3) break; }
  await shot('tower');
});
await session('aftermath', async ({ g, wire, view, shot, wait }) => {
  await wire([...SOUTH, [-6.16, 2, 1.6, -2.2, -0.6]]);
  await view(4, -15, [-3, 0, 2]);
  await g(() => window.__game.detonate());
  // Until it has settled (a busy GPU slows the steps), then the results
  for (let k = 0; k < 40; k++) { await wait(1000); if (k > 8 && (await g(() => window.__game.site.moving)) < 5) break; }
  await g(() => window.__game.results());
  await wait(800);
  await shot('aftermath');
});
await browser.close();
