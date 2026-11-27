// Headless (muted, pointer-lock guarded) look at the game: node scripts/play.mjs <scenario> [out prefix]
// Prints stats and console errors; saves screenshots. GAME_URL overrides the dev server.
import { launch, watch } from './lib.mjs';
const [scenario = 'look', out = 'shots/tmp/play'] = process.argv.slice(2);
const url = process.env.GAME_URL ?? 'http://127.0.0.1:5341/';
const W = Number(process.env.W ?? 1280), H = Number(process.env.H ?? 720);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
const w = watch(page, url);
const t0 = Date.now();
await page.goto(url + (process.env.Q ?? '?autostart=1'));
await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 90000 }).catch(async (e) => { console.log('boot timeout', w.errors, await page.evaluate(() => document.body.innerText.slice(0, 400))); throw e; });
console.log('boot s', ((Date.now() - t0) / 1000).toFixed(1));
const g = (f, a) => page.evaluate(f, a);
const stats = () => g(() => window.__game.stats());
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `${out}-${n}.png` });
const S = {
  async look() {
    await wait(1500);
    console.log(JSON.stringify(await stats()));
    await shot('spawn');
    await g(() => { window.__game.teleport(-14, -12, 0); window.__game.aimAt([-2, 0, 4]); });
    await wait(800);
    await shot('corner');
    await g(() => { window.__game.teleport(6, -9, 0); window.__game.aimAt([-1, -4, 2.5]); });
    await wait(800);
    await shot('close');
    console.log(JSON.stringify(await stats()));
  },
  async charges() {
    await g(() => { const G = window.__game; G.teleport(-3, -7.5, 0); G.select('charge'); });
    await wait(500);
    for (const p of (process.env.CHARGES ? JSON.parse(process.env.CHARGES) : [[-6, -4.16, 1.6], [-3, -4.16, 1.6], [0, -4.16, 1.6], [3, -4.16, 1.6]])) {
      await g((p) => { const G = window.__game; G.teleport(p[0] + (p[3] ?? 0.6), p[1] - (p[4] ?? 2.2), 0); G.aimAt(p); }, p);
      await wait(100);
      await g(() => window.__game.press());
      await wait(120);
      await g(() => window.__game.release());
      await wait(150);
      console.log('aim', p, JSON.stringify(await g(() => { const a = window.__game.tools.aim; return a && { piece: window.__game.site.s.pieces[a.piece].role, d: +a.distance.toFixed(2) }; })));
    }
    console.log('set', JSON.stringify((await stats()).tools));
    const cam = process.env.CAM ? JSON.parse(process.env.CAM) : [-2, -20, -3, -2, 3];
    await g((c) => { const G = window.__game; G.teleport(c[0], c[1], 0); G.aimAt([c[2], c[3], c[4]]); }, cam);
    await wait(400);
    await shot('wired');
    await g(() => window.__game.detonate());
    for (let k = 0; k < 12; k++) { await wait(330); await shot(`blast${k}`); }
    await wait(2000);
    console.log(JSON.stringify(await stats()));
    await shot('after');
    await g(() => { const G = window.__game; G.teleport(-14, -9, 0); G.aimAt([-6, 0, 6]); });
    await wait(600);
    await shot('after-west');
    console.log(JSON.stringify(await g(() => { const s = window.__game.site.s; return s.pieces.map((p, i) => ({ i, r: p.role, z: s.bodies[i] ? +s.bodies[i].position[2].toFixed(1) : -1, x: s.bodies[i] ? +s.bodies[i].position[0].toFixed(1) : 0, held: s.holding(i).length })).filter((o) => o.z > 5 && o.x < -4).slice(0, 30); })));
  },
  async tower() {
    await g(() => window.__game.select('cutter'));
    for (const [x, y] of [[-12.05, 0.05], [-12.05, 2.95]]) {
      await g(([x, y]) => { const G = window.__game; G.teleport(x + 1.1, y - 0.6, 0); G.aimAt([x, y, 1.2]); G.press(); }, [x, y]);
      await wait(1700);
      await g(() => window.__game.release());
    }
    await g(() => { const G = window.__game; G.teleport(-9, -16, 0); G.aimAt([-10, 1, 5]); });
    for (let k = 0; k < 12; k++) { await wait(330); await shot(`tw${k}`); }
    console.log(JSON.stringify(await stats()));
  },
  async end() {
    await wait(1000);
    await g(() => window.__game.results());
    await wait(600);
    await shot('end');
    await page.click('#keep');
    await wait(500);
    console.log(JSON.stringify(await stats()));
  },
  async hands() {
    for (const t of ['sledge', 'charge', 'cannon']) { await g((t) => window.__game.select(t), t); await wait(700); await shot(`hand-${t}`); }
  },
  async tools() {
    const G = (f, a) => g(f, a);
    // Sledge: three full swings at the brick panel west of the barn door
    await G(() => { const G = window.__game; G.teleport(-1.6, -5.9, 0); G.select('sledge'); G.aimAt([-1.5, -4.1, 1.2]); });
    for (let k = 0; k < 3; k++) { await G(() => window.__game.press()); await wait(650); await G(() => window.__game.release()); await wait(500); }
    await shot('sledge');
    console.log('sledge', JSON.stringify((await stats()).tools), 'broken', (await stats()).broken);
    // Cannon: four balls through the upper south wall from the yard
    await G(() => { const G = window.__game; G.teleport(-2, -18, 0); G.select('cannon'); });
    for (const x of [-4.5, -1.5, 1.5, 4.5]) { await G((x) => { window.__game.aimAt([x, -4, 5.5]); window.__game.press(); }, x); await wait(60); await G(() => window.__game.release()); await wait(450); }
    await wait(800);
    await shot('cannon');
    console.log('cannon', JSON.stringify(await stats()));
    // Cutter: cut both lower segments of the tower's two east legs
    await G(() => { const G = window.__game; G.select('cutter'); });
    for (const [x, y] of [[-12.05, 0.05], [-12.05, 2.95]]) {
      await G(([x, y]) => { const G = window.__game; G.teleport(x + 1.1, y - 0.6, 0); G.aimAt([x, y, 1.2]); G.press(); }, [x, y]);
      await wait(1900);
      await G(() => window.__game.release());
      await wait(200);
    }
    await G(() => { const G = window.__game; G.teleport(-2, -14, 0); G.aimAt([-13.5, 1.5, 6]); });
    for (let k = 0; k < 4; k++) { await wait(1000); await shot(`tower${k}`); }
    console.log('cutter', JSON.stringify(await stats()));
  },
};
await S[scenario]();
console.log('errors', w.errors.slice(0, 8));
console.log('warnings', w.warnings.filter((x) => !x.includes('Clock')).slice(0, 5));
await browser.close();
