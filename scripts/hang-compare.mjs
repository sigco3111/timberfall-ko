// Site.hanging against the check it replaced (0.3.3's, every piece's box against every other's), on the same
// readback, four times a second through a collapse: the two must name the same groups every time.
//   node scripts/hang-compare.mjs [url] [--what charges|tornado|quake] [--seconds 16]
// Muted, pointer-lock guarded. With the safety net off (?nonet), so nothing is nudged while they're compared.
import { arg, launch, watch } from './lib.mjs';
const url = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5342/';
const what = String(arg('what', 'charges'));
const seconds = Number(arg('seconds', 16));
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const w = watch(page, url);
const g = (f, a) => page.evaluate(f, a);
const wait = (ms) => page.waitForTimeout(ms);
await page.goto(`${url}?autostart=1&nonet${what === 'charges' ? '' : '&mode=disasters'}`);
await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 120000 });
await wait(1500);
if (what === 'charges') {
  await g(() => window.__game.select('charge'));
  for (const [p, ox, oy] of [[[-6, -4.16, 1.6], 0.6, -2.2], [[0, -4.16, 1.6], 0.6, -2.2], [[3, -4.16, 1.6], 0.6, -2.2], [[-6.16, 2, 1.6], -2.2, 0.6], [[-12.05, -0.07, 1.3], 0.8, -1.6]]) {
    await g(([p, ox, oy]) => { const G = window.__game; G.teleport(p[0] + ox, p[1] + oy, 0); G.aimAt(p); }, [p, ox, oy]);
    await wait(120);
    await g(() => window.__game.press());
    await wait(60);
    await g(() => window.__game.release());
    await wait(120);
  }
  await g(() => { const G = window.__game; G.teleport(8, -22, 0); G.aimAt([-4, 0, 4]); G.detonate(); });
} else if (what === 'tornado') await g(() => { const d = window.__game.disasters; d.tornado.level = 3; d.tornado.send([-2, 0, 0], [8, -22, 1.7]); });
else await g(() => { const d = window.__game.disasters; d.quake.level = 4; d.quake.start(7); });

let looks = 0;
let differ = 0;
let most = 0;
const examples = [];
for (let k = 0; k < seconds * 4; k++) {
  await wait(250);
  const r = await g(() => {
    const G = window.__game;
    const site = G.site;
    const s = site.s;
    const n = s.pieces.length;
    const terrain = (x, y) => {
      const d = Math.hypot(x + 4, y);
      const t = Math.min(1, Math.max(0, (d - 45) / 60));
      const ease = t * t * (3 - 2 * t);
      const h = Math.sin(x * 0.021 + 1.3) * 6 + Math.cos(y * 0.027 - 0.4) * 5 + Math.sin((x + y) * 0.05) * 2.2 + Math.max(0, d - 120) * 0.12;
      return ease * (h + 4.5);
    };
    // The check as 0.3.3 had it
    const parent = new Int32Array(n).map((_, i) => i);
    const find = (x) => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
    s.welds.forEach((wd, i) => { if (s.joints[i]) parent[find(wd.a)] = find(wd.b); });
    const groups = new Map();
    const anchored = new Set();
    for (let i = 0; i < n; i++) {
      if (!s.bodies[i]) continue;
      const r = find(i);
      if (s.pieces[i].fixed) { anchored.add(r); continue; }
      const list = groups.get(r);
      if (list) list.push(i); else groups.set(r, [i]);
    }
    const boxes = s.pieces.map((_, i) => site.bounds(i));
    const old = [];
    for (const [r, list] of groups) {
      if (anchored.has(r)) continue;
      if (list.some((i) => { const v = s.bodies[i].velocity; return Math.hypot(v[0], v[1], v[2]) > 0.08; })) continue;
      let held = false;
      for (const i of list) {
        const bb = boxes[i];
        if (bb && bb.min.z - terrain((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2) < 0.3) { held = true; break; }
      }
      if (!held) {
        const mine = new Set(list);
        for (const i of list.slice(0, 80)) {
          const bb = boxes[i];
          if (!bb) continue;
          const under = bb.clone();
          under.min.set(bb.min.x - 0.04, bb.min.y - 0.04, bb.min.z - 0.15);
          under.max.set(bb.max.x + 0.04, bb.max.y + 0.04, bb.min.z + Math.min(0.3, (bb.max.z - bb.min.z) * 0.5));
          for (let k = 0; k < boxes.length; k++) {
            const ob = boxes[k];
            if (!ob || mine.has(k)) continue;
            if (ob.min.z < bb.min.z + 0.05 && ob.intersectsBox(under)) { held = true; break; }
          }
          if (held) break;
        }
      }
      if (!held) old.push(list);
    }
    const key = (l) => [...l].sort((a, b) => a - b).join(',');
    const a = new Set(old.map(key));
    const b = new Set(site.hanging().map(key));
    const onlyOld = [...a].filter((x) => !b.has(x));
    const onlyNew = [...b].filter((x) => !a.has(x));
    const describe = (x) => { const ids = x.split(',').map(Number); return { n: ids.length, roles: [...new Set(ids.map((i) => s.pieces[i].role))].slice(0, 4), z: +s.bodies[ids[0]].position[2].toFixed(2) }; };
    return { old: a.size, now: b.size, onlyOld: onlyOld.slice(0, 2).map(describe), onlyNew: onlyNew.slice(0, 2).map(describe), differ: onlyOld.length + onlyNew.length };
  });
  looks++;
  most = Math.max(most, r.now);
  if (r.differ) {
    differ++;
    if (examples.length < 5) examples.push(r);
  }
}
console.log(JSON.stringify({ what, looks, looksThatDiffer: differ, mostHangingAtOnce: most, examples }));
console.log('errors', w.errors.slice(0, 4));
await browser.close();
process.exit(differ ? 1 : 0);
