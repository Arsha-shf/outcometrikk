'use client';

import { useQuery } from '@tanstack/react-query';
import { errorMessage, useSession } from '@outcometrik/access';
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableContainer,
  DataTableContent,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  TableSkeleton,
  ErrorState,
} from '@outcometrik/ui';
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

  return (
    <section aria-labelledby="released-grades-title">
      <h2 id="released-grades-title" className="mb-3 text-section-title">
        Released grades
      </h2>
      {grades.data.length > 0 ? (
        <DataTable>
          <DataTableContainer>
            <DataTableContent>
              <DataTableHeader>
                <DataTableRow interactive={false}>
                  <DataTableHead>Course</DataTableHead>
                  <DataTableHead>Assessment</DataTableHead>
                  <DataTableHead>Batch</DataTableHead>
                  <DataTableHead numeric>Result</DataTableHead>
                </DataTableRow>
              </DataTableHeader>
              <DataTableBody>
                {grades.data.map((grade) => {
                  const course = courses.get(grade.offering);
                  return (
                    <DataTableRow key={grade.id}>
                      <DataTableCell>
                        {course
                          ? `${course.course_code} · ${course.section}`
                          : 'Course'}
                      </DataTableCell>
                      <DataTableCell>{grade.assessment_title}</DataTableCell>
                      <DataTableCell>{grade.batch_name}</DataTableCell>
                      <DataTableCell numeric>
                        {grade.state === 'scored'
                          ? `${grade.points_earned} / ${grade.points_possible}`
                          : stateLabel(grade.state)}
                      </DataTableCell>
                    </DataTableRow>
                  );
                })}
              </DataTableBody>
            </DataTableContent>
          </DataTableContainer>
        </DataTable>
      ) : (
        <p className="text-sm text-muted-foreground">
          No grades have been released for your courses yet.
        </p>
      )}
    </section>
  );
}
