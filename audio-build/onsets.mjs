// Print a recording's duration and its onsets (times where the short-term energy jumps), to pick slices of
// multi-hit recordings for single-impact takes. node onsets.mjs <file> [threshold dB jump, default 9]
import { spawnSync } from 'node:child_process';

export function decode(file, rate = 22050) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(String(r.stderr));
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength / 4);
}

/** Onsets: 10 ms frames whose energy is `jump` dB over the previous 50 ms and over -40 dBFS; at least 120 ms apart. */
export function onsets(data, rate = 22050, jump = 9) {
  const hop = Math.round(rate * 0.01);
  const e = [];
  for (let i = 0; i + hop <= data.length; i += hop) {
    let s = 0;
    for (let k = 0; k < hop; k++) s += data[i + k] * data[i + k];
    e.push(10 * Math.log10(s / hop + 1e-12));
  }
  const out = [];
  let lastAt = -1;
  for (let f = 5; f < e.length; f++) {
    let prev = -120;
    for (let k = 1; k <= 5; k++) prev = Math.max(prev, e[f - k]);
    if (e[f] > -40 && e[f] - prev > jump && f - lastAt > 12) {
      // peak level over the next 150 ms
      let peak = -120;
      for (let k = 0; k < 15 && f + k < e.length; k++) peak = Math.max(peak, e[f + k]);
      out.push({ t: +(f * 0.01).toFixed(2), db: +peak.toFixed(1) });
      lastAt = f;
    }
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('onsets.mjs')) {
  const file = process.argv[2];
  const d = decode(file);
  const o = onsets(d, 22050, Number(process.argv[3] ?? 9));
  console.log(`${(d.length / 22050).toFixed(2)} s, ${o.length} onsets:`, o.map((x) => `${x.t}(${x.db})`).join(' '));
}
