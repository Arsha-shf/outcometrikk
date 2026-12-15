'use client';

import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
} from '@outcometrik/ui';
import { errorMessage, SessionMenu, useSession } from '@outcometrik/access';
import { AcademicQuery } from '../academic-query';
import { SyllabusWorkspace, ProgramOutcomeSets } from '../syllabus/components';
import {
  getCoordinatorWorkspace,
  getInstructorWorkspace,
  getStudentWorkspace,
  type InstructorOffering,
  type StudentCourse,
} from './api';
import { RosterCsvImportDialog } from './roster-import';
import { StudentGradeSummary } from '../gradebook/components';

function AccessGate({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    <main className="mx-auto flex min-h-svh max-w-lg items-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>{title}</h1>
          </EmptyTitle>
          <EmptyDescription>{children}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </main>
  );
}
function hasRole(session: ReturnType<typeof useSession>, role: string) {
  return Boolean(
    session.data?.roles.some((assignment) => assignment.role === role),
  );
}
export function InstructorDashboard() {
  const session = useSession();
  const allowed = hasRole(session, 'instructor');
  const workspace = useQuery({
    queryKey: ['academic', 'instructor'],
    queryFn: ({ signal }) => getInstructorWorkspace(signal),
    enabled: allowed,
  });

  if (session.isPending)
    return (
      <div className="space-y-4" role="status">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  if (session.isError)
    return (
      <AccessGate title="Unable to load your session.">
        <p role="alert">{errorMessage(session.error)}</p>
        <Button onClick={() => void session.refetch()}>Try again</Button>
      </AccessGate>
    );
  if (!session.data?.user)
    return (
      <AccessGate title="Sign in to continue.">
        <a href="/login">Go to sign in →</a>
      </AccessGate>
    );
  if (!allowed)
    return (
      <AccessGate title="Instructor access required.">
        <p>This account has no active instructor role.</p>
        <SessionMenu />
      </AccessGate>
    );

  return (
    <section
      aria-labelledby="instructor-page-title"
      className="flex w-full flex-col gap-6"
    >
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">Instructor workspace</p>
        <h1
          id="instructor-page-title"
          className="text-2xl font-semibold tracking-tight text-balance text-foreground"
        >
          My courses &amp; mapping
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          Your assigned offerings, rosters, and syllabus mappings in one place.
        </p>
      </header>

      <AcademicQuery query={workspace}>
        <AcademicQuery.Loading label="Loading your assigned offerings…" />
        <AcademicQuery.Error title="Unable to load assigned offerings" />
        <AcademicQuery.Ready<{ offerings: InstructorOffering[] }>>
          {(data) => <InstructorOfferingsSection offerings={data.offerings} />}
        </AcademicQuery.Ready>
      </AcademicQuery>
    </section>
  );
}

function InstructorOfferingsSection({
  offerings,
}: {
  offerings: InstructorOffering[];
}) {
  const enrolledCount = offerings.reduce(
    (total, offering) =>
      total +
      offering.roster.filter((student) => student.status === 'enrolled').length,
    0,
  );

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Assigned offerings</CardDescription>
            <CardTitle className="text-3xl tabular-nums">
              {offerings.length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active students across your rosters</CardDescription>
            <CardTitle className="text-3xl tabular-nums">
              {enrolledCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>
      {offerings.length > 0 ? (
        <section
          aria-labelledby="assigned-offerings-title"
          className="space-y-4"
        >
          <div>
            <h2
              id="assigned-offerings-title"
              className="text-xl font-semibold"
            >
              Assigned offerings
            </h2>
            <p className="text-sm text-muted-foreground">
              Choose an offering to manage its syllabus mappings or open its
              gradebook.
            </p>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {offerings.map((item) => {
              const activeStudents = item.roster.filter(
                (student) => student.status === 'enrolled',
              ).length;
              return (
                <Card key={item.id}>
                  <CardHeader>
                    <CardTitle>{item.label}</CardTitle>
                    <CardDescription>
                      {item.course} · {item.program} · {item.term}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline">
                        {activeStudents} active students
                      </Badge>
                      {activeStudents !== item.roster.length && (
                        <Badge variant="secondary">
                          {item.roster.length - activeStudents} inactive
                        </Badge>
                      )}
                    </div>
                    {item.roster.length > 0 ? (
                      <ul className="divide-y rounded-md border px-3">
                        {item.roster.slice(0, 5).map((student) => (
                          <li
                            key={student.enrollment_id}
                            className="flex items-center justify-between gap-4 py-2 text-sm"
                          >
                            <span>{student.name}</span>
                            <Badge
                              variant={
                                student.status === 'enrolled'
                                  ? 'outline'
                                  : 'secondary'
                              }
                            >
                              {student.status}
                            </Badge>
                          </li>
                        ))}
                        {item.roster.length > 5 && (
                          <li className="py-2 text-sm text-muted-foreground">
                            and {item.roster.length - 5} more students
                          </li>
                        )}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        No students are enrolled in this offering.
                      </p>
                    )}
                    <SyllabusWorkspace
                      offering={item.id}
                      canDraft
                      canApprove={false}
                    />
                    <Button asChild>
                      <a
                        href={`/instructor/gradebook?offering=${encodeURIComponent(item.id)}`}
                      >
                        Open gradebook
                      </a>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No offerings assigned</EmptyTitle>
            <EmptyDescription>
              When an offering is assigned to you, its roster and grade
              operations will appear here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </>
  );
}
export function CoordinatorAcademicOverview({
  children,
  embedded = false,
}: {
  children?: ReactNode;
  embedded?: boolean;
}) {
  const session = useSession();
  const allowed = hasRole(session, 'program-coordinator');
  const workspace = useQuery({
    queryKey: ['academic', 'coordinator'],
    queryFn: ({ signal }) => getCoordinatorWorkspace(signal),
    enabled: allowed,
  });
  if (!allowed) return null;
  if (workspace.isPending)
    return (
      <p
        className={embedded ? 'text-sm text-muted-foreground' : 'mx-auto max-w-5xl p-8'}
        role="status"
      >
        Loading program roster…
      </p>
    );
  if (workspace.isError)
    return (
      <p
        className={embedded ? 'text-sm text-destructive' : 'mx-auto max-w-5xl p-8'}
        role="alert"
      >
        {errorMessage(workspace.error)}
      </p>
    );
  return (
    <section
      className={
        embedded
          ? 'flex w-full flex-col gap-6'
          : 'mx-auto flex w-full max-w-5xl flex-col gap-4 px-8 pt-8'
      }
      aria-labelledby="program-roster-title"
    >
      {workspace.data.programs.length > 0 && (
        <>
          <h2 id="program-roster-title" className="text-lg font-semibold tracking-tight">
            Academic roster
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
        {workspace.data.programs.map((program) => (
          <Card key={program.id}>
            <CardHeader>
              <CardTitle>{program.label}</CardTitle>
              <CardDescription>{program.department}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ProgramOutcomeSets program={program.id} />
              <section>
                <h3 className="mb-2 font-medium">Offerings</h3>
                {workspace.data.offerings.filter(
                  (offering) => offering.program_id === program.id,
                ).length ? (
                  <ul className="space-y-2">
                    {workspace.data.offerings
                      .filter((offering) => offering.program_id === program.id)
                      .map((offering) => (
                        <li
                          key={offering.id}
                          className="flex items-center justify-between gap-3 text-sm"
                        >
                          <span>
                            {offering.label} · {offering.term}
                          </span>
                          <Badge variant="outline">
                            {offering.enrolled} enrolled
                          </Badge>
                          <div className="flex flex-wrap items-center gap-2">
                            <RosterCsvImportDialog
                              offeringId={offering.id}
                              offeringLabel={`${offering.label} · ${offering.term}`}
                            />
                            <SyllabusWorkspace
                              offering={offering.id}
                              programId={program.id}
                              canDraft
                              canApprove
                            />
                          </div>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No offerings yet.
                  </p>
                )}
              </section>
              <section>
                <h3 className="mb-2 font-medium">Students</h3>
                {workspace.data.students.filter(
                  (student) => student.program_id === program.id,
                ).length ? (
                  <ul className="divide-y">
                    {workspace.data.students
                      .filter((student) => student.program_id === program.id)
                      .map((student) => (
                        <li
                          key={`${student.id}-${student.program_id}`}
                          className="flex items-center justify-between gap-3 py-2 text-sm"
                        >
                          <span>
                            {student.first_name || student.last_name
                              ? `${student.first_name} ${student.last_name}`.trim()
                              : student.username}{' '}
                            · {student.student_number}
                          </span>
                          <Badge variant="outline">
                            {student.membership_status}
                          </Badge>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No program members yet.
                  </p>
                )}
              </section>
            </CardContent>
          </Card>
        ))}
          </div>
        </>
      )}
      {children}
    </section>
  );
}
export function StudentCoursesPanel() {
  const session = useSession();
  const allowed = hasRole(session, 'student');
  const workspace = useQuery({
    queryKey: ['academic', 'student'],
    queryFn: ({ signal }) => getStudentWorkspace(signal),
    enabled: allowed,
  });

  if (session.isPending)
    return (
      <div className="space-y-4" role="status">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  if (!session.data?.user)
    return (
      <AccessGate title="Sign in to continue.">
        <a href="/login">Go to sign in →</a>
      </AccessGate>
    );
  if (!allowed)
    return (
      <AccessGate title="Student access required.">
        <p>This account has no active student role.</p>
        <SessionMenu />
      </AccessGate>
    );

  return (
    <div className="flex flex-col gap-6">
      <AcademicQuery query={workspace}>
        <AcademicQuery.Loading label="Loading your courses…" />
        <AcademicQuery.Error title="Unable to load your courses" />
        <AcademicQuery.Ready<{ courses: StudentCourse[]; outcomes: unknown[] }>>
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
              <section aria-labelledby="my-courses-title">
                <h2
                  id="my-courses-title"
                  className="mb-3 text-xl font-semibold"
                >
                  Enrolled offerings
                </h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {data.courses.map((course) => (
                    <Card key={course.enrollment_id}>
                      <CardHeader>
                        <CardTitle>
                          {course.course_code} · {course.section}
                        </CardTitle>
                        <CardDescription>{course.course}</CardDescription>
                      </CardHeader>
                      <CardContent className="flex flex-wrap items-center justify-between gap-3">
                        <span>
                          {course.program} · {course.term}
                        </span>
                        <Badge variant="outline">
                          {course.enrollment_status}
                        </Badge>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )
          }
        </AcademicQuery.Ready>
      </AcademicQuery>
      <StudentGradeSummary />
    </div>
  );
}

export function StudentDashboard({ children }: { children?: ReactNode }) {
  const session = useSession();
  const allowed = hasRole(session, 'student');

  if (session.isPending)
    return (
      <div className="space-y-4" role="status">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  if (!session.data?.user)
    return (
      <AccessGate title="Sign in to continue.">
        <a href="/login">Go to sign in →</a>
      </AccessGate>
    );
  if (!allowed)
    return (
      <AccessGate title="Student access required.">
        <p>This account has no active student role.</p>
        <SessionMenu />
      </AccessGate>
    );

  return <div className="flex flex-col gap-6">{children}</div>;
}
