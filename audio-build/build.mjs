// Timberfall's own sound layers, on top of the ones it shares with Brickfall (public/audio, built by
// shared.mjs from the same Sonniss picks). Licensed recordings from the Sonniss GDC Game
// Audio Bundle: in-game use only, never offered as files, never sent to any AI service.
// Each take: cut, onset-trimmed, mono, faded, to a loudness target (max momentary LUFS for one-shots,
// integrated for tails), limited to -2 dBTP, encoded .ogg and .m4a. Writes ../public/audio/<name>_<k>.*
// and layers.json.   node build.mjs [names...]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { analyze } from './analyze.mjs';

// Where the Sonniss GDC Game Audio Bundle is unpacked (its year folders, 2016 to 2020): SONNISS_DIR. See MISSING_ASSETS.md.
const S = process.env.SONNISS_DIR ?? '../sonniss';
const OUT = path.resolve('../public/audio');
const TMP = path.resolve('tmp');
fs.mkdirSync(TMP, { recursive: true });
const lib = {
  debris: `${S}/2019/Matt Script - You Me & Debris`,
  broken: `${S}/2019/Rock The Speakerbox - Broken`,
  fence: `${S}/2019/InspectorJ - Wooden Fence Destruction`,
  shards: `${S}/2017/Chris Skyes - Shards Broken Glass`,
  airGlass: `${S}/2019/Airborne Sound - Elements Glass`,
};
const A = (dir, file, ss = 0, t = 0, extra = {}) => ({ src: `${dir}/${file}`, ss, t, ...extra });
const SPEC = [
  // Timber splitting across the grain: the crack a post or a beam makes when it lets go
  { name: 'wood_snap', kind: 'oneshot', target: -10, fade: 0.3, takes: [
    A(lib.debris, 'wood_breaking_cracking_snapping_breaking_peeling_bones_break_snap_crack_13.wav', 0.1, 1.2),
    A(lib.broken, 'BROKEN - DESIGNED - WOOD Break Small.wav', 1.65, 1.6),
    A(lib.fence, 'Destruction_Wooden_2.wav', 0.1, 1.5),
    A(lib.broken, 'BROKEN - DESIGNED - WOOD Break Small.wav', 16.8, 1.6),
  ] },
  // A heavy beam landing on the ground
  { name: 'beam_drop', kind: 'oneshot', target: -9, fade: 0.5, takes: [
    A(lib.broken, 'BROKEN - CK - BEAM Wood Ceiling Drop On Concrete.wav', 0.9, 1.8),
    A(lib.broken, 'BROKEN - CK - BEAM Wood Ceiling Drop On Concrete.wav', 2.8, 2.0),
    A(lib.broken, 'BROKEN - CK - BEAM Wood Ceiling Drop On Concrete.wav', 5.75, 2.0),
  ] },
  // A window going: the crack and the fall of the pane
  { name: 'glass_break', kind: 'oneshot', target: -12, fade: 0.4, takes: [
    A(lib.shards, 'Window,Small,Crack,Medium Impact,Bright.wav', 0.3, 0.8),
    A(lib.airGlass, 'Glass,Plate Glass,Thick,Break,Topple,Schoeps.wav', 0.25, 2.6),
    A(lib.shards, 'Window,Small,Break,Medium Impact,Large Amount of Clinking Pieces.wav', 0, 1.6),
  ] },
  // A frame under load: timber and iron straining before it goes
  { name: 'strain', kind: 'tail', target: -19, fade: 0.8, takes: [
    A(lib.broken, 'BROKEN - DESIGNED - MINE SHAFT Wood Metal Stress Very Long 06.wav', 2.4, 3.5),
    A(lib.broken, 'BROKEN - DESIGNED - MINE SHAFT Wood Metal Stress Very Long 06.wav', 8.0, 3.5),
  ] },
];

const run = (args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
};
function loudness(file, kind) {
  const a = analyze(file);
  if (kind !== 'oneshot') {
    const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
    const j = JSON.parse(r.stderr.match(/\{[^{}]*"input_i"[^{}]*\}/)[0]);
    return { ...a, integrated: Number(j.input_i) };
  }
  return a;
}
const channels = (file) => Number(spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim());

const only = process.argv.slice(2);
const out = only.length && fs.existsSync('layers.json') ? JSON.parse(fs.readFileSync('layers.json', 'utf8')).filter((r) => !only.includes(r.name)) : [];
for (const spec of SPEC.filter((x) => !only.length || only.includes(x.name))) {
  spec.takes.forEach((take, k) => {
    const n = k + 1;
    const cut = path.join(TMP, `${spec.name}_${n}_cut.wav`);
    const filters = [];
    if (channels(take.src) > 1) filters.push('pan=mono|c0=0.5*c0+0.5*c1');
    filters.push('silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.004');
    filters.push('afade=t=in:d=0.002');
    filters.push(`afade=t=out:st=${Math.max(0.05, take.t - spec.fade)}:d=${spec.fade}:curve=qsin`);
    run(['-y', '-ss', String(take.ss), '-t', String(take.t + 0.2), '-i', take.src, '-af', filters.join(','), '-t', String(take.t), '-ar', '44100', '-c:a', 'pcm_f32le', cut]);
    const m = loudness(cut, spec.kind);
    const level = spec.kind !== 'oneshot' ? m.integrated : m.lufsMmax;
    const gain = Math.min(spec.target - level, -2 - m.peakDb + 6);
    const done = path.join(TMP, `${spec.name}_${n}.wav`);
    run(['-y', '-i', cut, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.79:attack=1:release=60:level=disabled,aresample=44100`, '-c:a', 'pcm_f32le', done]);
    const base = path.join(OUT, `${spec.name}_${n}`);
    run(['-y', '-i', done, '-c:a', 'libvorbis', '-q:a', '4', `${base}.ogg`]);
    run(['-y', '-i', done, '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', `${base}.m4a`]);
    const enc = analyze(`${base}.ogg`);
    out.push({ name: spec.name, take: n, kind: spec.kind, source: path.relative(S, take.src).replace(/\\/g, '/'), cut: [take.ss, take.t], gainDb: +gain.toFixed(1), after: { peakDb: enc.peakDb, truePeakDb: enc.truePeakDb, rmsDb: enc.rmsDb, lufsMmax: enc.lufsMmax, duration: enc.duration } });
    console.log(`${spec.name}_${n}`.padEnd(16), 'gain', gain.toFixed(1).padStart(6), '| peak', String(enc.peakDb).padStart(5), 'TP', String(enc.truePeakDb).padStart(5), 'LUFS-M', String(enc.lufsMmax).padStart(6), '|', path.basename(take.src).slice(0, 48));
  });
}
fs.writeFileSync('layers.json', JSON.stringify(out, null, 1));
fs.rmSync(TMP, { recursive: true, force: true });
