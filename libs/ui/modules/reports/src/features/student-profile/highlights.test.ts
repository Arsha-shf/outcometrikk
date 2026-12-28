import { expect, it } from 'vitest';
import { profileHighlights } from './highlights';
import type { StudentPOProfileItem } from './types';

const item = (code: string, value: number | null, belowTarget = false) =>
  ({ code, value, belowTarget }) as StudentPOProfileItem;
const codes = (items: StudentPOProfileItem[]) => items.map((i) => i.code);

it('separates strengths, gaps and unassessed outcomes', () => {
  const result = profileHighlights(
    [
      item('PO1', 90),
      item('PO2', 40, true),
      item('PO3', 0, true),
      item('PO4', null),
    ],
    60,
  );
  expect(codes(result.strengths)).toEqual(['PO1']);
  expect(codes(result.gaps)).toEqual(['PO3', 'PO2']);
  expect(codes(result.lowest)).toEqual([]);
  expect(codes(result.unmeasured)).toEqual(['PO4']);
  expect(result.headline).toBe(
    '2 of 3 assessed outcomes are below the 60 target',
  );
});

it('lists the lowest scores, without repeating strengths, when none is below target', () => {
  const result = profileHighlights(
    [90, 80, 85, 70, 75].map((value, i) => item(`PO${i + 1}`, value)),
    60,
  );
  expect(codes(result.strengths)).toEqual(['PO1', 'PO3', 'PO2']);
  expect(codes(result.lowest)).toEqual(['PO4', 'PO5']);
  expect(result.headline).toBe('All 5 assessed outcomes meet the 60 target');
});

it('never claims a target when there is none, or a score when there is none', () => {
  expect(profileHighlights([item('PO1', 50)], null).headline).toBe(
    '1 of 1 outcomes have a score',
  );
  expect(profileHighlights([item('PO1', null)], 60).headline).toBe(
    'No outcome has a score yet',
  );
});
