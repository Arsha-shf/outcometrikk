import { bandOf, type BandCounts } from '@outcometrik/ui';
import type { GradeRecord } from '../../gradebook/api';
import type { ProgramOutcomeSet, Syllabus } from '../../syllabus/api';

export const TABS = [
  ['overview', 'Overview'],
  ['students', 'Students'],
  ['syllabus', 'Syllabus & assessments'],
  ['mapping', 'Mapping studio'],
  ['map', 'Outcome map'],
  ['outcomes', 'Provisional outcomes'],
] as const;

export type TabId = (typeof TABS)[number][0];

export function courseSectionPath(offeringId: string, section: TabId): string {
  return section === 'overview'
    ? `/instructor/courses/${offeringId}`
    : `/instructor/courses/${offeringId}/${section}`;
}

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
  let scored = 0;
  let absent = 0;
  let exempt = 0;
  let incomplete = 0;
  let withdrawn = 0;
  let zero = 0;
  for (const g of grades) {
    switch (g.state) {
      case 'scored':
        scored += 1;
        if (g.points_earned !== null && Number(g.points_earned) === 0) {
          zero += 1;
        }
        break;
      case 'missing':
        absent += 1;
        break;
      case 'exempt':
        exempt += 1;
        break;
      case 'incomplete':
        incomplete += 1;
        break;
      case 'withdrawn':
        withdrawn += 1;
        break;
    }
  }
  return { scored, absent, exempt, incomplete, withdrawn, zero };
}

export function groupGradesByEnrollment(
  grades: GradeRecord[],
): Map<string, GradeRecord[]> {
  const byEnrollment = new Map<string, GradeRecord[]>();
  for (const grade of grades) {
    const bucket = byEnrollment.get(grade.enrollment);
    if (bucket) {
      bucket.push(grade);
    } else {
      byEnrollment.set(grade.enrollment, [grade]);
    }
  }
  return byEnrollment;
}

export function groupGradesByAssessment(
  grades: GradeRecord[],
  activeEnrollmentIds: Set<string>,
): Map<string, GradeRecord[]> {
  const byAssessment = new Map<string, GradeRecord[]>();
  for (const grade of grades) {
    if (!activeEnrollmentIds.has(grade.enrollment)) continue;
    const bucket = byAssessment.get(grade.assessment);
    if (bucket) {
      bucket.push(grade);
    } else {
      byAssessment.set(grade.assessment, [grade]);
    }
  }
  return byAssessment;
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

export function recentGradeActivity(grades: readonly GradeRecord[]) {
  return [...grades]
    .sort(
      (first, second) =>
        Date.parse(second.updated_at) - Date.parse(first.updated_at),
    )
    .slice(0, 3)
    .map((grade) => ({
      id: grade.id,
      assessmentTitle: grade.assessment_title,
      result: formatGradeCell(grade, grade.points_possible),
    }));
}

/** Bands one assessment's scored grades; every other state is counted apart. */
export function gradeDistribution(
  assessment: { id: string; points_possible: string | number },
  grades: GradeRecord[],
  activeEnrollmentIds: Set<string>,
) {
  const counts: BandCounts = {
    '<50': 0,
    '50-69.9': 0,
    '70-84.9': 0,
    '85-100': 0,
  };
  const possible = Number(assessment.points_possible);
  const rows = grades.filter(
    (g) =>
      g.assessment === assessment.id && activeEnrollmentIds.has(g.enrollment),
  );
  for (const g of rows) {
    if (g.state === 'scored' && g.points_earned !== null && possible > 0) {
      counts[bandOf((Number(g.points_earned) / possible) * 100)] += 1;
    }
  }
  const summary = summarizeGrades(rows);
  const recorded =
    summary.scored +
    summary.absent +
    summary.exempt +
    summary.incomplete +
    summary.withdrawn;
  return {
    counts,
    excluded: [
      { label: 'Absent', count: summary.absent },
      { label: 'Exempt', count: summary.exempt },
      { label: 'Incomplete', count: summary.incomplete },
      { label: 'Withdrawn', count: summary.withdrawn },
      {
        label: 'Not graded',
        count: Math.max(0, activeEnrollmentIds.size - recorded),
      },
    ],
  };
}

/** The same bands and states, added up over several assessments. */
export function sumGradeDistributions(
  assessments: ReadonlyArray<{ id: string; points_possible: string | number }>,
  grades: GradeRecord[],
  activeEnrollmentIds: Set<string>,
) {
  const counts: BandCounts = {
    '<50': 0,
    '50-69.9': 0,
    '70-84.9': 0,
    '85-100': 0,
  };
  const excluded = new Map<string, number>();
  for (const assessment of assessments) {
    const one = gradeDistribution(assessment, grades, activeEnrollmentIds);
    for (const band of Object.keys(counts) as (keyof BandCounts)[]) {
      counts[band] += one.counts[band];
    }
    for (const { label, count } of one.excluded) {
      excluded.set(label, (excluded.get(label) ?? 0) + count);
    }
  }
  const total = assessments.length * activeEnrollmentIds.size;
  return {
    counts,
    excluded: [...excluded].map(([label, count]) => ({ label, count })),
    entered: total - (excluded.get('Not graded') ?? 0),
    total,
  };
}

/**
 * The server calculates only against the active PO set, or previews a draft. A course whose
 * approved syllabus uses a retired set cannot be calculated: returns that set's version.
 */
export function replacedPoSetVersion(
  syllabi: readonly Pick<Syllabus, 'status' | 'po_set_version'>[] | undefined,
  poSets: readonly Pick<ProgramOutcomeSet, 'version' | 'active'>[] | undefined,
): number | null {
  const active = poSets?.find((set) => set.active)?.version;
  if (!syllabi || active === undefined) return null;
  const approved = syllabi.filter((s) => s.status === 'approved');
  if (
    approved.length === 0 ||
    syllabi.some((s) => s.status === 'draft') ||
    approved.some((s) => s.po_set_version === active)
  )
    return null;
  return Math.max(...approved.map((s) => s.po_set_version ?? 0)) || null;
}
