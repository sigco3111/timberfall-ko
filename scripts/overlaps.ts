// Finds pieces that overlap without a weld between them (they would push apart at the first step):
// node --experimental-strip-types scripts/overlaps.ts
import { buildMill } from '../src/level/mill.ts';
import { rotate, type Piece } from '../src/physics/builder.ts';

const { builder: b } = buildMill();
const welded = new Set(b.welds.map((w) => `${Math.min(w.a, w.b)},${Math.max(w.a, w.b)}`));
const axes = (p: Piece) => [rotate(p.rot, [1, 0, 0]), rotate(p.rot, [0, 1, 0]), rotate(p.rot, [0, 0, 1])];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Penetration depth along the least axis (SAT), or <= 0 if separated. */
function depth(A: Piece, B: Piece): number {
  const aa = axes(A), ba = axes(B);
  const d = [B.pos[0] - A.pos[0], B.pos[1] - A.pos[1], B.pos[2] - A.pos[2]];
  const cands = [...aa, ...ba];
  for (const x of aa) for (const y of ba) { const c = cross(x, y); const l = Math.hypot(...c); if (l > 1e-4) cands.push(c.map((v) => v / l)); }
  let min = Infinity;
  for (const n of cands) {
    const ra = aa.reduce((s, ax, i) => s + Math.abs(dot(ax, n)) * A.size[i] / 2, 0);
    const rb = ba.reduce((s, ax, i) => s + Math.abs(dot(ax, n)) * B.size[i] / 2, 0);
    const o = ra + rb - Math.abs(dot(d, n));
    if (o < min) min = o;
    if (min <= 0) return min;
  }
  return min;
}
const ps = b.pieces.filter((p) => !(p.fixed && Math.max(...p.size) > 20));
const out: string[] = [];
const weldedDeep: string[] = [];
for (let i = 0; i < ps.length; i++)
  for (let j = i + 1; j < ps.length; j++) {
    const A = ps[i], B = ps[j];
    const r = Math.hypot(...A.size) / 2 + Math.hypot(...B.size) / 2;
    if (Math.hypot(A.pos[0] - B.pos[0], A.pos[1] - B.pos[1], A.pos[2] - B.pos[2]) > r) continue;
    const isWelded = welded.has(`${Math.min(A.id, B.id)},${Math.max(A.id, B.id)}`);
    const dd = depth(A, B);
    if (isWelded && dd > 0.02) weldedDeep.push(`${dd.toFixed(3)} ${A.role} x ${B.role}`);
    if (isWelded) continue;
    if (dd > 0.002) out.push(`${dd.toFixed(3)} ${A.id}:${A.role}@${A.pos.map((v) => v.toFixed(2))} x ${B.id}:${B.role}@${B.pos.map((v) => v.toFixed(2))}`);
  }
console.log(`pieces ${b.pieces.length} welds ${b.welds.length}; unwelded overlaps: ${out.length}`);
const byRole: Record<string, number> = {};
for (const l of out) { const k = l.split(" ").filter((s) => s.includes(":")).map((s) => s.split(":")[1].split("@")[0]).sort().join(" x "); byRole[k] = (byRole[k] ?? 0) + 1; }
console.log(byRole);
console.log(out.slice(0, 25).join('\n'));

const wk: Record<string, number> = {};
for (const l of weldedDeep) { const k = l.split(' ').slice(1).join(' '); wk[k] = (wk[k] ?? 0) + 1; }
console.log('welded overlaps > 2 cm:', weldedDeep.length, wk, 'max', Math.max(0, ...weldedDeep.map((l) => +l.split(' ')[0])));
