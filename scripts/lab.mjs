// Headless run of the physics lab (muted, pointer-lock guarded): node scripts/lab.mjs <scenario> [out.png]
// Scenarios are in SCENARIOS below; each prints stats over time and saves screenshots.
import { launch, watch } from './lib.mjs';
const [scenario = 'stand', out = 'shots/tmp/lab'] = process.argv.slice(2);
const url = process.env.LAB_URL ?? 'http://127.0.0.1:5341/lab.html';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const w = watch(page, url);
await page.goto(url + (process.env.LAB_Q ?? ''));
await page.waitForFunction(() => window.__t, null, { timeout: 60000 });
const stats = () => page.evaluate(() => window.__t.stats());
const shot = (n) => page.screenshot({ path: `${out}-${n}.png` });
const wait = (ms) => page.waitForTimeout(ms);
const log = (label, s) => console.log(label, JSON.stringify({ broken: s.broken, mill: s.mill.moved, tower: s.tower.moved, step: s.step, fps: Math.round(s.fps), kinds: s.brokenKinds }));
const s0 = await stats();
console.log('pieces', s0.pieces, 'welds', s0.welds, 'calMs', Math.round(s0.calMs ?? 0));
console.log('kinds', JSON.stringify(s0.kinds));
console.log('loads', JSON.stringify(s0.loadStats));
const SCENARIOS = {
  async stand() {
    for (let k = 0; k < 4; k++) { await wait(2000); log(`t${(k + 1) * 2}`, await stats()); }
    console.log((await stats()).firstBreaks.join(' | '));
    await shot('stand');
  },
  // Take out the ground-floor posts of the south-west corner bay
  async corner() {
    await wait(1500);
    await shot('before');
    await page.evaluate(() => { const t = window.__t; t.remove(t.ids('post', (p) => p.group === 'mill' && p.pos[2] < 3.6 && p.pos[1] < -3 && p.pos[0] < -2)); });
    for (let k = 0; k < 4; k++) { await wait(1500); log(`t${(k + 1) * 1.5}`, await stats()); await shot(`corner${k}`); }
  },
  // All ground-floor posts on the south wall
  async south() {
    await wait(1500);
    await page.evaluate(() => { const t = window.__t; t.remove(t.ids('post', (p) => p.group === 'mill' && p.pos[2] < 3.6 && p.pos[1] < -3)); });
    for (let k = 0; k < 5; k++) { await wait(1500); log(`t${(k + 1) * 1.5}`, await stats()); await shot(`south${k}`); }
  },
  // Charges at the foot of two south posts (the corner and the next)
  async blast() {
    await wait(1500);
    await shot('before');
    await page.evaluate(() => { const t = window.__t; t.look([-14, -16, 4], [-4, -3, 3]); t.blast([-6, -4.3, 1.6], 1.35, 1); t.blast([-3, -4.3, 1.6], 1.35, 1); t.blast([0, -4.3, 1.6], 1.35, 1); });
    for (let k = 0; k < 5; k++) { await wait(1200); log(`t${(k + 1) * 1.2}`, await stats()); await shot(`blast${k}`); }
  },
  async chimney() {
    await wait(1500);
    await page.evaluate(() => { const t = window.__t; t.look([22, -14, 6], [6, 0, 5]); t.blast([6.6, -0.5, 1.0], 1.2, 3); });
    for (let k = 0; k < 5; k++) { await wait(1200); log(`t${(k + 1) * 1.2}`, await stats()); await shot(`chimney${k}`); }
  },
  // Tower: two legs cut at the bottom
  async tower() {
    await wait(1500);
    console.log(JSON.stringify(await page.evaluate(() => { const t = window.__t; return t.weldInfo(t.ids('leg', (p) => p.pos[2] < 2.5 && p.pos[0] < -13.5)); })));
    await page.evaluate(() => { const t = window.__t; t.look([-2, -18, 8], [-12, 1, 6]); t.blast([-12.05, 0.05, 1.2], 1.0, 2); t.blast([-12.05, 2.95, 1.2], 1.0, 2); });
    for (let k = 0; k < 5; k++) { await wait(1200); log(`t${(k + 1) * 1.2}`, await stats()); await shot(`tower${k}`); }
    console.log(JSON.stringify(await page.evaluate(() => { const t = window.__t; return t.weldInfo(t.ids('leg', (p) => p.pos[2] < 2.5 && p.pos[0] < -13.5)); })));
  },
  async cannon() {
    await wait(1500);
    for (let k = 0; k < 4; k++) {
      await page.evaluate((k) => window.__t.fire([-3 + k * 2, -25, 2.5], [-3 + k * 2, 0, 2.5], 45, 0.4, 9), k);
      await wait(700);
      await shot(`cannon${k}`);
    }
    for (let k = 0; k < 3; k++) { await wait(1500); log(`t${k}`, await stats()); }
    await shot('cannon-end');
  },
};
await SCENARIOS[scenario]();
console.log('errors', w.errors.slice(0, 6));
console.log('warnings', w.warnings.slice(0, 4));
await browser.close();
