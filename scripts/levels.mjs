// The levels' flow, as a player meets it (muted, pointer-lock guarded): the title says level 1, its
// level button loads level 2's title, Start starts the bridge, one charge under a springing brings
// the span down, the results card offers the way back, and that loads the mill's title again.
// With --pad the cards are driven by a controller (a stand-in standard pad) instead of clicks.
//   node scripts/levels.mjs [url] [--pad] [--shot <file.png>]
import { chromium } from 'playwright';
import { CHROME, CHROME_ARGS, arg, watch } from './lib.mjs';
import { guard } from './no-pointer-lock.mjs';
guard(chromium);
const url = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5342/';
const pad = process.argv.includes('--pad');
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: CHROME_ARGS });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
if (pad) {
  // A standard pad the page can read, its buttons set from here
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const state = { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
    navigator.getGamepads = () => [state, null, null, null];
    window.__pad = (i, on) => { buttons[i].pressed = on; buttons[i].value = on ? 1 : 0; state.timestamp = performance.now(); };
  });
}
const w = watch(page, url);
const g = (f, a) => page.evaluate(f, a);
const wait = (ms) => page.waitForTimeout(ms);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(ok ? 'ok  ' : 'FAIL', name, detail); };
/** Press a card's button: a click, or the pad's D-pad to it and A. */
async function press(id) {
  if (!pad) return page.click(`#card #${id}`);
  const tap = async (i) => { await g((i) => window.__pad(i, true), i); await wait(140); await g((i) => window.__pad(i, false), i); await wait(260); };
  for (let k = 0; k < 6; k++) {
    if (await g((id) => document.querySelector('#card .padfocus')?.id === id, id)) break;
    await tap(15);
  }
  check(`pad ring reaches ${id}`, await g((id) => document.querySelector('#card .padfocus')?.id === id, id));
  await tap(0);
}
const title = () => g(() => ({ level: document.querySelector('#card .lv')?.textContent ?? '', other: document.querySelector('#card #level')?.textContent ?? '', sub: (document.querySelector('#card .sub')?.textContent ?? '').slice(0, 40) }));

await page.goto(url);
await page.waitForSelector('#card #start', { timeout: 120000 });
if (pad) { await g(() => window.__pad(3, true)); await wait(150); await g(() => window.__pad(3, false)); await wait(300); }
let t = await title();
check('the page opens on level 1', /level 1 of 2/i.test(t.level) && /mill/i.test(t.sub), JSON.stringify(t));
check('its title offers level 2', /level 2: hollin beck bridge/i.test(t.other), t.other);
await Promise.all([page.waitForNavigation({ timeout: 60000 }), press('level')]);
await page.waitForSelector('#card #start', { timeout: 120000 });
if (pad) { await g(() => window.__pad(3, true)); await wait(150); await g(() => window.__pad(3, false)); await wait(300); }
t = await title();
check('the level button loads level 2', /level 2 of 2/i.test(t.level) && /bridge/i.test(t.sub) && new URL(page.url()).searchParams.get('level') === 'bridge', JSON.stringify(t));
await press('start');
await page.waitForFunction(() => window.__game?.state === 'play', null, { timeout: 30000 });
const s0 = await g(() => { const G = window.__game; return { pieces: G.site.s.pieces.length, bridge: !!G.site.bridge, job: document.querySelector('#job .t')?.textContent, shots: document.querySelector('#job .tower')?.textContent }; });
check('Start starts the bridge', s0.bridge && /bridge/i.test(s0.job ?? ''), JSON.stringify(s0));
// One charge under the west springing, in the middle of the ring's width, then blow it
await g(() => { const G = window.__game; G.select('charge'); G.teleport(-3.2, 0, 0); G.aimAt([-4.75, 0, -3.3]); });
await wait(300);
await g(() => window.__game.press());
await wait(80);
await g(() => window.__game.release());
await wait(200);
await g(() => { const G = window.__game; G.teleport(-2.5, -15.5, 0); G.aimAt([0, 0, -2.3]); G.detonate(); });
await page.waitForSelector('#card #again', { timeout: 40000 }).catch(() => {});
const s1 = await g(() => { const G = window.__game; return { span: +G.site.share('span').toFixed(3), stars: G.game.stars, state: G.state, broken: G.site.s.broken, card: document.querySelector('#card h1')?.textContent, next: document.querySelector('#card #level')?.textContent, rows: [...document.querySelectorAll('#card td')].map((x) => x.textContent).slice(0, 4) }; });
check('one charge under a springing brings the span down', s1.span > 0.72, JSON.stringify(s1));
check('three stars and the results card', s1.stars === 3 && s1.state === 'end', `${s1.stars} stars, ${s1.card}`);
check('the results offer the way back to level 1', /level 1: hollin's mill/i.test(s1.next ?? ''), s1.next);
if (arg('shot', '')) await page.screenshot({ path: String(arg('shot', '')) });
await Promise.all([page.waitForNavigation({ timeout: 60000 }), press('level')]);
await page.waitForSelector('#card #start', { timeout: 120000 });
t = await title();
check('and that loads the mill again', /level 1 of 2/i.test(t.level) && !new URL(page.url()).searchParams.has('level'), JSON.stringify(t));
const script = await g(() => [...document.scripts].map((s) => s.src).filter((s) => /assets\/index-/.test(s)).map((s) => s.split('/').pop())[0] ?? '');
console.log('build:', script);
const errors = w.errors.filter((e) => !/favicon/.test(e));
check('no console errors', errors.length === 0, errors.slice(0, 4).join(' | '));
check('nothing asked of another host', w.offHost.length === 0, w.offHost.slice(0, 3).join(' '));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `FAILED ${failed.length} of ${results.length}` : `PASS ${results.length} of ${results.length}`);
process.exit(failed.length ? 1 : 0);
