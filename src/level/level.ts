// The levels, in order, and which one this page runs. A level is chosen when the page loads (the
// title's level button and the results' next-level button reload it): `?level=bridge` is the
// bridge, and no `level` is the mill.

export type LevelId = 'mill' | 'bridge';

export interface LevelInfo {
  id: LevelId;
  name: string;
  /** One line under its name, on the cards. */
  brief: string;
}

export const LEVELS: LevelInfo[] = [
  { id: 'mill', name: '홀린 방앗간', brief: '방앗간과 급수탑을 함께 무너뜨리세요.' },
  { id: 'bridge', name: '홀린 벡 다리', brief: '다리 상판을 개울바닥으로 떨어뜨리세요.' },
];

export const LEVEL: LevelId = typeof location !== 'undefined' && new URLSearchParams(location.search).get('level') === 'bridge' ? 'bridge' : 'mill';
/** This level's place in the list (0 first), and the level after it (the first again, after the last). */
export const LEVEL_INDEX = LEVELS.findIndex((l) => l.id === LEVEL);
export const NEXT_LEVEL = LEVELS[(LEVEL_INDEX + 1) % LEVELS.length];

/**
 * Disasters: either level with no clock and no stars, every tool, and a tornado, an earthquake and fire
 * besides (`?mode=disasters`; the title card's button reloads the page with it). Never under Patch's test:
 * that plays the scored job.
 */
export const DISASTERS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('mode') === 'disasters' && !new URLSearchParams(location.search).has('patch-test');

/** Go into the Disasters mode on this level, or back to its scored job, at the title. */
export function goMode(disasters: boolean): void {
  const u = new URL(location.href);
  if (disasters) u.searchParams.set('mode', 'disasters');
  else u.searchParams.delete('mode');
  u.searchParams.delete('go');
  u.searchParams.delete('autostart');
  location.href = u.toString();
}

/** Load a level, at its title. */
export function goLevel(id: LevelId): void {
  const u = new URL(location.href);
  if (id === 'mill') u.searchParams.delete('level');
  else u.searchParams.set('level', id);
  u.searchParams.delete('go');
  u.searchParams.delete('autostart');
  location.href = u.toString();
}
