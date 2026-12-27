'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import type { ApprovedAssessment, GradeRecord } from '../../gradebook/api';
import type { InstructorOffering } from '../api';
import {
  groupGradesByAssessment,
  groupGradesByEnrollment,
  isActiveEnrollmentStatus,
  summarizeGrades,
} from './course-data';

const SEGMENTS = [
  ['scored', 'Graded', 'bg-primary'],
  ['absent', 'Absent', 'bg-destructive'],
  ['exempt', 'Exempt', 'bg-muted-foreground'],
] as const;

export function OverviewTab({
  offering,
  assessments,
  grades,
}: {
  offering: InstructorOffering;
  assessments: ApprovedAssessment[];
  grades: GradeRecord[];
}) {
  const { activeCount, assessmentSummaries, attention } = useMemo(() => {
    const active = offering.roster.filter((s) =>
      isActiveEnrollmentStatus(s.status),
    );
    const activeIds = new Set(active.map((s) => s.enrollment_id));
    const gradesByEnrollment = groupGradesByEnrollment(grades);
    const gradesByAssessment = groupGradesByAssessment(grades, activeIds);

    const summaries = assessments.map((assessment) => ({
      assessment,
      summary: summarizeGrades(gradesByAssessment.get(assessment.id) ?? []),
    }));

    const attentionList = active
      .map((student) => ({
        student,
        ...summarizeGrades(gradesByEnrollment.get(student.enrollment_id) ?? []),
      }))
      .filter(
        (s) => s.absent > 0 || s.exempt > 0 || s.incomplete > 0 || s.zero > 0,
      );

    return {
      activeCount: active.length,
      assessmentSummaries: summaries,
      attention: attentionList,
    };
  }, [offering.roster, assessments, grades]);

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="font-semibold">Assessment completion</h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          {SEGMENTS.map(([, label]) => label).join(', ')} and not yet graded,
          out of {activeCount} students.
        </p>
        {assessments.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No approved assessments yet.
          </p>
        )}
        {assessmentSummaries.map(({ assessment: a, summary }) => (
          <div key={a.id} className="space-y-1">
            <p className="text-sm tabular-nums">
              {a.title} ({a.points_possible} pts):{' '}
              {SEGMENTS.map(
                ([key, label]) => `${summary[key]} ${label.toLowerCase()}`,
              ).join(', ')}
            </p>
            <div
              aria-hidden
              className="flex h-3 overflow-hidden rounded bg-muted"
            >
              {SEGMENTS.map(([key, , color]) => (
                <span
                  key={key}
                  className={color}
                  style={{
                    width: `${Math.min(100, (summary[key] / Math.max(activeCount, 1)) * 100)}%`,
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Students requiring attention</h2>
        {attention.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No absent, exempt, incomplete or zero grades.
          </p>
        )}
        {attention.length > 0 && (
          <ul className="divide-y">
            {attention.map(({ student, absent, exempt, incomplete, zero }) => (
              <li
                key={student.enrollment_id}
                className="flex flex-wrap justify-between gap-2 py-2 text-sm"
              >
                <span className="tabular-nums">
                  {student.name}: {absent} absent, {exempt} exempt
                  {incomplete > 0 && `, ${incomplete} incomplete`}, {zero}{' '}
                  scored zero
                </span>
                <Link
                  className="underline"
                  aria-label={`Inspect ${student.name}`}
                  href={`?tab=students&student=${student.enrollment_id}`}
                >
                  Inspect
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
