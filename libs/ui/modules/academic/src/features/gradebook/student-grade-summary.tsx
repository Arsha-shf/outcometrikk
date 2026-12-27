'use client';

import { useQuery } from '@tanstack/react-query';
import { errorMessage, useSession } from '@outcometrik/access';
import { RecordDataTable, ErrorState, TableSkeleton } from '@outcometrik/ui';
import { getStudentWorkspace } from '../workspace/api';
import { getReleasedStudentGrades } from './api';
import { stateLabel } from './gradebook-math';

export function StudentGradeSummary() {
  const session = useSession();
  const allowed = Boolean(
    session.data?.roles.some((assignment) => assignment.role === 'student'),
  );
  const grades = useQuery({
    queryKey: ['academic', 'student-released-grades'],
    queryFn: ({ signal }) => getReleasedStudentGrades(signal),
    enabled: allowed,
  });
  const workspace = useQuery({
    queryKey: ['academic', 'student'],
    queryFn: ({ signal }) => getStudentWorkspace(signal),
    enabled: allowed,
  });

  if (!allowed) return null;
  if (grades.isPending || workspace.isPending)
    return <TableSkeleton label="Loading your released grades…" />;
  if (grades.isError || workspace.isError)
    return (
      <ErrorState
        title="Unable to load released grades"
        message={errorMessage(grades.error ?? workspace.error)}
        onRetry={() => {
          void grades.refetch();
          void workspace.refetch();
        }}
      />
    );

  const courses = new Map(
    workspace.data.courses.map((course) => [course.offering_id, course]),
  );

  function courseLabel(offering: string) {
    const course = courses.get(offering);
    return course ? `${course.course_code} · ${course.section}` : 'Course';
  }

  return (
    <section aria-labelledby="released-grades-title">
      <h2 id="released-grades-title" className="mb-3 text-xl font-semibold">
        Released grades
      </h2>
      {grades.data.length > 0 ? (
        <RecordDataTable
          rows={grades.data}
          itemLabel="grades"
          caption="Released grades"
          getRowId={(grade) => grade.id}
          getSearchText={(grade) =>
            [
              courseLabel(grade.offering),
              grade.assessment_title,
              grade.batch_name,
              stateLabel(grade.state),
              grade.points_earned,
            ].join(' ')
          }
          filters={[
            {
              key: 'course',
              label: 'Course',
              value: (grade) => courseLabel(grade.offering),
            },
            {
              key: 'state',
              label: 'Grade state',
              value: (grade) => stateLabel(grade.state),
            },
          ]}
          columns={[
            {
              key: 'course',
              header: 'Course',
              value: (grade) => courseLabel(grade.offering),
              cell: (grade) => courseLabel(grade.offering),
            },
            {
              key: 'assessment',
              header: 'Assessment',
              value: (grade) => grade.assessment_title,
              cell: (grade) => grade.assessment_title,
            },
            {
              key: 'batch',
              header: 'Batch',
              value: (grade) => grade.batch_name,
              cell: (grade) => grade.batch_name,
            },
            {
              key: 'result',
              header: 'Result',
              numeric: true,
              value: (grade) =>
                grade.points_earned === null
                  ? null
                  : Number(grade.points_earned),
              cell: (grade) =>
                grade.state === 'scored'
                  ? `${grade.points_earned} / ${grade.points_possible}`
                  : stateLabel(grade.state),
            },
          ]}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          No grades have been released for your courses yet.
        </p>
      )}
    </section>
  );
}
