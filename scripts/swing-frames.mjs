// The sledge's swing frame by frame: the game clock is stepped by hand (window.__game.stepFrames),
// so every 1/30 s of the swing is captured in turn. node scripts/swing-frames.mjs [url] [outdir] [tool]
// (tool 'cannon': a shot and its recoil instead)
import fs from 'node:fs';
import { launch } from './lib.mjs';
const [url = 'http://127.0.0.1:5341/', dir = 'shots/tmp/swing', tool = 'sledge'] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.goto(url + '?autostart=1');
await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 90000 });
await page.waitForTimeout(1200);
const g = (f, a) => page.evaluate(f, a);
await g((t) => { const G = window.__game; G.teleport(-1.6, -6.0, 0); G.select(t); G.aimAt([-1.5, -4.1, 1.3]); G.freeze(true); }, tool);
await page.waitForTimeout(300);
// (let the tool finish coming up into view)
await g(() => window.__game.stepFrames(12, 1 / 30));
const heads = [];
const frame = async (k) => { await g(() => window.__game.stepFrames(1, 1 / 30)); await page.waitForTimeout(60); heads.push(await g(() => window.__game.vmHead())); await page.screenshot({ path: `${dir}/${String(k).padStart(2, '0')}.png` }); };
let k = 0;
await frame(k++);
await g(() => window.__game.press());
for (let i = 0; i < (tool === 'cannon' ? 2 : 16); i++) await frame(k++);
await g(() => window.__game.release());
for (let i = 0; i < (tool === 'cannon' ? 14 : 22); i++) await frame(k++);
console.log('head (hand camera: x right, y up, z back) per frame:');
console.log(heads.map((h, i) => `${i}: ${h.map((v) => v.toFixed(2)).join(',')}`).join('\n'));
console.log(JSON.stringify(await g(() => window.__game.tools.stats)));
await browser.close();
