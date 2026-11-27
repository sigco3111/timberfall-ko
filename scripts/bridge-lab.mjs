// The bridge in the physics lab, headless (muted, pointer-lock guarded):
//   node scripts/bridge-lab.mjs <stand|keystone|abutment|deck|info> [out prefix]
// Prints how far anything has drifted and what broke, over time, and saves screenshots.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { launch, watch } from './lib.mjs';
const [scenario = 'stand', out = 'shots/tmp/bridge-lab'] = process.argv.slice(2);
mkdirSync(dirname(out), { recursive: true });
const url = process.env.LAB_URL ?? 'http://127.0.0.1:5371/lab.html';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const w = watch(page, url);
await page.goto(`${url}?level=bridge${process.env.LAB_Q ?? ''}`);
await page.waitForFunction(() => window.__t, null, { timeout: 90000 });
const g = (f, a) => page.evaluate(f, a);
const shot = (n) => page.screenshot({ path: `${out}-${n}.png` });
const wait = (ms) => page.waitForTimeout(ms);
const s0 = await g(() => window.__t.stats());
console.log('pieces', s0.pieces, 'welds', s0.welds, 'settle ms', Math.round(s0.calMs ?? 0));
console.log('kinds', JSON.stringify(s0.kinds));
console.log('loads', JSON.stringify(s0.loadStats));
const drift = async (label) => {
  const d = await g(() => window.__t.drift());
  console.log(label, JSON.stringify(d));
  return d;
};
const watchFor = async (seconds, every = 1, name = '') => {
  for (let t = every; t <= seconds + 1e-6; t += every) {
    await wait(every * 1000);
    await drift(`t${t.toFixed(1)}`);
    if (name) await shot(`${name}-${String(Math.round(t * 10)).padStart(3, '0')}`);
  }
};
const SCENARIOS = {
  async info() {
    console.log(JSON.stringify(await g(() => {
      const t = window.__t;
      const roles = {};
      t.s.pieces.forEach((p) => (roles[p.role] = (roles[p.role] ?? 0) + 1));
      const groups = {};
      t.s.pieces.forEach((p) => (groups[p.group] = (groups[p.group] ?? 0) + 1));
      return { roles, groups, keystone: t.weldInfo(t.ids('keystone')).slice(0, 12), springer: t.weldInfo([t.ids('voussoir')[0]]) };
    }), null, 1));
    await shot('info');
  },
  async stand() {
    await shot('stand-0');
    await watchFor(20, 2);
    console.log((await g(() => window.__t.stats())).firstBreaks.join(' | '));
    await shot('stand-20');
    await g(() => window.__t.look([0, -3, -5.2], [0, 0, -0.8]));
    await wait(300);
    await shot('stand-under');
  },
  // The keystone course taken out whole (as shots from below would knock it out)
  async keystone() {
    await wait(1500);
    await shot('keystone-before');
    await g(() => { const t = window.__t; t.remove(t.ids('keystone')); });
    await watchFor(8, 0.5, 'keystone');
  },
  // A charge on the west abutment's face, just under the springing
  async abutment() {
    await wait(1500);
    await g(() => { const t = window.__t; t.blast([-5.05, 0, -4.2], 1.35, 1); });
    await watchFor(8, 0.5, 'abutment');
  },
  // A charge on the road at mid-span
  async deck() {
    await wait(1500);
    await g(() => { const t = window.__t; t.blast([0, 0, 0.25], 1.35, 1); });
    await watchFor(8, 0.5, 'deck');
  },
};
await SCENARIOS[scenario]();
console.log('errors', w.errors.slice(0, 6));
console.log('warnings', w.warnings.slice(0, 4));
await browser.close();
