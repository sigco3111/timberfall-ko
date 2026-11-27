// The game's own checks, as Patch's test reads them: opens the page with ?patch-test=1 in a fresh
// browser (cold: nothing cached), sends no input, and waits for "pass <name>" or "fail <name>: why"
// on the console for every name in patch.json's test.checks. Muted, pointer-lock guarded.
//   node scripts/selftest.mjs [url] [--runs 3] [--level bridge] [--seconds 90]
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { CHROME, CHROME_ARGS, arg } from './lib.mjs';
import { guard } from './no-pointer-lock.mjs';
guard(chromium);
const url = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5342/';
const runs = Number(arg('runs', 3));
const level = arg('level', '');
const limit = Number(arg('seconds', 90)) * 1000;
const checks = JSON.parse(readFileSync(new URL('../patch.json', import.meta.url), 'utf8')).recipe.test.checks;
let bad = 0;
for (let r = 1; r <= runs; r++) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: CHROME_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const t0 = Date.now();
  const seen = new Map();
  const errors = [];
  page.on('console', (m) => {
    const t = m.text();
    const hit = /^(pass|fail) ([a-z0-9-]+)(: .*)?$/.exec(t);
    if (hit && !seen.has(hit[2])) seen.set(hit[2], { ok: hit[1] === 'pass', at: +((Date.now() - t0) / 1000).toFixed(1), why: hit[3] ?? '' });
    else if (m.type() === 'error' && !/Content-Security-Policy directive 'webrtc'/.test(t)) errors.push(t.slice(0, 160));
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(`${url}?patch-test=1${level ? `&level=${level}` : ''}`);
  while (Date.now() - t0 < limit && !(checks.every((c) => seen.has(c)) || [...seen.values()].some((v) => !v.ok))) await page.waitForTimeout(250);
  const state = await page.evaluate(() => { const G = window.__game; return G ? { state: G.state, level: G.site.bridge ? 'bridge' : 'mill', down: Math.round(G.game.mill * 100), charges: G.tools.stats.blasts, shots: G.tools.stats.shots, broken: G.site.s.broken } : null; }).catch(() => null);
  const line = checks.map((c) => { const v = seen.get(c); return v ? `${v.ok ? 'pass' : 'FAIL'} ${c} ${v.at}s${v.why}` : `never ${c}`; }).join(' | ');
  const ok = checks.every((c) => seen.get(c)?.ok) && !errors.length;
  if (!ok) bad++;
  console.log(`run ${r}: ${ok ? 'PASS' : 'FAIL'} in ${((Date.now() - t0) / 1000).toFixed(1)} s | ${line} | ${JSON.stringify(state)}${errors.length ? ` | errors: ${errors.slice(0, 3).join(' ; ')}` : ''}`);
  await browser.close();
}
process.exit(bad ? 1 : 0);
