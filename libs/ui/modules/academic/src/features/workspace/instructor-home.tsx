'use client';

import {
  CircleCheckIcon,
  CircleDashedIcon,
  ClockIcon,
  EyeOffIcon,
  FilePenIcon,
  UserXIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTableRowActions,
  RecordDataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  NativeSelect,
  NativeSelectOption,
  Skeleton,
  PageHeader,
  ErrorState,
  RecordStateBadge,
} from '@outcometrik/ui';
import { AcademicQuery } from '../academic-query';
import { SyllabusWorkspace } from '../syllabus/components';
import { courseSectionPath } from './course/course-data';
import {
  getInstructorHome,
  instructorHomeQueryKey,
  type InstructorAction,
  type InstructorCourseRow,
  type InstructorHomeData,
} from './instructor-home-api';

const NAVY = 'var(--primary, #1f3a6b)';

function useInstructorHome(termId?: string) {
  return useQuery({
    queryKey: instructorHomeQueryKey(termId),
    queryFn: ({ signal }) => getInstructorHome(termId, signal),
  });
}

function TermFilter({
  data,
  onChange,
}: {
  data: InstructorHomeData;
  onChange: (id: string) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      Term
      <NativeSelect
        size="sm"
        value={data.selected_term ?? ''}
        onChange={(e) => onChange(e.target.value)}
      >
        {data.terms.map((t) => (
          <NativeSelectOption key={t.id} value={t.id}>
            {t.label}
            {t.read_only ? ' (read-only)' : ''}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

function HomeSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

function EmptyTerm({
  data,
  onChange,
}: {
  data: InstructorHomeData;
  onChange: (id: string) => void;
}) {
  const current = data.terms.find((t) => t.is_current);
  return (
    <div className="rounded-md border border-dashed p-8 text-center text-sm">
      <p className="font-medium">No offerings assigned in this term</p>
      <p className="mt-1 opacity-70">
        A coordinator assigns offerings to you. Earlier terms may still have
        courses.
      </p>
      {current && data.selected_term !== current.id && (
        <button
          type="button"
          className="mt-3 underline"
          onClick={() => onChange(current.id)}
        >
          Switch to {current.label}
        </button>
      )}
    </div>
  );
}

/** Stacked bar: released (solid), unreleased (light), absent (hatched + warning glyph). */
function ReadinessChart({ rows }: { rows: InstructorCourseRow[] }) {
  return (
    <Card className="gap-0 overflow-hidden">
      <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
        <CardTitle id="readiness-h" className="text-base">
          Grading readiness by offering
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        <ul className="space-y-3">
          {rows.map((r) => {
            const g = r.grades;
            const w = (n: number) => `${g.total ? (n / g.total) * 100 : 0}%`;
            return (
              <li
                key={r.id}
                className="grid grid-cols-[8rem_1fr_auto] items-center gap-3 text-sm"
              >
                <span className="font-medium">{r.label}</span>
                <div
                  className="flex h-3 overflow-hidden rounded-sm bg-[var(--surface-subtle)]"
                  aria-hidden="true"
                >
                  <span style={{ width: w(g.released), background: NAVY }} />
                  <span
                    style={{
                      width: w(g.unreleased),
                      background: NAVY,
                      opacity: 0.4,
                    }}
                  />
                  <span
                    style={{
                      width: w(g.absent),
                      backgroundImage: `repeating-linear-gradient(45deg, ${NAVY} 0 2px, transparent 2px 5px)`,
                      outline: `1px solid ${NAVY}`,
                    }}
                  />
                </div>
                <span className="font-mono text-xs tabular-nums">
                  {g.released} released · {g.unreleased} unreleased ·{' '}
                  {g.absent > 0 && (
                    <UserXIcon
                      className="mr-1 inline size-3"
                      aria-hidden="true"
                    />
                  )}
                  {g.absent} absent
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-xs opacity-70">
          Solid: released. Light: graded, not yet released. Hatched: absent,
          blocks outcome calculation.
        </p>
      </CardContent>
    </Card>
  );
}

const ACTION_COPY: Record<
  InstructorAction['kind'],
  (a: InstructorAction) => string
> = {
  stale_publication: () =>
    'Published results are stale. Grades or mappings changed after publishing.',
  absent: (a) => `${a.count} blocking absent grade${a.count === 1 ? '' : 's'}`,
  syllabus_draft: () => 'Syllabus draft is waiting to be submitted',
  unreleased: (a) =>
    `${a.count} grade batch${a.count === 1 ? '' : 'es'} not released to students`,
};
const ACTION_ICONS = {
  stale_publication: ClockIcon,
  absent: UserXIcon,
  syllabus_draft: FilePenIcon,
  unreleased: EyeOffIcon,
} satisfies Record<InstructorAction['kind'], unknown>;

function ActionFeed({ actions }: { actions: InstructorAction[] }) {
  return (
    <Card className="gap-0 overflow-hidden">
      <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
        <CardTitle id="actions-h" className="text-base">
          Needs your action
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-5">
        {actions.length === 0 ? (
          <p className="text-sm opacity-70">
            Nothing is blocking you right now.
          </p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-[var(--radius-input)] border border-border/80">
            {actions.map((a) => {
              const Icon = ACTION_ICONS[a.kind];
              return (
                <li key={`${a.kind}-${a.offering_id}`}>
                  <Link
                    href={
                      a.tab === 'gradebook'
                        ? `/instructor/gradebook?offering=${encodeURIComponent(a.offering_id)}`
                        : courseSectionPath(
                            a.offering_id,
                            a.tab === 'publications' ? 'outcomes' : 'syllabus',
                          )
                    }
                    className="flex items-center gap-3 p-3 text-sm hover:bg-[var(--surface-subtle)] focus-visible:outline focus-visible:outline-2"
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="font-medium">{a.offering_label}</span>
                    <span className="opacity-80">{ACTION_COPY[a.kind](a)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function SyllabusDot({ row }: { row: InstructorCourseRow }) {
  const text =
    row.syllabus_status === 'approved'
      ? row.has_draft
        ? 'Approved, revision pending'
        : 'Approved'
      : row.syllabus_status === 'draft'
        ? 'Draft'
        : 'No syllabus';
  const Icon =
    row.syllabus_status === 'approved'
      ? CircleCheckIcon
      : row.syllabus_status === 'draft'
        ? FilePenIcon
        : CircleDashedIcon;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {text}
    </span>
  );
}

function CourseDirectory({ data }: { data: InstructorHomeData }) {
  const router = useRouter();
  const [activeSyllabus, setActiveSyllabus] =
    useState<InstructorCourseRow | null>(null);
  const [activeCourse, setActiveCourse] = useState<InstructorCourseRow | null>(
    null,
  );
  const columns = [
    {
      key: 'course',
      header: 'Course',
      rowHeader: true,
      value: (row: InstructorCourseRow) => row.label,
      cell: (row: InstructorCourseRow) => (
        <Link
          href={`/instructor/courses/${encodeURIComponent(row.id)}`}
          className="block rounded-sm text-left font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={`Open ${row.label} overview`}
        >
          <div>{row.label}</div>
          <div className="text-xs text-muted-foreground">
            {row.course_title}
          </div>
        </Link>
      ),
    },
    {
      key: 'programs',
      header: 'Programs',
      cell: (row: InstructorCourseRow) => (
        <ul className="flex flex-wrap gap-1">
          {row.programs.map((program) => (
            <li
              key={program.id}
              title={program.title}
              className="rounded border px-1.5 py-0.5 text-xs"
            >
              {program.code}
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: 'syllabus',
      header: 'Syllabus',
      cell: (row: InstructorCourseRow) => <SyllabusDot row={row} />,
    },
    {
      key: 'graded',
      header: 'Graded',
      numeric: true,
      value: (row: InstructorCourseRow) => row.grades.graded_pct,
      cell: (row: InstructorCourseRow) => `${row.grades.graded_pct}%`,
    },
    {
      key: 'absent',
      header: 'Absent',
      numeric: true,
      value: (row: InstructorCourseRow) => row.grades.absent,
      cell: (row: InstructorCourseRow) =>
        row.grades.absent > 0 ? (
          <RecordStateBadge state="absent" label={`${row.grades.absent}`} />
        ) : (
          '0'
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row: InstructorCourseRow) => (
        <div className="flex items-center gap-2">
          <Button asChild size="sm">
            <Link
              href={`/instructor/gradebook?offering=${encodeURIComponent(row.id)}`}
              aria-label={`Open gradebook for ${row.label}`}
            >
              Gradebook
            </Link>
          </Button>
          <DataTableRowActions
            label={`Actions for ${row.label}`}
            actions={[
              { label: 'Preview course', onSelect: () => setActiveCourse(row) },
              {
                label: 'Open course',
                separatorBefore: true,
                onSelect: () => router.push(`/instructor/courses/${row.id}`),
              },
              {
                label: 'Students',
                onSelect: () =>
                  router.push(courseSectionPath(row.id, 'students')),
              },
              {
                label: 'Mapping studio',
                onSelect: () =>
                  router.push(courseSectionPath(row.id, 'mapping')),
              },
              {
                label: 'Syllabus & mapping',
                separatorBefore: true,
                onSelect: () => setActiveSyllabus(row),
              },
            ]}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <RecordDataTable
        rows={data.offerings}
        columns={columns}
        getRowId={(row) => row.id}
        getSearchText={(row) =>
          `${row.label} ${row.course_title} ${row.programs.map((program) => program.code).join(' ')}`
        }
        filters={[
          {
            key: 'syllabus',
            label: 'Syllabus',
            value: (row) => row.syllabus_status ?? 'missing',
            options: [
              { value: 'approved', label: 'Approved' },
              { value: 'draft', label: 'Draft' },
              { value: 'missing', label: 'No syllabus' },
            ],
          },
        ]}
        itemLabel="courses"
        searchLabel="Search my courses"
        defaultSort={{ key: 'course', direction: 'asc' }}
        emptyMessage={
          data.offerings.length === 0
            ? 'No courses are assigned to you in this term.'
            : 'No courses match your search and filters.'
        }
      />
      <CoursePreviewDrawer
        row={activeCourse}
        readOnly={data.read_only}
        onClose={() => setActiveCourse(null)}
      />
      <Dialog
        open={activeSyllabus !== null}
        onOpenChange={(open) => !open && setActiveSyllabus(null)}
      >
        <DialogContent
          variant="drawer-right"
          className="w-full max-w-3xl overflow-y-auto sm:max-w-3xl"
        >
          {activeSyllabus && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {activeSyllabus.label} · Syllabus &amp; mapping
                </DialogTitle>
                <DialogDescription>
                  {activeSyllabus.course_title} ·{' '}
                  {activeSyllabus.programs
                    .map((program) => program.code)
                    .join(', ')}
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4">
                <SyllabusWorkspace
                  offering={activeSyllabus.id}
                  canDraft={!data.read_only}
                  canApprove={false}
                />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CoursePreviewDrawer({
  row,
  readOnly,
  onClose,
}: {
  row: InstructorCourseRow | null;
  readOnly: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={row !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        variant="drawer-right"
        className="max-h-dvh overflow-y-auto sm:max-w-lg"
      >
        {row && (
          <>
            <DialogHeader>
              <DialogTitle>Course preview</DialogTitle>
              <DialogDescription>
                {row.label} · {row.course_title}
              </DialogDescription>
            </DialogHeader>
            <section className="rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{row.course_title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {row.label}
                  </p>
                </div>
                <SyllabusDot row={row} />
              </div>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {row.programs.map((program) => (
                  <li
                    key={program.id}
                    className="rounded-full border px-2 py-0.5 text-xs"
                  >
                    {program.code}
                  </li>
                ))}
              </ul>
              {readOnly && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Read-only term
                </p>
              )}
            </section>
            <section className="grid grid-cols-2 gap-2">
              <PreviewMetric
                label="Graded"
                value={`${row.grades.graded_pct}%`}
              />
              <PreviewMetric label="Absent" value={String(row.grades.absent)} />
            </section>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href={`/instructor/courses/${row.id}`}>
                  Open full course
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={courseSectionPath(row.id, 'students')}>
                  View students
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link
                  href={`/instructor/gradebook?offering=${encodeURIComponent(row.id)}`}
                >
                  Open gradebook
                </Link>
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PreviewMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-muted/20 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
        {value}
      </p>
    </div>
  );
}

function Shell({
  title,
  children,
  data,
  onTerm,
}: {
  title: string;
  children: React.ReactNode;
  data?: InstructorHomeData;
  onTerm: (id: string) => void;
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        actions={
          data &&
          data.terms.length > 0 && <TermFilter data={data} onChange={onTerm} />
        }
      />
      {data?.read_only && (
        <p
          role="status"
          className="rounded-[var(--radius-card)] border border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--card))] px-4 py-3 text-sm shadow-[var(--elevation-raised,var(--shadow-sm))]"
        >
          This is a past term. You can review grades and syllabi but not change
          them.
        </p>
      )}
      {children}
    </div>
  );
}

function InstructorHomeState({
  query,
  onTermChange,
  children,
  loading,
}: {
  query: ReturnType<typeof useInstructorHome>;
  onTermChange: (id: string) => void;
  children: (data: InstructorHomeData) => React.ReactNode;
  loading: React.ReactNode;
}) {
  const data = query.data;
  return (
    <Shell title="My courses" data={data} onTerm={onTermChange}>
      <AcademicQuery
        query={query}
        isEmpty={(result: InstructorHomeData) => result.offerings.length === 0}
      >
        <AcademicQuery.Loading>{loading}</AcademicQuery.Loading>
        <AcademicQuery.Error>
          <ErrorState
            title="Could not load your courses"
            message="Check your connection and try again."
            onRetry={() => void query.refetch()}
          />
        </AcademicQuery.Error>
        <AcademicQuery.Empty>
          {data && <EmptyTerm data={data} onChange={onTermChange} />}
        </AcademicQuery.Empty>
        <AcademicQuery.Ready>{children}</AcademicQuery.Ready>
      </AcademicQuery>
    </Shell>
  );
}

export function InstructorHome() {
  const [termId, setTermId] = useState<string>();
  const query = useInstructorHome(termId);
  return (
    <InstructorHomeState
      query={query}
      onTermChange={setTermId}
      loading={<HomeSkeleton />}
    >
      {(homeData) => (
        <>
          <ReadinessChart rows={homeData.offerings} />
          {!homeData.read_only && <ActionFeed actions={homeData.actions} />}
          <Card className="gap-0 overflow-hidden">
            <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
              <div className="flex items-center justify-between gap-3">
                <CardTitle id="dir-h" className="text-base">
                  Assigned offerings
                </CardTitle>
                <Link href="/instructor/courses" className="text-sm underline">
                  All courses
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pt-5">
              <CourseDirectory data={homeData} />
            </CardContent>
          </Card>
        </>
      )}
    </InstructorHomeState>
  );
}

export function InstructorCourses() {
  const [termId, setTermId] = useState<string>();
  const query = useInstructorHome(termId);
  return (
    <InstructorHomeState
      query={query}
      onTermChange={setTermId}
      loading={<Skeleton className="h-64 w-full" />}
    >
      {(data) => <CourseDirectory data={data} />}
    </InstructorHomeState>
  );
}
