// Frame-stepped runs of a disaster, for looking at what it does (muted, pointer-lock guarded).
//   node scripts/disaster.mjs <tornado|quake|fire> [--level n] [--seconds 30] [--out shots/disasters/x]
//        [--time day|dusk|night] [--cam x,y,tx,ty,tz] [--every 2] [--clip] [--w 1280 --h 720] [--seed n]
//        [--at x,y] [--length n] [--url http://127.0.0.1:5372/]
// It steps the game's clock by hand, 1/60 s a frame, takes a still every `every` seconds (or every frame with
// --clip, as frames for ffmpeg) and prints what's standing at each. Stills go to <out>/t<seconds>.jpg.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arg, launch, startPreview, watch } from './lib.mjs';

const what = process.argv[2] ?? 'tornado';
const level = Number(arg('level', what === 'tornado' ? 3 : 2));
const seconds = Number(arg('seconds', 30));
const out = String(arg('out', `shots/disasters/${what}-${level}`));
const time = String(arg('time', 'day'));
const every = Number(arg('every', 2));
const clip = arg('clip', false) === true;
const W = Number(arg('w', 1280));
const H = Number(arg('h', 720));
const seed = Number(arg('seed', 7));
const camArg = arg('cam', null);
const atArg = arg('at', null);
const length = Number(arg('length', 0));
const lead = Number(arg('lead', 0));
// Tuning: --set field.dragCoefficient=1,field.sealed=0.2 (paths on __game.disasters)
const sets = String(arg('set', '')).split(',').filter(Boolean).map((s) => s.split('='));
mkdirSync(out, { recursive: true });

const given = arg('url', null);
const preview = given ? null : await startPreview(String(arg('dist', 'dist')));
const url = given ? String(given) : preview.url;
const browser = await launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
const w = watch(page, url);
await page.goto(`${url}?autostart=1${arg('q', '') ? `&${arg('q', '')}` : ''}`);
await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 180000 }).catch(async (e) => {
	console.log('did not start:', await page.evaluate(() => document.querySelector('#loading .s')?.textContent + ' | ' + document.querySelector('#loading .e')?.textContent));
	console.log('errors', w.errors.slice(0, 12), 'warnings', w.warnings.slice(0, 12));
	await browser.close();
	preview?.stop();
	throw e;
});
await page.waitForTimeout(1500);
const g = (f, a) => page.evaluate(f, a);

const CAMS = { tornado: [14, -34, -4, 0, 7], quake: [9, -24, -3, 0, 4.5], fire: [7, -22, -3, 0, 4.5] };
const cam = camArg ? String(camArg).split(',').map(Number) : CAMS[what];
await g(
	([cam, time]) => {
		const G = window.__game;
		G.cinema(true);
		// (Nothing over the picture: the credits button too)
		document.head.append(Object.assign(document.createElement('style'), { textContent: 'body > *:not(canvas) { display: none !important }' }));
		G.game.state = 'free';
		G.teleport(cam[0], cam[1], 0);
		G.aimAt([cam[2], cam[3], cam[4]]);
		G.disasters.weather.time = time;
		G.freeze(true);
	},
	[cam, time],
);
await g((sets) => {
	for (const [path, value] of sets) {
		const keys = path.split('.');
		let o = window.__game.disasters;
		for (const k of keys.slice(0, -1)) o = o[k];
		o[keys.at(-1)] = Number(value);
	}
}, sets);
/** Step `n` frames, letting readbacks land between them. */
const step = (n) =>
	g(async (n) => {
		const G = window.__game;
		for (let k = 0; k < n; k++) {
			G.stepFrames(1, 1 / 60);
			await new Promise((r) => requestAnimationFrame(r));
		}
	}, n);
// The light settles to the time of day before anything starts
await step(time === 'day' ? 30 : 240);

const at = atArg ? String(atArg).split(',').map(Number) : [-2, 0];
await g(
	([what, level, at, seed, length]) => {
		const G = window.__game;
		const d = G.disasters;
		if (what === 'tornado') {
			d.tornado.level = level;
			d.tornado.send([at[0], at[1], 0], [G.player.eye.x, G.player.eye.y, 1.7]);
		} else if (what === 'quake') {
			d.quake.level = level;
			d.quake.length = length;
			d.quake.start(seed);
		} else {
			// Lit low on the south wall's cladding, and at a door
			const s = G.site.s;
			const boards = s.pieces.map((p, i) => ({ p, i })).filter(({ p }) => (p.role === 'weatherboard' || p.role === 'door') && p.pos[1] < -3.5);
			boards.sort((a, b) => a.p.pos[2] - b.p.pos[2] || a.p.pos[0] - b.p.pos[0]);
			for (let k = 0; k < Math.max(1, level); k++) d.fire.light(boards[Math.floor((k / Math.max(1, level)) * boards.length * 0.2)].i);
		}
	},
	[what, level, at, seed, length],
);
if (lead > 0) await step(Math.round(lead * 60));

const stat = () =>
	g(() => {
		const G = window.__game;
		const s = G.site.s;
		let fastest = 0;
		let standing = 0;
		const byMat = {};
		for (let i = 0; i < s.pieces.length; i++) {
			const b = s.bodies[i];
			const p = s.pieces[i];
			if (p.fixed) continue;
			byMat[p.mat] ??= [0, 0];
			byMat[p.mat][1]++;
			if (!b) continue;
			const v = b.velocity;
			fastest = Math.max(fastest, Math.hypot(v[0], v[1], v[2]));
			if (!G.site.down[i]) {
				standing++;
				byMat[p.mat][0]++;
			}
		}
		const st = G.stats();
		return { broken: st.broken, mill: st.mill, tower: st.tower, moving: st.moving, bodies: st.bodies, fastest: +fastest.toFixed(1), standing, byMat, burning: G.disasters.fire.count, hanging: st.hanging, storm: +G.disasters.weather.storm.toFixed(2), sun: +G.view.sun.intensity.toFixed(2) };
	});

const log = [];
const shot = (name) => page.screenshot({ path: join(out, name), type: 'jpeg', quality: clip ? 93 : 88 });
if (clip) {
	const frames = Math.round(seconds * 60);
	for (let f = 0; f < frames; f++) {
		await step(1);
		await shot(`f${String(f).padStart(5, '0')}.jpg`);
	}
	log.push({ t: seconds, ...(await stat()) });
} else {
	await shot('t000.jpg');
	log.push({ t: 0, ...(await stat()) });
	for (let t = every; t <= seconds + 1e-6; t += every) {
		await step(Math.round(every * 60));
		await shot(`t${String(Math.round(t * 10)).padStart(3, '0')}.jpg`);
		const s = await stat();
		log.push({ t, ...s });
		console.log(`t=${t} broken=${s.broken} mill=${s.mill} tower=${s.tower} moving=${s.moving} fastest=${s.fastest} standing=${s.standing} burning=${s.burning} storm=${s.storm} sun=${s.sun} ${Object.entries(s.byMat).map(([m, [a, b]]) => `${m} ${a}/${b}`).join(' ')}`);
	}
}
writeFileSync(join(out, 'log.json'), JSON.stringify({ what, level, time, seed, cam, log, errors: w.errors.slice(0, 20) }, null, 1));
console.log('errors', w.errors.slice(0, 8));
await browser.close();
preview?.stop();
