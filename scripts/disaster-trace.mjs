// A frame-time trace of a disaster as a player meets it (muted, pointer-lock guarded): the production build in
// real time, from the click that starts it to its end, the player standing by the mill, at a real window size
// and pixel ratio. Vsync and Chrome's frame cap are off, so a frame's time is what it cost. Run under the GPU lock.
//   node scripts/disaster-trace.mjs <tornado|quake|fire> [--level 3] [--size 2560x1440] [--dpr 1] [--seconds 34]
//        [--stand -2,-12] [--hide particles,rain] [--out shots/trace/x.json] [--dist dist] [--label before]
// Prints frames per second, the slowest frames with when they came and what the main thread was doing in them
// (the game's laps, src/dev/laps.ts), each lap's mean and worst, the worst frame in every second, and the
// solver's bodies, contacts and GPU time through it.
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright';
import { CHROME, CHROME_ARGS, arg, startPreview, watch } from './lib.mjs';
import { guard } from './no-pointer-lock.mjs';
guard(chromium);

const what = process.argv[2] ?? 'tornado';
const level = Number(arg('level', what === 'tornado' ? 3 : 2));
const [W, H] = String(arg('size', '2560x1440')).split('x').map(Number);
const dpr = Number(arg('dpr', 1));
const seconds = Number(arg('seconds', what === 'tornado' ? 34 : what === 'quake' ? 30 : 75));
const stand = String(arg('stand', '-2,-12')).split(',').map(Number);
const hide = String(arg('hide', '')).split(',').filter(Boolean);
const label = String(arg('label', ''));
// The bridge: --q "level=bridge" --stand -2.5,-17 --aim 0,0,-2 (the mode is always on: the disasters are its tools)
const query = String(arg('q', ''));
const aim = String(arg('aim', '-2,0,3')).split(',').map(Number);
const out = String(arg('out', `shots/trace/${what}-${level}${String(arg('q', '')).includes('bridge') ? '-bridge' : ''}-${W}x${H}${dpr !== 1 ? `@${dpr}` : ''}${hide.length ? `-no-${hide.join('-')}` : ''}${label ? `-${label}` : ''}.json`));
mkdirSync(dirname(out), { recursive: true });
/** What else is on the GPU: its load now (%), from nvidia-smi (null if there's none). */
const gpuLoad = () => {
	try {
		return Number(execSync('nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader,nounits', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split('\n')[0]);
	} catch {
		return null;
	}
};

const preview = await startPreview(String(arg('dist', 'dist')));
const idleLoad = [gpuLoad(), gpuLoad()];
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [...CHROME_ARGS, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: dpr });
const w = watch(page, preview.url);
await page.goto(`${preview.url}?autostart=1&mode=disasters${query ? `&${query}` : ''}`);
await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 180000 });
await page.waitForTimeout(3000);
const g = (f, a) => page.evaluate(f, a);
const pixels = await g(() => [document.getElementById('view').width, document.getElementById('view').height]);
await g(
	([what, level, stand, hide, aim]) => {
		const G = window.__game;
		G.game.state = 'free';
		G.teleport(stand[0], stand[1], 0);
		G.aimAt(what === 'fire' ? [stand[0], -4.1, 2.2] : aim);
		G.select(what);
		const d = G.disasters;
		if (what === 'tornado') d.tornado.level = level;
		if (what === 'quake') d.quake.level = level;
		if (hide.includes('particles')) G.fx.particles.object.visible = false;
		// The trace: every frame's time and laps, from now
		const T = (window.__trace = { frames: [], t0: 0, on: false });
		let last = performance.now();
		const f = () => {
			const n = performance.now();
			if (T.on) {
				T.frames.push([n - T.t0, n - last, { ...window.__laps }]);
				for (const k in window.__laps) window.__laps[k] = 0;
			}
			last = n;
			requestAnimationFrame(f);
		};
		requestAnimationFrame(f);
	},
	[what, level, stand, hide, aim],
);
if (what === 'fire') await g(() => { const G = window.__game; G.teleport(-3, -9, 0); G.aimAt([-3, -4.1, 2.2]); });
await page.waitForTimeout(1500);
// Idle first, then the click (the game's own input path)
await g(() => { const T = window.__trace; T.t0 = performance.now(); T.on = true; for (const k in window.__laps) window.__laps[k] = 0; });
await page.waitForTimeout(2000);
const idle = await g(() => { const T = window.__trace; const f = T.frames.splice(0); T.t0 = performance.now(); return f; });
await g(() => window.__game.press());
await page.waitForTimeout(60);
await g(() => window.__game.release());
if (what === 'fire') await g(() => { const G = window.__game; G.teleport(-2, -13, 0); G.aimAt([-2, -4, 4]); });
if (hide.includes('rain')) await g(() => { const r = window.__game.disasters.weather; Object.defineProperty(r.rain, 'visible', { get: () => false, set: () => {} }); });
const during = [];
const loads = [];
// (Sampled every 3 s by the clock; --nosample leaves the run alone: a sample reads the solver back and times a step)
const began = Date.now();
const sample = arg('nosample', false) !== true;
for (let k = 1; k * 3000 <= seconds * 1000; k++) {
	await page.waitForTimeout(Math.max(0, began + k * 3000 - Date.now()));
	loads.push(gpuLoad());
	if (!sample) continue;
	during.push(
		await g(async () => {
			const G = window.__game;
			const st = G.stats();
			const c = await G.site.s.world.solver.readCounters().catch(() => null);
			const p = await G.profile();
			return { at: +((performance.now() - window.__trace.t0) / 1000).toFixed(1), bodies: st.bodies, moving: st.moving, welds: st.welds, particles: G.fx.particles.live, contacts: c?.contacts ?? null, pairs: c?.pairs ?? null, solverMs: p ? +p.total.toFixed(2) : null };
		}),
	);
}
await page.waitForTimeout(Math.max(0, began + seconds * 1000 - Date.now()));
const frames = await g(() => { window.__trace.on = false; return window.__trace.frames; });
await browser.close();
preview.stop();

const stats = (list) => {
	const t = list.map((f) => f[1]);
	const s = [...t].sort((a, b) => a - b);
	const sum = t.reduce((a, b) => a + b, 0);
	return { fps: +(1000 * t.length / sum).toFixed(1), p50: +s[Math.floor(s.length * 0.5)].toFixed(1), p95: +s[Math.floor(s.length * 0.95)].toFixed(1), p99: +s[Math.floor(s.length * 0.99)].toFixed(1), worst: +s[s.length - 1].toFixed(1), over20: t.filter((x) => x > 20).length, over33: t.filter((x) => x > 33.4).length, frames: t.length };
};
const lapNames = [...new Set(frames.flatMap((f) => Object.keys(f[2])))];
const lapStats = Object.fromEntries(lapNames.map((k) => { const v = frames.map((f) => f[2][k] ?? 0); return [k, { mean: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2), worst: +Math.max(...v).toFixed(1) }]; }));
const slow = [...frames].sort((a, b) => b[1] - a[1]).slice(0, 12).map((f) => {
	const top = Object.entries(f[2]).filter(([k]) => k !== 'disasters').sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v.toFixed(1)}`);
	const cpu = Object.entries(f[2]).filter(([k]) => !['brace', 'exposure', 'tornado', 'fire', 'weather'].includes(k)).reduce((a, [, v]) => a + v, 0);
	return { at: +(f[0] / 1000).toFixed(2), ms: +f[1].toFixed(1), mainThread: +cpu.toFixed(1), top };
});
const perSecond = [];
for (let s = 0; s < seconds + 2; s++) {
	const fs = frames.filter((f) => f[0] >= s * 1000 && f[0] < (s + 1) * 1000);
	if (fs.length) perSecond.push({ s, fps: fs.length, worst: +Math.max(...fs.map((f) => f[1])).toFixed(1) });
}
const result = { what, level, css: `${W}x${H}`, dpr, pixels: `${pixels[0]}x${pixels[1]}`, hide, gpuLoadIdle: idleLoad, gpuLoadDuring: loads, idle: stats(idle), run: stats(frames), slowest: slow, laps: lapStats, perSecond, during, errors: w.errors.slice(0, 6) };
writeFileSync(out, JSON.stringify({ ...result, frames: frames.map((f) => [Math.round(f[0]), +f[1].toFixed(2)]) }));
console.log(`== ${what} ${level} at ${result.pixels} (css ${result.css} x${dpr})${hide.length ? ` without ${hide.join(', ')}` : ''}${label ? ` [${label}]` : ''}`);
console.log(`GPU load from others before the run ${idleLoad.join(', ')}%`);
console.log('idle', JSON.stringify(result.idle));
console.log('run ', JSON.stringify(result.run));
console.log('slowest', slow.map((f) => `${f.at}s ${f.ms}ms (main thread ${f.mainThread}: ${f.top.join(', ')})`).join('\n        '));
console.log('laps mean/worst ms', Object.entries(lapStats).filter(([, v]) => v.worst >= 1).map(([k, v]) => `${k} ${v.mean}/${v.worst}`).join(', '));
console.log('worst frame in each second', perSecond.map((p) => `${p.s}:${p.worst}`).join(' '));
console.log('fps in each second', perSecond.map((p) => `${p.s}:${p.fps}`).join(' '));
console.log('solver', during.map((d) => `${d.at}s bodies ${d.bodies} moving ${d.moving} contacts ${d.contacts} gpu ${d.solverMs}ms particles ${d.particles}`).join('\n       '));
console.log('errors', w.errors.slice(0, 4));
