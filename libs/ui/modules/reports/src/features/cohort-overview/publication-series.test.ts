import { describe, expect, it } from 'vitest';
import { defaultPublication, sameSeries } from './publication-series';
import type { CoordinatorPublication } from './types';

const pub = (
  series_version: number,
  offering: string | null,
  audience: string,
) => ({ series_version, offering, audience }) as CoordinatorPublication;

describe('publication series', () => {
  it('defaults to the newest program-wide faculty snapshot', () => {
    const newest = pub(3, null, 'faculty');
    expect(
      defaultPublication([
        pub(9, 'o1', 'faculty'),
        pub(1, null, 'student'),
        pub(2, null, 'faculty'),
        newest,
      ]),
    ).toBe(newest);
  });

  it('never compares across scope or audience', () => {
    const base = pub(1, null, 'faculty');
    expect(sameSeries(base, pub(2, null, 'faculty'))).toBe(true);
    expect(sameSeries(base, pub(2, 'o1', 'faculty'))).toBe(false);
    expect(sameSeries(base, pub(2, null, 'student'))).toBe(false);
  });
});
