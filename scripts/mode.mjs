// The Disasters mode's flow, as a player meets it (muted, pointer-lock guarded): the title's Disasters button
// loads the mode's title, Start starts it with no clock and the three disasters on the bar, each of them does
// its thing, the level button keeps the mode on the bridge (no fire there), and Scored job goes back.
// And the other way round: the scored job has only its three tools, and T does nothing there.
// With --pad the cards are driven by a controller (a stand-in standard pad) instead of clicks.
//   node scripts/mode.mjs [url] [--pad] [--shot <folder>]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { CHROME, CHROME_ARGS, arg, watch } from './lib.mjs';
import { guard } from './no-pointer-lock.mjs';
guard(chromium);
const url = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5342/';
const pad = process.argv.includes('--pad');
const shots = arg('shot', '');
if (shots) mkdirSync(String(shots), { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: CHROME_ARGS });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
if (pad) {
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
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(ok ? 'ok  ' : 'FAIL', name, detail); };
const tap = async (i) => { await g((i) => window.__pad(i, true), i); await wait(140); await g((i) => window.__pad(i, false), i); await wait(260); };
/** Press a card's button: a click, or the pad's D-pad to it and A. */
async function press(id) {
  if (!pad) return page.click(`#card #${id}`);
  for (let k = 0; k < 6; k++) {
    if (await g((id) => document.querySelector('#card .padfocus')?.id === id, id)) break;
    await tap(15);
  }
  check(`pad ring reaches ${id}`, await g((id) => document.querySelector('#card .padfocus')?.id === id, id));
  await tap(0);
}
const wake = async () => { if (pad) { await g(() => window.__pad(3, true)); await wait(150); await g(() => window.__pad(3, false)); await wait(300); } };
const card = () => g(() => ({ lv: document.querySelector('#card .lv')?.textContent ?? '', buttons: [...document.querySelectorAll('#card button')].map((b) => b.textContent), sub: (document.querySelector('#card .sub')?.textContent ?? '').slice(0, 60) }));
const bar = () => g(() => [...document.querySelectorAll('#bar .slot .n')].map((n) => n.textContent));
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.jpg`, type: 'jpeg', quality: 88 }); };

await page.goto(url);
await page.waitForSelector('#card #start', { timeout: 120000 });
await wake();
let c = await card();
check('the job title offers Disasters', c.buttons.includes('Disasters'), JSON.stringify(c.buttons));
check('the job has three tools', (await bar()).join() === 'Sledge,Charges,Cannon', (await bar()).join());
await shot('title-job');
await Promise.all([page.waitForNavigation({ timeout: 60000 }), press('mode')]);
await page.waitForSelector('#card #start', { timeout: 120000 });
await wake();
c = await card();
check('the button loads the mode', /disasters/i.test(c.lv) && new URL(page.url()).searchParams.get('mode') === 'disasters', JSON.stringify(c));
check('its title offers the other level and the way back', c.buttons.some((b) => /level 2/i.test(b)) && c.buttons.includes('Scored job'), JSON.stringify(c.buttons));
await shot('title-mode');
await press('start');
await page.waitForFunction(() => window.__game?.state === 'free', null, { timeout: 30000 });
check('Start starts it free: no clock', await g(() => window.__game.state === 'free' && document.querySelector('#clock').hidden));
check('six tools on the mill', (await bar()).join() === 'Sledge,Charges,Cannon,Tornado,Quake,Fire', (await bar()).join());
// Each disaster through the game's own input: its number key, a click, right click for strength, T for the time
const use = async (key, aim) => {
  await page.keyboard.press(key);
  await g((aim) => { const G = window.__game; G.teleport(-3, -12, 0); G.aimAt(aim); }, aim);
  await wait(250);
  await g(() => window.__game.detonate());
  await wait(120);
  await g(() => window.__game.press());
  await wait(80);
  await g(() => window.__game.release());
  await wait(900);
};
await use('Digit4', [-3, 0, 2]);
check('4: a tornado is called, a strength up', await g(() => window.__game.disasters.tornado.active && window.__game.disasters.tornado.level === 4));
await shot('mode-tornado');
await g(() => window.__game.disasters.tornado.end());
await use('Digit5', [-3, 0, 2]);
check('5: the ground shakes, a magnitude up', await g(() => window.__game.disasters.quake.active && window.__game.disasters.quake.level === 3));
await g(() => window.__game.disasters.quake.stop());
await page.keyboard.press('Digit6');
await g(() => { const G = window.__game; G.teleport(-3, -9, 0); G.aimAt([-3, -4.1, 2.2]); });
await wait(300);
await g(() => window.__game.press());
await wait(80);
await g(() => window.__game.release());
await wait(2500);
check('6: timber is alight', await g(() => window.__game.disasters.fire.count > 0));
await shot('mode-fire');
await g(() => window.__game.disasters.fire.douse());
await page.keyboard.press('KeyT');
await wait(300);
check('T changes the time of day', await g(() => window.__game.disasters.weather.time === 'dusk' && /dusk/i.test(document.querySelector('#job .tower').textContent)));
check('charges and cannonballs are not counted down to nothing', await g(() => window.__game.tools.chargesLeft > 50 && window.__game.tools.ballsLeft > 50));
// Pause, and the way back to the job from there
if (pad) await tap(9);
else await g(() => document.exitPointerLock?.());
await wait(500);
check('it pauses', await g(() => window.__game.state === 'paused'));
const paused = await card();
check('the pause card offers the scored job', paused.buttons.includes('Scored job'), JSON.stringify(paused.buttons));
// The mode on the bridge: from the mode's title, the level button
await page.goto(`${url}?mode=disasters`);
await page.waitForSelector('#card #start', { timeout: 120000 });
await wake();
await Promise.all([page.waitForNavigation({ timeout: 60000 }), press('level')]);
await page.waitForSelector('#card #start', { timeout: 120000 });
await wake();
c = await card();
const u = new URL(page.url()).searchParams;
check('the level button keeps the mode on the bridge', /disasters/i.test(c.lv) && u.get('level') === 'bridge' && u.get('mode') === 'disasters', JSON.stringify(c));
await press('start');
await page.waitForFunction(() => window.__game?.state === 'free', null, { timeout: 30000 });
check('five tools on the bridge: no fire', (await bar()).join() === 'Sledge,Charges,Cannon,Tornado,Quake', (await bar()).join());
await shot('mode-bridge');
// Back to the scored job from the bridge's mode title
await page.goto(`${url}?mode=disasters&level=bridge`);
await page.waitForSelector('#card #start', { timeout: 120000 });
await wake();
await Promise.all([page.waitForNavigation({ timeout: 60000 }), press('mode')]);
await page.waitForSelector('#card #start', { timeout: 120000 });
await wake();
c = await card();
check('Scored job goes back to the job', /level 2 of 2/i.test(c.lv) && !new URL(page.url()).searchParams.has('mode'), JSON.stringify(c));
await press('start');
await page.waitForFunction(() => window.__game?.state === 'play', null, { timeout: 30000 });
await page.keyboard.press('Digit4');
await page.keyboard.press('KeyT');
await wait(300);
check('the job has no disasters: 4 and T do nothing', await g(() => window.__game.tools.current === 'sledge' && window.__game.disasters.weather.time === 'day' && !document.querySelector('#clock').hidden));
// Patch's test flag wins over the mode
await page.goto(`${url}?patch-test=1&mode=disasters`);
await page.waitForFunction(() => window.__game && window.__game.state === 'play', null, { timeout: 120000 });
check("under Patch's test the flag plays the scored job", (await bar()).join() === 'Sledge,Charges,Cannon');
check('no console errors', w.errors.length === 0, w.errors.slice(0, 3).join(' | '));
const bad = results.filter((r) => !r.ok).length;
console.log(bad ? `FAIL ${bad} of ${results.length}` : `PASS ${results.length} of ${results.length}`);
await browser.close();
process.exit(bad ? 1 : 0);
