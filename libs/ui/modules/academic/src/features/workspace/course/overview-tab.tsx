'use client';

import { RecordStateBadge } from '@outcometrik/ui';
import { courseSectionPath } from './course-data';
import { useMemo } from 'react';
import Link from 'next/link';
import type { ApprovedAssessment, GradeRecord } from '../../gradebook/api';
import type { Syllabus } from '../../syllabus/api';
import { GradeDistribution } from './grade-distribution';
import { CourseScores } from './scores';
import type { InstructorOffering } from '../api';
import {
  groupGradesByAssessment,
  groupGradesByEnrollment,
  isActiveEnrollmentStatus,
  summarizeGrades,
} from './course-data';

const KIND_LABEL: Record<string, string> = {
  exam: 'Exam',
  homework: 'Homework',
  project: 'Project',
  quiz: 'Quiz',
  lab: 'Lab',
  other: 'Other',
};

/** Calendar dates have no time zone, so read and print them in UTC. */
const formatDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const SEGMENTS = [
  ['scored', 'Graded', 'bg-primary'],
  ['absent', 'Absent', 'bg-destructive'],
  ['exempt', 'Exempt', 'bg-muted-foreground'],
] as const;

export function OverviewTab({
  offering,
  assessments,
  grades,
  syllabus,
  replacedPoSet,
}: {
  replacedPoSet: number | null;
  syllabus?: Syllabus;
  offering: InstructorOffering;
  assessments: ApprovedAssessment[];
  grades: GradeRecord[];
}) {
  const { activeIds, activeCount, assessmentSummaries, attention } =
    useMemo(() => {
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
          ...summarizeGrades(
            gradesByEnrollment.get(student.enrollment_id) ?? [],
          ),
        }))
        .filter(
          (s) => s.absent > 0 || s.exempt > 0 || s.incomplete > 0 || s.zero > 0,
        );

      return {
        activeIds,
        activeCount: active.length,
        assessmentSummaries: summaries,
        attention: attentionList,
      };
    }, [offering.roster, assessments, grades]);

  return (
    <div className="space-y-6">
      <CourseScores
        offeringId={offering.id}
        replacedPoSet={replacedPoSet}
        poOnly
      />
      <GradeDistribution
        assessments={assessments}
        grades={grades}
        activeIds={activeIds}
      />
      <section className="space-y-2">
        <h2 className="text-section-title">Syllabus assessments</h2>
        {!syllabus && <p className="text-sm">No approved syllabus to show.</p>}
        <ul className="divide-y">
          {syllabus?.assessments.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap justify-between gap-2 py-2 text-sm"
            >
              <span>
                <span
                  aria-hidden
                  className={`mr-2 inline-block size-2 rounded-full ${a.is_released ? 'bg-primary' : 'bg-muted-foreground'}`}
                />
                {a.name || a.code}
                <span className="sr-only">
                  {a.is_released ? ' (released)' : ' (not released)'}
                </span>
              </span>
              <span className="text-muted-foreground">
                {KIND_LABEL[a.kind] ?? a.kind}, {Number(a.max_points)} points
                {a.due_date && `, due ${formatDay(a.due_date)}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="text-section-title">Assessment completion</h2>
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
        <h2 className="text-section-title">Students requiring attention</h2>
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
                <span className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span>{student.name}</span>
                  {absent > 0 && (
                    <RecordStateBadge
                      state="absent"
                      label={`${absent} absent`}
                    />
                  )}
                  {exempt > 0 && (
                    <RecordStateBadge
                      state="exempt"
                      label={`${exempt} exempt`}
                    />
                  )}
                  {zero > 0 && (
                    <RecordStateBadge
                      state="zero"
                      label={`${zero} scored zero`}
                    />
                  )}
                  {incomplete > 0 && <span>{incomplete} incomplete</span>}
                </span>
                <Link
                  className="underline"
                  aria-label={`Inspect ${student.name}`}
                  href={`${courseSectionPath(offering.id, 'students')}?student=${student.enrollment_id}`}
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
