import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GradeRecord } from '../../gradebook/api';
import {
  formatGradeCell,
  formatStudentCompleteness,
  groupGradesByAssessment,
  groupGradesByEnrollment,
  isActiveEnrollmentStatus,
  courseSectionPath,
  replacedPoSetVersion,
  resolveTab,
  summarizeGrades,
  gradeDistribution,
  sumGradeDistributions,
} from './course-data';

function makeGrade(
  state: GradeRecord['state'],
  pointsEarned: string | null = null,
): GradeRecord {
  return {
    id: `g-${state}-${pointsEarned ?? 'none'}`,
    offering: 'off-1',
    enrollment: 'enr-1',
    assessment: 'asmt-1',
    assessment_title: 'Midterm',
    batch: 'batch-1',
    batch_name: 'Batch 1',
    state,
    points_earned: pointsEarned,
    points_possible: '100',
    version: 1,
    updated_at: '2026-10-01T00:00:00Z',
  };
}

describe('course-data helpers', () => {
  it('resolves valid tabs, aliases publications to outcomes, and falls back to overview', () => {
    expect(resolveTab('students')).toBe('students');
    expect(resolveTab('gradebook')).toBe('overview');
    expect(resolveTab('publications')).toBe('outcomes');
    expect(resolveTab('unknown')).toBe('overview');
    expect(resolveTab(null)).toBe('overview');
  });

  it('builds page routes for course sections', () => {
    expect(courseSectionPath('off-1', 'overview')).toBe(
      '/instructor/courses/off-1',
    );
    expect(courseSectionPath('off-1', 'students')).toBe(
      '/instructor/courses/off-1/students',
    );
  });

  it('classifies withdrawn and incomplete enrollments as inactive', () => {
    expect(isActiveEnrollmentStatus('enrolled')).toBe(true);
    expect(isActiveEnrollmentStatus('completed')).toBe(true);
    expect(isActiveEnrollmentStatus('withdrawn')).toBe(false);
    expect(isActiveEnrollmentStatus('incomplete')).toBe(false);
  });

  it('summarizes grade states and distinguishes measured 0.0 from null', () => {
    const summary = summarizeGrades([
      makeGrade('scored', '0.0'),
      makeGrade('scored', '85'),
      makeGrade('scored', null),
      makeGrade('missing', null),
      makeGrade('exempt', null),
      makeGrade('incomplete', null),
      makeGrade('withdrawn', null),
    ]);
    expect(summary).toEqual({
      scored: 3,
      absent: 1,
      exempt: 1,
      incomplete: 1,
      withdrawn: 1,
      zero: 1,
    });
  });

  it('formats student completeness across zero assessments, withdrawn, blocked, ungraded, and complete', () => {
    const empty = summarizeGrades([]);
    expect(formatStudentCompleteness('enrolled', 0, empty)).toBe(
      'No assessments',
    );
    expect(formatStudentCompleteness('withdrawn', 2, empty)).toBe(
      'Not counted',
    );
    expect(
      formatStudentCompleteness(
        'enrolled',
        2,
        summarizeGrades([makeGrade('missing')]),
      ),
    ).toBe('Blocked (1)');
    expect(
      formatStudentCompleteness(
        'enrolled',
        2,
        summarizeGrades([makeGrade('incomplete')]),
      ),
    ).toBe('Blocked (1)');
    expect(
      formatStudentCompleteness(
        'enrolled',
        3,
        summarizeGrades([makeGrade('scored', '80'), makeGrade('exempt')]),
      ),
    ).toBe('1 ungraded');
    expect(
      formatStudentCompleteness(
        'enrolled',
        2,
        summarizeGrades([makeGrade('scored', '80'), makeGrade('exempt')]),
      ),
    ).toBe('Complete');
  });

  it('formats individual grade cells consistently', () => {
    expect(formatGradeCell(undefined, '100')).toBe('Not graded');
    expect(formatGradeCell(makeGrade('scored', '88.5'), '100')).toBe(
      '88.5 of 100',
    );
    expect(formatGradeCell(makeGrade('missing'), '100')).toBe('Absent');
    expect(formatGradeCell(makeGrade('exempt'), '100')).toBe('Exempt');
    expect(formatGradeCell(makeGrade('incomplete'), '100')).toBe('Incomplete');
    expect(formatGradeCell(makeGrade('withdrawn'), '100')).toBe('Withdrawn');
  });

  it('groups grades in O(G) by enrollment and by active assessment', () => {
    const g1 = {
      ...makeGrade('scored', '90'),
      enrollment: 'enr-1',
      assessment: 'a-1',
    };
    const g2 = {
      ...makeGrade('missing'),
      enrollment: 'enr-1',
      assessment: 'a-2',
    };
    const g3 = {
      ...makeGrade('scored', '75'),
      enrollment: 'enr-2',
      assessment: 'a-1',
    };

    const byEnr = groupGradesByEnrollment([g1, g2, g3]);
    expect(byEnr.get('enr-1')).toEqual([g1, g2]);
    expect(byEnr.get('enr-2')).toEqual([g3]);
    expect(byEnr.get('enr-missing')).toBeUndefined();

    const byAsmt = groupGradesByAssessment([g1, g2, g3], new Set(['enr-1']));
    expect(byAsmt.get('a-1')).toEqual([g1]);
    expect(byAsmt.get('a-2')).toEqual([g2]);
  });

  it('bundle guard: @outcometrik/academic barrel omits top-level use client and keeps sideEffects false', () => {
    const pkgRoot = resolve(__dirname, '../../../..');
    const barrel = readFileSync(
      resolve(pkgRoot, 'src/index.ts'),
      'utf8',
    ).trimStart();
    const pkg = JSON.parse(
      readFileSync(resolve(pkgRoot, 'package.json'), 'utf8'),
    ) as {
      sideEffects?: boolean;
    };
    expect(barrel.startsWith("'use client'")).toBe(false);
    expect(barrel.startsWith('"use client"')).toBe(false);
    expect(pkg.sideEffects).toBe(false);
  });
});

describe('gradeDistribution', () => {
  const grade = (enrollment: string, state: string, points: string | null) =>
    ({
      assessment: 'a',
      enrollment,
      state,
      points_earned: points,
    }) as never;

  it('bands scored grades and keeps unscored ones out of every band', () => {
    const { counts, excluded } = gradeDistribution(
      { id: 'a', points_possible: '50' },
      [
        grade('1', 'scored', '0'),
        grade('2', 'scored', '45'),
        grade('3', 'missing', null),
      ],
      new Set(['1', '2', '3', '4']),
    );
    expect(counts).toEqual({
      '<50': 1,
      '50-69.9': 0,
      '70-84.9': 0,
      '85-100': 1,
    });
    expect(excluded).toContainEqual({ label: 'Absent', count: 1 });
    expect(excluded).toContainEqual({ label: 'Not graded', count: 1 });
  });

  it('adds up assessments with different maximum points', () => {
    const { counts, excluded, entered, total } = sumGradeDistributions(
      [
        { id: 'a', points_possible: '50' },
        { id: 'b', points_possible: '100' },
      ],
      [
        grade('1', 'scored', '45'),
        grade('2', 'missing', null),
        { ...(grade('1', 'scored', '45') as object), assessment: 'b' } as never,
      ],
      new Set(['1', '2']),
    );
    expect(counts['85-100']).toBe(1);
    expect(counts['<50']).toBe(1);
    expect(excluded).toContainEqual({ label: 'Absent', count: 1 });
    expect({ entered, total }).toEqual({ entered: 3, total: 4 });
  });
});

describe('replacedPoSetVersion', () => {
  const sets = [
    { version: 1, active: false },
    { version: 2, active: true },
  ];
  const approved = (po_set_version: number) => ({
    status: 'approved' as const,
    po_set_version,
  });

  it('names the retired set of a course that can no longer be calculated', () => {
    expect(replacedPoSetVersion([approved(1)], sets)).toBe(1);
  });

  it('leaves courses alone when they can be calculated or it is not known yet', () => {
    expect(replacedPoSetVersion([approved(1), approved(2)], sets)).toBeNull();
    expect(
      replacedPoSetVersion(
        [approved(1), { status: 'draft', po_set_version: 1 }],
        sets,
      ),
    ).toBeNull();
    expect(replacedPoSetVersion([], sets)).toBeNull();
    expect(replacedPoSetVersion(undefined, sets)).toBeNull();
    expect(replacedPoSetVersion([approved(1)], undefined)).toBeNull();
  });
});
