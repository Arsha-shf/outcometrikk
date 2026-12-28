'use client';

import Link from 'next/link';
import { useQueries, useQuery } from '@tanstack/react-query';
import { BookOpenIcon } from 'lucide-react';
import { errorMessage } from '@outcometrik/access';
import {
  Badge,
  RecordDataTable,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
  ErrorState,
  RecordStateBadge,
  ScoreBar,
  TableSkeleton,
} from '@outcometrik/ui';
import { AcademicQuery } from '../academic-query';
import {
  getApprovedAssessments,
  getReleasedStudentGrades,
  type ApprovedAssessment,
  type GradeRecord,
} from '../gradebook/api';
import { RoleAccessGate, useRoleAccess } from '../role-access';
import { getStudentWorkspace, type StudentCourse } from './api';
import { buildAssessmentRows } from './student-course-rows';
import { getStudentEligibility } from './student-eligibility';

function renderGradeResult(result: string) {
  switch (result) {
    case 'Absent':
      return <RecordStateBadge state="absent" />;
    case 'Withdrawn':
      return <RecordStateBadge state="withdrawn" />;
    case 'Exempt':
      return <RecordStateBadge state="exempt" />;
    default:
      return result;
  }
}

function CourseGrades({
  course,
  grades,
  assessments,
  eligible,
}: {
  course: StudentCourse;
  grades: GradeRecord[];
  assessments: ApprovedAssessment[] | null;
  eligible: boolean | undefined;
}) {
  const rows = buildAssessmentRows(assessments ?? [], grades);
  const headingId = `course-${course.enrollment_id}`;
  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-3 rounded-lg border bg-card p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-muted/60 text-[var(--accent-primary)]"
          >
            <BookOpenIcon className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 id={headingId} className="text-sm font-semibold">
              {`${course.course_code} · ${course.section}`}
            </h3>
            <p className="text-xs text-muted-foreground">
              {`${course.course} · ${course.program} · ${course.term}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {course.enrollment_status === 'withdrawn' ? (
            <RecordStateBadge state="withdrawn" />
          ) : (
            <Badge
              variant={
                course.enrollment_status === 'enrolled'
                  ? 'success'
                  : 'secondary'
              }
            >
              {course.enrollment_status.charAt(0).toUpperCase() +
                course.enrollment_status.slice(1)}
            </Badge>
          )}
          {eligible !== undefined && (
            <Badge variant={eligible ? 'outline' : 'destructive'}>
              {eligible ? 'Counts toward outcomes' : 'Excluded from outcomes'}
            </Badge>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No assessments are published for this course yet.
        </p>
      ) : (
        <RecordDataTable
          rows={rows}
          caption={`Assessments for ${course.course_code}`}
          itemLabel="assessments"
          simple
          getRowId={(row) => row.id}
          getSearchText={(row) =>
            [row.title, row.result, row.normalized].join(' ')
          }
          filters={[
            {
              key: 'kind',
              label: 'Result type',
              value: (row) => row.kind,
              options: [
                { value: 'scored', label: 'Scored' },
                { value: 'pending', label: 'Pending release' },
                { value: 'state', label: 'Other grade states' },
              ],
            },
          ]}
          columns={[
            {
              key: 'title',
              header: 'Assessment',
              rowHeader: true,
              value: (row) => row.title,
              cell: (row) => row.title,
            },
            {
              key: 'result',
              header: 'Result',
              numeric: true,
              value: (row) => row.result,
              cell: (row) =>
                row.kind === 'pending' ? (
                  <Badge variant="outline">{row.result}</Badge>
                ) : (
                  renderGradeResult(row.result)
                ),
            },
            {
              key: 'normalized',
              header: 'Out of 100',
              numeric: true,
              value: (row) =>
                row.normalized === null ? null : Number(row.normalized),
              cell: (row) =>
                row.normalized === null ? (
                  '—'
                ) : (
                  <span className="flex items-center justify-end gap-3">
                    <ScoreBar
                      value={Number(row.normalized)}
                      className="h-1.5 w-24 max-sm:hidden"
                    />
                    <span className="min-w-10">{row.normalized}</span>
                  </span>
                ),
            },
          ]}
        />
      )}
      <p className="mt-auto text-xs text-muted-foreground">
        <Link href="/student" className="underline underline-offset-2">
          See how this course contributes to your PO profile
        </Link>
      </p>
    </section>
  );
}

/**
 * Student enrolled courses with released-only assessment results.
 * Unreleased grades are never returned by the API; approved assessments
 * without a released grade render as "Pending release".
 */
export function StudentCoursesPanel() {
  const { session, allowed } = useRoleAccess('student');
  const workspace = useQuery({
    queryKey: ['academic', 'student'],
    queryFn: ({ signal }) => getStudentWorkspace(signal),
    enabled: allowed,
  });
  const grades = useQuery({
    queryKey: ['academic', 'student-released-grades'],
    queryFn: ({ signal }) => getReleasedStudentGrades(signal),
    enabled: allowed,
  });
  const eligibility = useQuery({
    queryKey: ['academic', 'student-eligibility'],
    queryFn: ({ signal }) => getStudentEligibility(signal),
    enabled: allowed,
  });
  const courses = workspace.data?.courses ?? [];
  const assessmentQueries = useQueries({
    queries: courses.map((course) => ({
      queryKey: ['academic', 'student-assessments', course.offering_id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        getApprovedAssessments(course.offering_id, signal),
      enabled: allowed,
    })),
  });

  return (
    <RoleAccessGate
      session={session}
      allowed={allowed}
      roleLabel="Student"
      loadingFallback={
        <div className="space-y-4" role="status">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <AcademicQuery query={workspace}>
          <AcademicQuery.Loading>
            <TableSkeleton label="Loading your courses…" columns={3} />
          </AcademicQuery.Loading>
          <AcademicQuery.Error title="Unable to load your courses" />
          <AcademicQuery.Ready<{
            courses: StudentCourse[];
            outcomes: unknown[];
          }>>
            {(data) =>
              data.courses.length === 0 ? (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>No enrolled courses yet</EmptyTitle>
                    <EmptyDescription>
                      You are not enrolled in any course offerings yet.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : grades.isPending ? (
                <TableSkeleton
                  label="Loading your released grades…"
                  columns={3}
                />
              ) : grades.isError ? (
                <ErrorState
                  title="Unable to load released grades"
                  message={errorMessage(grades.error)}
                  onRetry={() => void grades.refetch()}
                />
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {data.courses.map((course, index) => (
                    <CourseGrades
                      key={course.enrollment_id}
                      course={course}
                      grades={grades.data.filter(
                        (grade) => grade.offering === course.offering_id,
                      )}
                      assessments={assessmentQueries[index]?.data ?? null}
                      eligible={eligibility.data?.[course.offering_id]}
                    />
                  ))}
                </div>
              )
            }
          </AcademicQuery.Ready>
        </AcademicQuery>
      </div>
    </RoleAccessGate>
  );
}
