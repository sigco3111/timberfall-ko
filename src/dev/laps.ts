// Where a frame's time on the main thread goes: named laps, summed until whoever is tracing reads and clears
// them (scripts/disaster-trace.mjs reads `window.__laps` once a frame). A lap costs two clock reads.

export const laps: Record<string, number> = {};
(globalThis as { __laps?: Record<string, number> }).__laps = laps;

/** Run `f`, adding the time it took (ms) to the lap called `name`. */
export function lap<T>(name: string, f: () => T): T {
  const t = performance.now();
  const r = f();
  laps[name] = (laps[name] ?? 0) + performance.now() - t;
  return r;
}
