// Downloads the Sonniss GDC Game Audio Bundle recordings the game's sounds are cut from, file by file, from
// the bundle's public mirror, into SONNISS_DIR (default ../sonniss, which git ignores). Only the files named
// in layers.json and layers-shared.json, and only those not already there. The licence lets a game use
// them, not pass them on: keep them, and the sounds cut from them, out of any repo (MISSING_ASSETS.md).
//   node fetch.mjs            download what's missing
//   node fetch.mjs --check    only ask the mirror whether each file is there
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const S = path.resolve(process.env.SONNISS_DIR ?? '../sonniss');
const BASE = 'https://ftpmirror.your.org/pub/misc/';
const DIR = { 2015: 'sonniss', 2016: 'sonniss2016', 2017: 'sonniss2017', 2018: 'sonniss2018', 2019: 'sonniss2019', 2020: 'sonniss2020' };
const check = process.argv.includes('--check');

const rows = ['layers.json', 'layers-shared.json'].flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const sources = [...new Set(rows.map((r) => r.source))].sort();
const url = (src) => {
  const [year, ...rest] = src.split('/');
  return BASE + DIR[year] + '/individual/' + rest.map(encodeURIComponent).join('/');
};

let got = 0;
let bad = 0;
for (const src of sources) {
  const to = path.join(S, src);
  if (!check && fs.existsSync(to)) continue;
  const res = await fetch(url(src), { method: check ? 'HEAD' : 'GET' });
  if (!res.ok) {
    bad++;
    console.log('missing on the mirror:', res.status, src);
    continue;
  }
  if (check) continue;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(to + '.part'));
  fs.renameSync(to + '.part', to);
  got++;
  console.log('got', src);
}
console.log(`${sources.length} source files, ${check ? 'checked' : `${got} downloaded`}, ${bad} not found`);
if (bad) process.exitCode = 1;
