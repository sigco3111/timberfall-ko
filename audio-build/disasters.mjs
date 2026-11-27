// The disasters' looping beds: a storm's wind, hard rain, the ground's rumble and a fire's crackle, each cut
// from a Sonniss GDC bundle recording (licensed for the game only: never commit the outputs, see
// MISSING_ASSETS.md), made into a seamless loop and written to ../public/audio as <name>_1.ogg and .m4a.
//
//   node disasters.mjs            (needs ffmpeg on PATH; SONNISS_DIR, or the seeds folder's _sonniss)
//
// For each: the loudest stretch of the recording is found, its end is crossfaded into its start so it loops
// without a seam, it is filtered, brought to a mean level and limited.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SONNISS = process.env.SONNISS_DIR ?? resolve(here, '../../../../_sonniss');
const OUT = resolve(here, '../public/audio');
const TMP = resolve(here, 'tmp');

/** name, recording (year/library/file), loop length and crossfade (s), filters, mean level (dB), pitch. */
const BEDS = [
	{ name: 'wind_storm', file: '2020/Coll Anderson - Gentle Wind/EFX SD Design Wind Swells 03.wav', length: 22, fade: 4, filters: 'highpass=f=35,lowpass=f=3200,bass=g=7:f=120', mean: -19, pitch: 0.8 },
	{ name: 'rain', file: '2017/Double Trouble Audio - Rain and Thunder/RATH - Rain Hard Loop 08.wav', length: 16, fade: 2.5, filters: 'highpass=f=140', mean: -24, pitch: 1 },
	{ name: 'quake', file: '2018/Olivier Girardot - Guns & Explosions/Earthquake 3 - Big.wav', length: 20, fade: 4, filters: 'lowpass=f=1400,bass=g=4:f=70', mean: -17, pitch: 1 },
	{ name: 'fire', file: '2020/Coll Anderson - Gentle Wind/EFX SD Fire in Metal Stove 03.wav', length: 18, fade: 3, filters: 'highpass=f=70,bass=g=5:f=160,treble=g=2:f=5000', mean: -21, pitch: 1 },
];

function run(args, input) {
	const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { input, maxBuffer: 1 << 30 });
	if (r.status !== 0) throw new Error(`ffmpeg failed: ${String(r.stderr).slice(-600)}`);
	return r;
}

/** Where the loudest `seconds` of a recording start (s), from its level every half second. */
function loudest(path, seconds) {
	const pcm = run(['-i', path, '-ac', '1', '-ar', '8000', '-f', 'f32le', '-']).stdout;
	const samples = new Float32Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 4));
	const hop = 4000;
	const power = [];
	for (let i = 0; i + hop <= samples.length; i += hop) {
		let s = 0;
		for (let k = 0; k < hop; k++) s += samples[i + k] ** 2;
		power.push(s / hop);
	}
	const n = Math.ceil(seconds * 2);
	let best = 0;
	let top = -1;
	let sum = 0;
	for (let i = 0; i < power.length; i++) {
		sum += power[i];
		if (i >= n) sum -= power[i - n];
		if (i >= n - 1 && sum > top) {
			top = sum;
			best = i - n + 1;
		}
	}
	return best / 2;
}

mkdirSync(TMP, { recursive: true });
mkdirSync(OUT, { recursive: true });
for (const b of BEDS) {
	const src = join(SONNISS, b.file);
	if (!existsSync(src)) {
		console.log(`missing: ${b.file}`);
		continue;
	}
	const L = b.length;
	const X = b.fade;
	// (Pitched down, a recording runs longer: cut that much less of it)
	const cut = (L + X) * b.pitch;
	const start = loudest(src, cut);
	const wav = join(TMP, `${b.name}.wav`);
	const pitch = b.pitch === 1 ? '' : `,asetrate=44100*${b.pitch},aresample=44100`;
	const graph = [
		`[0:a]atrim=start=${start}:end=${start + cut},asetpts=PTS-STARTPTS,aresample=44100,aformat=channel_layouts=stereo${pitch},${b.filters},asplit=3[b0][t0][h0]`,
		`[b0]atrim=start=${X}:end=${L},asetpts=PTS-STARTPTS[body]`,
		`[t0]atrim=start=${L}:end=${L + X},asetpts=PTS-STARTPTS,afade=t=out:st=0:d=${X}:curve=qsin[tail]`,
		`[h0]atrim=start=0:end=${X},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=${X}:curve=qsin[head]`,
		'[tail][head]amix=inputs=2:normalize=0[x]',
		'[body][x]concat=n=2:v=0:a=1[out]',
	].join(';');
	run(['-y', '-i', src, '-filter_complex', graph, '-map', '[out]', wav]);
	const mean = Number(/mean_volume: (-?[\d.]+) dB/.exec(String(run(['-i', wav, '-af', 'volumedetect', '-f', 'null', '-']).stderr))?.[1] ?? -30);
	const gain = b.mean - mean;
	const finish = `volume=${gain.toFixed(1)}dB,alimiter=limit=0.79:attack=5:release=80`;
	run(['-y', '-i', wav, '-af', finish, '-c:a', 'libvorbis', '-q:a', '4', join(OUT, `${b.name}_1.ogg`)]);
	run(['-y', '-i', wav, '-af', finish, '-c:a', 'aac', '-b:a', '128k', join(OUT, `${b.name}_1.m4a`)]);
	console.log(`${b.name}: from ${start.toFixed(1)} s, ${L} s loop, ${gain >= 0 ? '+' : ''}${gain.toFixed(1)} dB`);
}
rmSync(TMP, { recursive: true, force: true });
