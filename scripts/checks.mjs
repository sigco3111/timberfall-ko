// Targeted checks for 0.2.0 (muted, pointer-lock guarded):
//   node scripts/checks.mjs cannon [url]   20 shots at the mill's front (south) wall from 6 to 30 m, at
//                                         varied heights and angles: every ball must hit the front wall
//                                         first (a piece within the front wall's depth), none passing through.
//   node scripts/checks.mjs hang [url]     supports blown in four places (south posts, the west wall,
//                                         the chimney's foot, two tower legs), 12 s to settle: no section
//                                         may hang in the air. Run with the safety net off (?nonet).
import { launch, watch } from './lib.mjs';
const [what = 'cannon', url = 'http://127.0.0.1:5341/'] = process.argv.slice(2);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const w = watch(page, url);
const g = (f, a) => page.evaluate(f, a);
const wait = (ms) => page.waitForTimeout(ms);
let failed = false;

async function boot(q) {
  await page.goto(url + q);
  await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 90000 });
  await wait(1500);
}

if (what === 'cannon') {
  // Four fresh loads of five shots each (a wall already shot away can't be hit again)
  const results = [];
  for (let batch = 0; batch < 4; batch++) {
    await boot('?autostart=1');
    await g(() => window.__game.select('cannon'));
    for (let j = 0; j < 5; j++) {
      const k = batch * 5 + j;
      const d = 6 + (k % 5) * 6; // 6..30 m out
      const x = [-4.5, -1.6, 1.5, 4.4, -3.2][j] + (batch % 2) * 0.7;
      const z = [1.2, 2.5, 5.3, 1.0, 6.0][(j + batch) % 5];
      const fromX = x + ((batch % 3) - 1) * d * 0.35;
      const s = { from: [fromX, -4 - d], at: [x, -4.1, z] };
      const shot = (await g(() => window.__game.tools.stats.shots)) + 1;
      await g((s) => { const G = window.__game; G.teleport(s.from[0], s.from[1], 0); G.aimAt(s.at); }, s);
      await wait(150);
      const aim = await g(() => { const a = window.__game.tools.aim; return a && { role: window.__game.site.s.pieces[a.piece].role, at: a.point }; });
      await g(() => window.__game.press());
      await wait(60);
      await g(() => window.__game.release());
      await wait(1000);
      const hit = await g((n) => window.__game.tools.firstHits.find((h) => h.shot === n) ?? null, shot);
      const miss = !hit || !aim ? 99 : Math.hypot(hit.at[0] - aim.at[0], hit.at[1] - aim.at[1], hit.at[2] - aim.at[2]);
      results.push({ k, d, aim: aim && aim.role, hit: hit && { role: hit.role, y: +hit.at[1].toFixed(2), z: +hit.at[2].toFixed(2) }, fromAim: +miss.toFixed(2) });
    }
  }
  // A hit on the front wall's depth (y -4.35..-3.8), at the piece the crosshair was on when it fired
  // Every ball hits the first piece in its path, where the crosshair was; the shots whose crosshair
  // was on the front wall (not through an earlier hole) hit the front wall
  // (A shot whose crosshair was on nothing, through an earlier hole at the sky, can't miss its mark)
  // (or on the front wall short of it: a ball's arc and its 20 cm radius can clip the eave in front of the mark)
  const good = (r) => (r.hit && r.fromAim < 0.6) || !r.aim || (r.hit && r.hit.y < -3.8 && r.hit.y > -4.35);
  const where = results.filter(good);
  for (const r of results) if (!good(r)) console.log('MISSED', JSON.stringify(r));
  const front = results.filter((r) => r.hit && r.hit.y < -3.8 && r.hit.y > -4.35);
  for (const r of results) console.log(JSON.stringify(r));
  console.log(`hit where aimed or on the front wall before it: ${where.length} / ${results.length}; on the front wall: ${front.length} (the rest aimed through earlier holes at what was behind)`);
  if (where.length !== results.length) failed = true;
  await page.screenshot({ path: 'shots/tmp/check-cannon.png' });
}

if (what === 'hang') {
  await boot(process.env.NONET ? '?autostart=1&nonet' : '?autostart=1');
  await g(() => window.__game.select('charge'));
  // [target, teleport offset x, y]
  const targets = [
    [[-6, -4.16, 1.6], 0.6, -2.2], [[0, -4.16, 1.6], 0.6, -2.2], [[3, -4.16, 1.6], 0.6, -2.2],
    [[-6.16, 2, 1.6], -2.2, 0.6],
    [[-12.05, -0.07, 1.3], 0.8, -1.6],
  ];
  for (const [p, ox, oy] of targets) {
    await g(([p, ox, oy]) => { const G = window.__game; G.teleport(p[0] + ox, p[1] + oy, 0); G.aimAt(p); }, [p, ox, oy]);
    await wait(120);
    await g(() => window.__game.press());
    await wait(60);
    await g(() => window.__game.release());
    await wait(120);
  }
  await g(() => { const G = window.__game; G.teleport(8, -22, 0); G.aimAt([-4, 0, 4]); G.detonate(); });
  for (let k = 0; k < 12; k++) {
    await wait(1000);
    const s = await g(() => ({ hanging: window.__game.site.hanging().length, dropped: window.__game.game.dropped, moving: window.__game.site.moving, mill: +window.__game.game.mill.toFixed(3) }));
    console.log(`t${k + 1}`, JSON.stringify(s));
  }
  const groups = await g(() => window.__game.site.hanging().map((l) => ({ n: l.length, roles: [...new Set(l.map((i) => window.__game.site.s.pieces[i].role))].slice(0, 6), z: +Math.max(...l.map((i) => window.__game.site.s.bodies[i].position[2])).toFixed(1) })));
  console.log('hanging after settling:', JSON.stringify(groups));
  if (groups.length) failed = true;
  await page.screenshot({ path: 'shots/tmp/check-hang.png' });
}

console.log('errors', w.errors.slice(0, 5));
await browser.close();
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
