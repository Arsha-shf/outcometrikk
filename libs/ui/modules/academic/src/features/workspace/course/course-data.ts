import type { GradeRecord } from '../../gradebook/api';

export const TABS = [
  ['overview', 'Overview'],
  ['students', 'Students'],
  ['syllabus', 'Syllabus & assessments'],
  ['mapping', 'Mapping studio'],
  ['gradebook', 'Gradebook'],
  ['outcomes', 'Provisional outcomes'],
] as const;

export type TabId = (typeof TABS)[number][0];

export interface GradeSummary {
  scored: number;
  absent: number;
  exempt: number;
  incomplete: number;
  withdrawn: number;
  zero: number;
}

export function resolveTab(value: string | null): TabId {
  if (value === 'publications') return 'outcomes';
  return TABS.find(([id]) => id === value)?.[0] ?? 'overview';
}

export function isActiveEnrollmentStatus(status: string): boolean {
  return status !== 'withdrawn' && status !== 'incomplete';
}

export function summarizeGrades(grades: GradeRecord[]): GradeSummary {
  const count = (state: GradeRecord['state']) =>
    grades.filter((g) => g.state === state).length;
  return {
    scored: count('scored'),
    absent: count('missing'),
    exempt: count('exempt'),
    incomplete: count('incomplete'),
    withdrawn: count('withdrawn'),
    zero: grades.filter(
      (g) =>
        g.state === 'scored' &&
        g.points_earned !== null &&
        Number(g.points_earned) === 0,
    ).length,
  };
}

export function formatStudentCompleteness(
  eligibility: string,
  assessmentCount: number,
  summary: GradeSummary,
): string {
  if (eligibility === 'withdrawn') return 'Not counted';
  if (assessmentCount === 0) return 'No assessments';
  const blocked = summary.absent + summary.incomplete;
  if (blocked > 0) return `Blocked (${blocked})`;
  const accounted =
    summary.scored +
    summary.exempt +
    summary.absent +
    summary.incomplete +
    summary.withdrawn;
  const open = Math.max(0, assessmentCount - accounted);
  if (open > 0) return `${open} ungraded`;
  return 'Complete';
}

export function formatGradeCell(
  grade: GradeRecord | undefined,
  pointsPossible: string,
): string {
  if (!grade) return 'Not graded';
  switch (grade.state) {
    case 'scored':
      return `${grade.points_earned ?? '—'} of ${pointsPossible}`;
    case 'missing':
      return 'Absent';
    case 'exempt':
      return 'Exempt';
    case 'incomplete':
      return 'Incomplete';
    case 'withdrawn':
      return 'Withdrawn';
  }
}
