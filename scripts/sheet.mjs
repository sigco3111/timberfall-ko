// A contact sheet of a frame-stepped run's stills (scripts/disaster.mjs): every still in a folder, in time
// order, each with its time, tiled into one picture.
//   node scripts/sheet.mjs <folder> <out.jpg> [--cols 4] [--width 640] [--pick 0,4,8,12]
import { spawnSync } from 'node:child_process';
import { readdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { arg } from './lib.mjs';

const [folder, out] = process.argv.slice(2);
const cols = Number(arg('cols', 4));
const width = Number(arg('width', 640));
const pick = arg('pick', null);
let files = readdirSync(folder).filter((f) => /^t\d+\.jpg$/.test(f)).sort((a, b) => Number(a.slice(1, -4)) - Number(b.slice(1, -4)));
if (pick) {
	const want = new Set(String(pick).split(',').map((s) => Number(s) * 10));
	files = files.filter((f) => want.has(Number(f.slice(1, -4))));
}
const rows = Math.ceil(files.length / cols);
const list = join(folder, 'sheet.txt');
writeFileSync(list, files.map((f) => `file '${resolve(folder, f).replaceAll('\\', '/')}'\nduration 1`).join('\n'));
// Each still's time is in its name (t120 = 12.0 s): drawn from a per-frame table
const times = files.map((f) => `${Number(f.slice(1, -4)) / 10} s`);
const label = times.map((t, i) => `drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='${t}':x=14:y=12:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=8:enable='eq(n\\,${i})'`).join(',');
const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${width}:-1,${label},tile=${cols}x${rows}`, '-frames:v', '1', '-q:v', '3', out], { stdio: 'inherit' });
rmSync(list);
process.exit(r.status ?? 1);
