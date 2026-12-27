import type { CoordinatorPublication } from './types';

/** Snapshots are only like for like when they share a scope and an audience. */
export function sameSeries(
  a: CoordinatorPublication,
  b: CoordinatorPublication,
) {
  return a.offering === b.offering && a.audience === b.audience;
}

/** Newest program-wide faculty snapshot, which the coordinator dashboard shows. */
export function defaultPublication(publications: CoordinatorPublication[]) {
  const programWide = publications
    .filter((p) => p.offering === null && p.audience === 'faculty')
    .sort((a, b) => b.series_version - a.series_version);
  return programWide[0] ?? publications[0];
}
