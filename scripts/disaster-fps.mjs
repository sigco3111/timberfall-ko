// Real-time frame rate through each disaster's peak (muted, pointer-lock guarded): 1920x1080, Chrome's vsync and
// frame cap off so the numbers show headroom. Run under the GPU lock.
//   node scripts/disaster-fps.mjs [tornado|quake|fire|all] [--dist dist] [--size 1920x1080]
import { chromium } from 'playwright';
import { CHROME, CHROME_ARGS, arg, startPreview, watch } from './lib.mjs';
import { guard } from './no-pointer-lock.mjs';
guard(chromium);

const which = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'all';
const [W, H] = String(arg('size', '1920x1080')).split('x').map(Number);
const preview = await startPreview(String(arg('dist', 'dist')));
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [...CHROME_ARGS, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });

/** What to start, how long to wait for its peak (s) and how long to sample it (s). */
const RUNS = {
	tornado: { lead: 9, sample: 12, cam: [16, -30, -4, 0, 9], start: (G) => ((G.disasters.tornado.level = 3), G.disasters.tornado.send([-2, 0, 0], [16, -30, 1.7])) },
	quake: { lead: 2, sample: 14, cam: [4, -22, -2, 0, 5], start: (G) => ((G.disasters.quake.level = 3), G.disasters.quake.start(7)) },
	fire: {
		lead: 40,
		sample: 25,
		cam: [4, -22, -2, 0, 5],
		time: 'dusk',
		start: (G) => {
			const s = G.site.s;
			const boards = s.pieces.map((p, i) => ({ p, i })).filter(({ p }) => (p.role === 'weatherboard' || p.role === 'door') && p.pos[1] < -3.5);
			boards.sort((a, b) => a.p.pos[2] - b.p.pos[2] || a.p.pos[0] - b.p.pos[0]);
			G.disasters.fire.light(boards[0].i);
			G.disasters.fire.light(boards[Math.floor(boards.length * 0.1)].i);
		},
	},
};
const summary = (t) => {
	const s = [...t].sort((a, b) => a - b);
	const avg = t.reduce((a, b) => a + b, 0) / t.length;
	return { fps: +(1000 / avg).toFixed(1), p95ms: +s[Math.floor(s.length * 0.95)].toFixed(1), p99ms: +s[Math.floor(s.length * 0.99)].toFixed(1), worstMs: +s[s.length - 1].toFixed(1), over16ms: t.filter((x) => x > 16.7).length, frames: t.length };
};
for (const [name, run] of Object.entries(RUNS)) {
	if (which !== 'all' && which !== name) continue;
	const page = await browser.newPage({ viewport: { width: W, height: H } });
	const w = watch(page, preview.url);
	await page.goto(`${preview.url}?autostart=1`);
	await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 180000 });
	await page.waitForTimeout(2500);
	const g = (f, a) => page.evaluate(f, a);
	const sample = (ms) => g((ms) => new Promise((res) => { const t = []; let last = performance.now(); const end = last + ms; const f = () => { const n = performance.now(); t.push(n - last); last = n; if (n < end) requestAnimationFrame(f); else res(t); }; requestAnimationFrame(f); }), ms);
	await g(([cam, time]) => { const G = window.__game; G.game.state = 'free'; G.teleport(cam[0], cam[1], 0); G.aimAt([cam[2], cam[3], cam[4]]); if (time) G.disasters.weather.time = time; }, [run.cam, run.time ?? null]);
	await page.waitForTimeout(1500);
	const idle = summary(await sample(3000));
	await g(`(${run.start.toString()})(window.__game)`);
	await page.waitForTimeout(run.lead * 1000);
	const sampling = sample(run.sample * 1000);
	const steps = [];
	for (let k = 0; k < 4; k++) {
		await page.waitForTimeout((run.sample * 1000) / 5);
		steps.push(await g(() => ({ step: window.__game.stats().stepMs, moving: window.__game.stats().moving, burning: window.__game.disasters.fire.count, particles: window.__game.fx.particles.live })));
	}
	const peak = summary(await sampling);
	console.log(JSON.stringify({ name, size: `${W}x${H}`, idle, peak, during: steps, errors: w.errors.slice(0, 4) }));
	await page.close();
}
await browser.close();
preview.stop();
