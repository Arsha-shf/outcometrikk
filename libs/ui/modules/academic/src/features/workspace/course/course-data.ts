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

export function resolveTab(value: string | null): TabId {
  if (value === 'publications') return 'outcomes';
  return TABS.find(([id]) => id === value)?.[0] ?? 'overview';
}

export function summarizeGrades(grades: GradeRecord[]) {
  const count = (state: GradeRecord['state']) =>
    grades.filter((g) => g.state === state).length;
  return {
    scored: count('scored'),
    absent: count('missing'),
    exempt: count('exempt'),
    incomplete: count('incomplete'),
    zero: grades.filter(
      (g) => g.state === 'scored' && g.points_earned !== null && Number(g.points_earned) === 0,
    ).length,
  };
}
