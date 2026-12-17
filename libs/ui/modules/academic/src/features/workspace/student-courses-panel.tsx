'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpenIcon } from 'lucide-react';
import {
  Badge,
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableContainer,
  DataTableContent,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
} from '@outcometrik/ui';
import { AcademicQuery } from '../academic-query';
import { StudentGradeSummary } from '../gradebook/components';
import { RoleAccessGate, useRoleAccess } from '../role-access';
import { getStudentWorkspace, type StudentCourse } from './api';

/**
 * Student enrolled courses data grid list with generous rows paired with the
 * released grade summary panel.
 */
export function StudentCoursesPanel() {
  const { session, allowed } = useRoleAccess('student');
  const workspace = useQuery({
    queryKey: ['academic', 'student'],
    queryFn: ({ signal }) => getStudentWorkspace(signal),
    enabled: allowed,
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
          <AcademicQuery.Loading label="Loading your courses…" />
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
              ) : (
                <section
                  aria-labelledby="my-courses-title"
                  className="space-y-3"
                >
                  <div>
                    <h2
                      id="my-courses-title"
                      className="text-base font-semibold tracking-tight text-foreground"
                    >
                      Enrolled offerings
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Active sections and enrollment status for the current
                      term.
                    </p>
                  </div>
                  <DataTable
                    density="comfortable"
                    totalCount={data.courses.length}
                  >
                    <DataTableContainer>
                      <DataTableContent aria-label="Enrolled course offerings">
                        <DataTableHeader>
                          <DataTableRow interactive={false}>
                            <DataTableHead className="w-full min-w-60">
                              Course &amp; section
                            </DataTableHead>
                            <DataTableHead className="whitespace-nowrap">
                              Program &amp; term
                            </DataTableHead>
                            <DataTableHead className="text-right whitespace-nowrap">
                              Status
                            </DataTableHead>
                          </DataTableRow>
                        </DataTableHeader>
                        <DataTableBody>
                          {data.courses.map((course) => (
                            <DataTableRow
                              key={course.enrollment_id}
                              rowId={course.enrollment_id}
                            >
                              <DataTableCell className="py-3.5">
                                <div className="flex items-center gap-3.5">
                                  <span
                                    aria-hidden="true"
                                    className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[var(--hairline,var(--border))] bg-[var(--surface-tray,var(--muted))]/65 text-[var(--accent-primary)] shadow-2xs"
                                  >
                                    <BookOpenIcon className="size-4" />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-foreground">
                                      {course.course_code} · {course.section}
                                    </p>
                                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                      {course.course}
                                    </p>
                                  </div>
                                </div>
                              </DataTableCell>
                              <DataTableCell className="py-3.5 whitespace-nowrap">
                                <p className="text-xs font-medium text-foreground">
                                  {course.term}
                                </p>
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                  {course.program}
                                </p>
                              </DataTableCell>
                              <DataTableCell className="py-3.5 text-right whitespace-nowrap">
                                <Badge
                                  variant={
                                    course.enrollment_status === 'enrolled'
                                      ? 'success'
                                      : 'secondary'
                                  }
                                >
                                  {course.enrollment_status}
                                </Badge>
                              </DataTableCell>
                            </DataTableRow>
                          ))}
                        </DataTableBody>
                      </DataTableContent>
                    </DataTableContainer>
                  </DataTable>
                </section>
              )
            }
          </AcademicQuery.Ready>
        </AcademicQuery>
        <StudentGradeSummary />
      </div>
    </RoleAccessGate>
  );
}
