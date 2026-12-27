import { describe, expect, it } from 'vitest';
import { averageByOutcome, type Score } from './scores';

const score = (outcome_code: string, value: string | null) =>
  ({ outcome_code, value }) as Score;

describe('averageByOutcome', () => {
  it('ignores missing values but keeps a measured zero', () => {
    expect(
      averageByOutcome([score('PO1', '80'), score('PO1', '0'), score('PO1', null)]),
    ).toEqual([{ code: 'PO1', count: 2, mean: 40 }]);
  });

  it('reports no mean when nobody has a score', () => {
    expect(averageByOutcome([score('PO2', null)])).toEqual([
      { code: 'PO2', count: 0, mean: null },
    ]);
  });
});
