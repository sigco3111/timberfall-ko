// A clip of the bridge coming down, as it's played: from the beck, the cannon in hand, three balls
// up into the keystones, and the span folding into the bed. No HUD. Stepped a frame at a time
// (1/60 s each, whatever the machine is doing) and piped to ffmpeg at 60 fps. Muted, pointer-lock guarded.
//   node scripts/bridge-clip.mjs <out.mp4> [seconds=10] [--url http://127.0.0.1:5372/]
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { CHROME, CHROME_ARGS, arg, watch } from './lib.mjs';
import { guard } from './no-pointer-lock.mjs';
guard(chromium);
const [out = 'shots/bridge/clip.mp4', secs = '10'] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] ?? '').startsWith('--'));
const base = String(arg('url', 'http://127.0.0.1:5372/'));
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: CHROME_ARGS });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const w = watch(page, base);
await page.goto(`${base}?level=bridge&autostart=1`);
await page.waitForFunction(() => window.__game && window.__game.state !== 'title', null, { timeout: 120000 });
const g = (f, a) => page.evaluate(f, a);
await page.waitForTimeout(1500);
// No HUD, no credits button: only the canvas
await g(() => { for (const el of document.body.children) if (el.tagName !== 'CANVAS') el.style.display = 'none'; });
await g(() => { const G = window.__game; G.select('cannon'); G.teleport(-2.6, -13.5, 0); G.aimAt([0, 0, -2.6]); });
await page.waitForTimeout(600);
await g(() => window.__game.freeze(true));
const eye = await g(() => window.__game.player.eye.toArray());
const keys = (await g(() => { const G = window.__game; return G.site.bridge.keystones.map((i) => G.site.s.pieces[i].pos); })).sort((a, b) => a[1] - b[1]);
const angles = (p) => { const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]]; const l = Math.hypot(...d); return [Math.atan2(d[1], d[0]), Math.asin(d[2] / l)]; };
// Where the aim goes, and when (frames): the three keystones' undersides, then back to the span as it comes down
// (The far keystone first: its lumps fall behind the next shot's line, not across it)
const T = [[0, [0, 0, -2.6]], [34, [keys[2][0], keys[2][1], -0.82]], [96, [keys[1][0], keys[1][1], -0.82]], [158, [keys[0][0], keys[0][1] + 0.1, -0.86]], [258, [0, 0, -2.2]], [430, [0, 0, -3.4]]];
const FIRE = [44, 108, 170];
const back = (t) => { const c = 1.4; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
const aimAt = (f) => {
  let k = 0;
  while (k + 1 < T.length && T[k + 1][0] <= f) k++;
  const [f0, p0] = T[k];
  if (k === 0) return angles(p0);
  const from = angles(T[k - 1][1]);
  const to = angles(p0);
  // Each move takes about a third of a second and overshoots a touch, as a hand does
  const u = Math.min(1, (f - f0 + 22) / 22);
  const move = f < f0 ? 0 : 1;
  void move;
  return [from[0] + (to[0] - from[0]) * back(u), from[1] + (to[1] - from[1]) * back(u)];
};
// (The move to target k ends at its frame: it starts 22 frames before)
const aimFor = (f) => {
  for (let k = T.length - 1; k >= 1; k--) {
    const start = T[k][0] - 22;
    if (f >= start) {
      const from = angles(T[k - 1][1]);
      const to = angles(T[k][1]);
      const u = Math.min(1, (f - start) / 22);
      const e = k >= 4 ? u * u * (3 - 2 * u) : back(u);
      return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e];
    }
  }
  return angles(T[0][1]);
};
void aimAt;
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '60', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '15', '-preset', 'slow', '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'inherit'] });
const frames = Math.round(Number(secs) * 60);
for (let f = 0; f < frames; f++) {
  const [yaw, pitch] = aimFor(f);
  const fire = FIRE.includes(f);
  await g(([yaw, pitch, fire, release]) => {
    const G = window.__game;
    G.player.yaw = yaw;
    G.player.pitch = pitch;
    if (fire) G.press();
    if (release) G.release();
    G.stepFrames(1, 1 / 60);
  }, [yaw, pitch, fire, FIRE.includes(f - 1)]);
  await page.waitForTimeout(25);
  const shot = await page.screenshot({ type: 'jpeg', quality: 93 });
  if (!ff.stdin.write(shot)) await new Promise((r) => ff.stdin.once('drain', r));
  if (f % 60 === 0) console.log('frame', f, JSON.stringify(await g(() => { const G = window.__game; return { span: +G.site.share('span').toFixed(2), broken: G.site.s.broken, shots: G.tools.stats.shots }; })));
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
console.log(JSON.stringify(await g(() => { const G = window.__game; return { span: +G.site.share('span').toFixed(3), broken: G.site.s.broken, shots: G.tools.stats.shots, hits: G.tools.firstHits.map((h) => h.role) }; })));
console.log('errors', w.errors.slice(0, 5));
await browser.close();
