import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

vi.mock('@outcometrik/access', () => ({ errorMessage: () => 'Failed' }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({}),
  useMutation: () => ({ isPending: false, isError: false, reset: vi.fn() }),
}));

import type { ApprovedAssessment, GradeRecord } from './api';
import { GradeMatrixCell } from './grade-matrix-cell';
import { isDraftStale, type GradeDraft } from './gradebook-math';

const grade = {
  id: 'g',
  state: 'scored',
  points_earned: '70.00',
  points_possible: '100.00',
  version: 3,
} as GradeRecord;
const draft: GradeDraft = {
  state: 'scored',
  points: '80',
  reason: '',
  baseVersion: 2,
};

function render(draftOverlay: GradeDraft | undefined) {
  return renderToStaticMarkup(
    createElement(GradeMatrixCell, {
      enrollmentId: 'e',
      studentName: 'Ada',
      enrollmentStatus: 'enrolled',
      assessment: {
        id: 'a',
        title: 'Midterm',
        points_possible: '100.00',
      } as ApprovedAssessment,
      rowIndex: 0,
      colIndex: 0,
      rowCount: 1,
      colCount: 1,
      batch: undefined,
      grade,
      draftOverlay,
      cellError: null,
      onDraftChange: vi.fn(),
      onDiscardDraft: vi.fn(),
      onKeepDraft: vi.fn(),
      onResolveConflict: vi.fn(),
      onSaveCell: vi.fn(),
      cellsLocked: false,
    }),
  );
}

it('flags a draft only when the grade moved underneath it', () => {
  expect(isDraftStale(draft, grade)).toBe(true);
  expect(isDraftStale({ ...draft, baseVersion: 3 }, grade)).toBe(false);
  expect(isDraftStale({ ...draft, points: '70' }, grade)).toBe(false);
  expect(isDraftStale({ ...draft, baseVersion: 0 }, undefined)).toBe(false);
  expect(isDraftStale(undefined, grade)).toBe(false);
});

it('shows both sides of a conflict and how to resolve it', () => {
  const html = render(draft);
  expect(html).toContain('value="80"');
  expect(html).toContain('70.00 / 100.00');
  expect(html).toContain('Keep mine');
  expect(html).toContain('Use saved');
});

it('puts grid focus on the score input', () => {
  expect(render(undefined)).toMatch(/<input[^>]*data-grid-focus="0-0"/);
});
