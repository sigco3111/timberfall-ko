// The HUD with each disaster tool in hand, as a player sees it, and the tools used through the game's own input
// hooks (press, detonate, the E key): stills to shots/disasters/hud-<tool>.jpg. Muted, pointer-lock guarded.
//   node scripts/disaster-hud.mjs [url=http://127.0.0.1:5372/]
import { mkdirSync } from 'node:fs';
import { launch, watch } from './lib.mjs';
const url = process.argv[2] ?? 'http://127.0.0.1:5372/';
mkdirSync('shots/disasters', { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const w = watch(page, url);
await page.goto(`${url}?autostart=1`);
await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 180000 });
await page.waitForTimeout(2000);
const g = (f, a) => page.evaluate(f, a);
const out = {};
for (const tool of ['tornado', 'quake', 'fire']) {
	await g((tool) => { const G = window.__game; G.teleport(-3, -14, 0); G.aimAt(tool === 'fire' ? [-3, -4.1, 4.6] : [-3, 0, 2]); G.select(tool); }, tool);
	await page.waitForTimeout(400);
	// Strength up one (right click), the other setting (E), then use it
	await g(() => window.__game.detonate());
	await page.keyboard.press('KeyE');
	await page.waitForTimeout(200);
	if (tool === 'fire') await g(() => { const G = window.__game; G.teleport(-3, -9, 0); G.aimAt([-3, -4.1, 2.2]); });
	await page.waitForTimeout(300);
	await g(() => window.__game.press());
	await page.waitForTimeout(80);
	await g(() => window.__game.release());
	await page.waitForTimeout(tool === 'fire' ? 6000 : 2500);
	await page.screenshot({ path: `shots/disasters/hud-${tool}.jpg`, type: 'jpeg', quality: 88 });
	out[tool] = await g(() => { const d = window.__game.disasters; return { status: d.status, tornado: d.tornado.active, quake: d.quake.active, fire: d.fire.count, used: window.__game.tools.stats.disasters, hint: document.querySelector('#hint')?.textContent }; });
	// Stop it before the next
	await g(() => { const d = window.__game.disasters; d.tornado.end(); d.quake.stop(); d.fire.douse(); });
	await page.waitForTimeout(1500);
}
await page.keyboard.press('KeyT');
await page.waitForTimeout(300);
out.time = await g(() => window.__game.disasters.weather.time);
console.log(JSON.stringify(out, null, 1));
console.log('errors', w.errors.slice(0, 6));
await browser.close();
