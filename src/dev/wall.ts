// A scale test for the lab (lab.html?wall=8000): rows of stone walls in running bond, about `n`
// blocks in all, every block bedded on the two under it and butted to its neighbours. Not a level.
import { Builder } from '../physics/builder.ts';

/** Blocks per wall: 40 long, 20 courses. */
const LONG = 40;
const HIGH = 20;

export function buildWalls(n: number): { builder: Builder; walls: number } {
  const b = new Builder(5);
  b.group = 'ground';
  b.box('ground', [0, 0, -1], [400, 400, 2], { fixed: true, role: 'ground' });
  b.group = 'mill';
  const walls = Math.max(1, Math.round(n / (LONG * HIGH)));
  for (let k = 0; k < walls; k++) {
    const y = (k - (walls - 1) / 2) * 4;
    for (let c = 0; c < HIGH; c++) {
      const half = c % 2 ? 0.5 : 0;
      for (let i = 0; i < LONG; i++) {
        const x0 = -LONG / 2 + i + half;
        b.span('stone', [x0, y - 0.2, c * 0.3], [x0 + 1, y + 0.2, (c + 1) * 0.3], { role: 'block', shade: b.random() });
      }
    }
  }
  b.autoWeld();
  return { builder: b, walls };
}
