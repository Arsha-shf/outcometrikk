import { describe, expect, it } from 'vitest';
import { comparablePublications, compareOutcomes } from './comparison';
import type { CohortOutcomeMetric, CoordinatorPublication } from './types';

const pub = (id: string, over: Partial<CoordinatorPublication> = {}) =>
  ({
    id,
    offering: null,
    audience: 'faculty',
    po_set_version: 2,
    ...over,
  }) as CoordinatorPublication;
const metric = (code: string, mean: string | null, n = 10) =>
  ({ code, label: code, mean, n }) as CohortOutcomeMetric;

describe('cohort comparison', () => {
  it('offers only like-for-like snapshots', () => {
    const list = [
      pub('a'),
      pub('b'),
      pub('old-set', { po_set_version: 1 }),
      pub('course', { offering: 'o1' }),
      pub('students', { audience: 'student' }),
    ];
    expect(comparablePublications(list, 'a').map((p) => p.id)).toEqual(['b']);
  });

  it('never treats an unmeasured outcome as zero', () => {
    const rows = compareOutcomes(
      [metric('PO1', '72.5'), metric('PO2', '60.0')],
      [metric('PO1', '70.2'), metric('PO2', null, 0)],
    );
    expect(rows.map((r) => r.change)).toEqual([2.3, null]);
  });
});
