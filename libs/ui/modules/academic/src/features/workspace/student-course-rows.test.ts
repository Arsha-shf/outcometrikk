import { describe, expect, it } from 'vitest';
import { buildAssessmentRows, normalizedPercent } from './student-course-rows';

describe('normalizedPercent', () => {
  it('normalizes to 0–100 with ROUND_HALF_UP', () => {
    expect(normalizedPercent('43', '50')).toBe('86.0');
    expect(normalizedPercent('85.25', '100')).toBe('85.3');
    expect(normalizedPercent('0', '50')).toBe('0.0');
  });

  it('returns null for invalid input or zero maximum', () => {
    expect(normalizedPercent('1', '0')).toBeNull();
    expect(normalizedPercent(null, '10')).toBeNull();
    expect(normalizedPercent('abc', '10')).toBeNull();
  });
});

describe('buildAssessmentRows', () => {
  const assessments = [
    { id: 'a1', title: 'Midterm', points_possible: '50' },
    { id: 'a2', title: 'Final', points_possible: '100' },
  ];

  it('masks assessments without a released grade as Pending release', () => {
    const rows = buildAssessmentRows(assessments, [
      {
        assessment: 'a1',
        assessment_title: 'Midterm',
        state: 'scored',
        points_earned: '43',
        points_possible: '50',
      },
    ]);
    expect(rows[0]).toMatchObject({
      kind: 'scored',
      result: '43 / 50',
      normalized: '86.0',
    });
    expect(rows[1]).toMatchObject({
      kind: 'pending',
      result: 'Pending release',
      normalized: null,
    });
  });

  it('labels released non-scored states and keeps grades for unknown assessments', () => {
    const rows = buildAssessmentRows(
      [assessments[0]],
      [
        {
          assessment: 'a1',
          assessment_title: 'Midterm',
          state: 'exempt',
          points_earned: null,
        },
        {
          assessment: 'a9',
          assessment_title: 'Quiz',
          state: 'missing',
          points_earned: null,
        },
      ],
    );
    expect(rows.map((r) => r.result)).toEqual(['Exempt', 'Absent']);
  });
});
