'use client';

import {
  ArrowRightIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  ClockIcon,
  EyeOffIcon,
  FilePenIcon,
  UserXIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  DataTable,
  DataTableBody,
  DataTableCaption,
  DataTableCell,
  DataTableContainer,
  DataTableContent,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableSearch,
  DataTableToolbar,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  NativeSelect,
  NativeSelectOption,
  Skeleton,
  sortDataRows,
  type DataTableSort,
  PageHeader,
  ErrorState,
  RecordStateBadge,
  FilterSummary,
} from '@outcometrik/ui';
import { AcademicQuery } from '../academic-query';
import { SyllabusWorkspace } from '../syllabus/components';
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
    <section aria-labelledby="readiness-h" className="space-y-3">
      <h2 id="readiness-h" className="text-section-title">
        Grading readiness by offering
      </h2>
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
    </section>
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
    <section aria-labelledby="actions-h" className="space-y-3">
      <h2 id="actions-h" className="text-section-title">
        Needs your action
      </h2>
      {actions.length === 0 ? (
        <p className="text-sm opacity-70">Nothing is blocking you right now.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {actions.map((a) => {
            const Icon = ACTION_ICONS[a.kind];
            return (
              <li key={`${a.kind}-${a.offering_id}`}>
                <Link
                  href={`/instructor/courses/${a.offering_id}?tab=${a.tab}`}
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
    </section>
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

function CourseDirectoryRow({
  r,
  readOnly,
  onOpenSyllabus,
}: {
  r: InstructorCourseRow;
  readOnly: boolean;
  onOpenSyllabus: (row: InstructorCourseRow) => void;
}) {
  const base = `/instructor/courses/${r.id}`;
  return (
    <DataTableRow>
      <DataTableCell className="whitespace-normal">
        <div className="font-medium">{r.label}</div>
        <div className="text-xs text-muted-foreground">{r.course_title}</div>
      </DataTableCell>
      <DataTableCell className="whitespace-normal">
        <ul className="flex flex-wrap gap-1">
          {r.programs.map((p) => (
            <li
              key={p.id}
              title={p.title}
              className="rounded border px-1.5 py-0.5 text-xs"
            >
              {p.code}
            </li>
          ))}
        </ul>
      </DataTableCell>
      <DataTableCell>
        <SyllabusDot row={r} />
      </DataTableCell>
      <DataTableCell numeric>{r.grades.graded_pct}%</DataTableCell>
      <DataTableCell numeric>
        {r.grades.absent > 0 ? (
          <RecordStateBadge state="absent" label={`${r.grades.absent}`} />
        ) : (
          '0'
        )}
      </DataTableCell>
      <DataTableCell className="whitespace-normal">
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <Link className="underline" href={base}>
            Open course
            <ArrowRightIcon className="ml-1 inline size-3" aria-hidden="true" />
          </Link>
          <Link className="underline" href={`${base}?tab=students`}>
            Students
          </Link>
          <Link className="underline" href={`${base}?tab=mapping`}>
            Mapping studio
          </Link>
          <Link className="underline" href={`${base}?tab=gradebook`}>
            Gradebook
          </Link>
          <button
            className="underline"
            type="button"
            onClick={() => onOpenSyllabus(r)}
          >
            Syllabus &amp; mapping
          </button>
        </div>
        {readOnly && (
          <div className="mt-1 text-xs text-muted-foreground">
            Read-only term
          </div>
        )}
      </DataTableCell>
    </DataTableRow>
  );
}

function CourseDirectory({ data }: { data: InstructorHomeData }) {
  const [sort, setSort] = useState<DataTableSort | null>({
    key: 'course',
    direction: 'asc',
  });
  const [search, setSearch] = useState('');
  const [activeSyllabus, setActiveSyllabus] =
    useState<InstructorCourseRow | null>(null);
  const needle = search.trim().toLowerCase();
  const filtered = data.offerings.filter(
    (r) =>
      !needle ||
      r.label.toLowerCase().includes(needle) ||
      r.course_title.toLowerCase().includes(needle),
  );
  const rows = sortDataRows(filtered, sort, {
    course: (r) => r.label,
    graded: (r) => r.grades.graded_pct,
    absent: (r) => r.grades.absent,
  });
  return (
    <DataTable
      sort={sort}
      onSortChange={setSort}
      search={search}
      onSearchChange={setSearch}
    >
      <DataTableToolbar>
        <DataTableSearch
          label="Search my courses"
          placeholder="Filter by code or title…"
        />
        <FilterSummary
          shown={rows.length}
          total={data.offerings.length}
          itemLabel="courses"
          onClear={() => setSearch('')}
        />
      </DataTableToolbar>
      <DataTableContainer>
        <DataTableContent>
          <DataTableCaption className="sr-only">
            Offerings assigned to you
          </DataTableCaption>
          <DataTableHeader>
            <DataTableRow interactive={false}>
              <DataTableHead sortKey="course">Course</DataTableHead>
              <DataTableHead>Programs</DataTableHead>
              <DataTableHead>Syllabus</DataTableHead>
              <DataTableHead sortKey="graded" numeric>
                Graded
              </DataTableHead>
              <DataTableHead sortKey="absent" numeric>
                Absent
              </DataTableHead>
              <DataTableHead>Links</DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {rows.length === 0 ? (
              <DataTableEmpty colSpan={6}>
                {data.offerings.length === 0
                  ? 'No courses are assigned to you in this term.'
                  : 'No courses match your search.'}
              </DataTableEmpty>
            ) : (
              rows.map((r) => (
                <CourseDirectoryRow
                  key={r.id}
                  r={r}
                  readOnly={data.read_only}
                  onOpenSyllabus={setActiveSyllabus}
                />
              ))
            )}
          </DataTableBody>
        </DataTableContent>
      </DataTableContainer>
      <Dialog
        open={activeSyllabus !== null}
        onOpenChange={(open) => {
          if (!open) setActiveSyllabus(null);
        }}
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
    </DataTable>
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
        <p role="status" className="rounded-md border p-3 text-sm">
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
          <section aria-labelledby="dir-h" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 id="dir-h" className="text-section-title">
                Assigned offerings
              </h2>
              <Link href="/instructor/courses" className="text-sm underline">
                All courses
              </Link>
            </div>
            <CourseDirectory data={homeData} />
          </section>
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
