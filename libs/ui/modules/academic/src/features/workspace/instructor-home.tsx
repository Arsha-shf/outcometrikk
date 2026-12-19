'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Skeleton } from "@outcometrik/ui";
import {
  getInstructorHome,
  type InstructorAction,
  type InstructorCourseRow,
  type InstructorHomeData,
} from './instructor-home-api';

const NAVY = 'var(--primary, #1f3a6b)';

function useInstructorHome(termId?: string) {
  const [state, setState] = useState<{ data?: InstructorHomeData; failed?: boolean }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setState({});
    getInstructorHome(termId, ctrl.signal).then(
      (data) => setState({ data }),
      () => { if (!ctrl.signal.aborted) setState({ failed: true }); },
    );
    return () => ctrl.abort();
  }, [termId, attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

function TermFilter({ data, onChange }: { data: InstructorHomeData; onChange: (id: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      Term
      <select
        className="rounded-md border border-[var(--border,#d0d7e2)] bg-transparent px-2 py-1"
        value={data.selected_term ?? ''}
        onChange={(e) => onChange(e.target.value)}
      >
        {data.terms.map((t) => (
          <option key={t.id} value={t.id}>
            {t.label}{t.read_only ? ' (read-only)' : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

function ErrorBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between rounded-md border border-red-300 p-3 text-sm">
      <span>Could not load your courses. Check your connection and try again.</span>
      <button type="button" className="underline" onClick={onRetry}>Retry</button>
    </div>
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

function EmptyTerm({ data, onChange }: { data: InstructorHomeData; onChange: (id: string) => void }) {
  const current = data.terms.find((t) => t.is_current);
  return (
    <div className="rounded-md border border-dashed p-8 text-center text-sm">
      <p className="font-medium">No offerings assigned in this term</p>
      <p className="mt-1 opacity-70">A coordinator assigns offerings to you. Earlier terms may still have courses.</p>
      {current && data.selected_term !== current.id && (
        <button type="button" className="mt-3 underline" onClick={() => onChange(current.id)}>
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
      <h2 id="readiness-h" className="text-base font-semibold">Grading readiness by offering</h2>
      <ul className="space-y-3">
        {rows.map((r) => {
          const g = r.grades;
          const w = (n: number) => `${g.total ? (n / g.total) * 100 : 0}%`;
          return (
            <li key={r.id} className="grid grid-cols-[8rem_1fr_auto] items-center gap-3 text-sm">
              <span className="font-medium">{r.label}</span>
              <div className="flex h-3 overflow-hidden rounded-sm bg-[var(--surface-subtle)]" aria-hidden="true">
                <span style={{ width: w(g.released), background: NAVY }} />
                <span style={{ width: w(g.unreleased), background: NAVY, opacity: 0.4 }} />
                <span
                  style={{
                    width: w(g.absent),
                    backgroundImage: `repeating-linear-gradient(45deg, ${NAVY} 0 2px, transparent 2px 5px)`,
                    outline: `1px solid ${NAVY}`,
                  }}
                />
              </div>
              <span className="font-mono text-xs tabular-nums">
                {g.released} released · {g.unreleased} unreleased · {g.absent > 0 ? '⚠ ' : ''}{g.absent} absent
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs opacity-70">
        Solid: released. Light: graded, not yet released. Hatched: absent, blocks outcome calculation.
      </p>
    </section>
  );
}

const ACTION_COPY: Record<InstructorAction['kind'], (a: InstructorAction) => string> = {
  stale_publication: () => 'Published results are stale. Grades or mappings changed after publishing.',
  absent: (a) => `${a.count} blocking absent grade${a.count === 1 ? '' : 's'}`,
  syllabus_draft: () => 'Syllabus draft is waiting to be submitted',
  unreleased: (a) => `${a.count} grade batch${a.count === 1 ? '' : 'es'} not released to students`,
};
const ACTION_GLYPH: Record<InstructorAction['kind'], string> = {
  stale_publication: '↻', absent: '⚠', syllabus_draft: '✎', unreleased: '◔',
};

function ActionFeed({ actions }: { actions: InstructorAction[] }) {
  return (
    <section aria-labelledby="actions-h" className="space-y-3">
      <h2 id="actions-h" className="text-base font-semibold">Needs your action</h2>
      {actions.length === 0 ? (
        <p className="text-sm opacity-70">Nothing is blocking you right now.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {actions.map((a) => (
            <li key={`${a.kind}-${a.offering_id}`}>
              <Link
                href={`/instructor/courses/${a.offering_id}?tab=${a.tab}`}
                className="flex items-center gap-3 p-3 text-sm hover:bg-[var(--surface-subtle)] focus-visible:outline focus-visible:outline-2"
              >
                <span aria-hidden="true">{ACTION_GLYPH[a.kind]}</span>
                <span className="font-medium">{a.offering_label}</span>
                <span className="opacity-80">{ACTION_COPY[a.kind](a)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SyllabusDot({ row }: { row: InstructorCourseRow }) {
  const text = row.syllabus_status === 'approved' ? (row.has_draft ? 'Approved, revision pending' : 'Approved')
    : row.syllabus_status === 'draft' ? 'Draft' : 'No syllabus';
  const glyph = row.syllabus_status === 'approved' ? '●' : row.syllabus_status === 'draft' ? '◐' : '○';
  return <span className="whitespace-nowrap"><span aria-hidden="true">{glyph}</span> {text}</span>;
}

function CourseDirectoryRow({ r, readOnly }: { r: InstructorCourseRow; readOnly: boolean }) {
  const base = `/instructor/courses/${r.id}`;
  return (
    <tr className="border-t align-top">
      <td className="p-3">
        <div className="font-medium">{r.label}</div>
        <div className="text-xs opacity-70">{r.course_title}</div>
      </td>
      <td className="p-3">
        <ul className="flex flex-wrap gap-1">
          {r.programs.map((p) => (
            <li key={p.id} title={p.title} className="rounded border px-1.5 py-0.5 text-xs">{p.code}</li>
          ))}
        </ul>
      </td>
      <td className="p-3 text-sm"><SyllabusDot row={r} /></td>
      <td className="p-3 font-mono text-sm tabular-nums">{r.grades.graded_pct}%</td>
      <td className="p-3 font-mono text-sm tabular-nums">{r.grades.absent > 0 ? `⚠ ${r.grades.absent}` : '0'}</td>
      <td className="p-3 text-sm">
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <Link className="underline" href={base}>Open course →</Link>
          <Link className="underline" href={`${base}?tab=students`}>Students</Link>
          <Link className="underline" href={`${base}?tab=mapping`}>Mapping studio</Link>
          <Link className="underline" href={`${base}?tab=gradebook`}>Gradebook</Link>
        </div>
        {readOnly && <div className="mt-1 text-xs opacity-70">Read-only term</div>}
      </td>
    </tr>
  );
}

function CourseDirectory({ data }: { data: InstructorHomeData }) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Offerings assigned to you</caption>
        <thead>
          <tr className="text-xs opacity-70">
            <th scope="col" className="p-3 font-medium">Course</th>
            <th scope="col" className="p-3 font-medium">Programs</th>
            <th scope="col" className="p-3 font-medium">Syllabus</th>
            <th scope="col" className="p-3 font-medium">Graded</th>
            <th scope="col" className="p-3 font-medium">Absent</th>
            <th scope="col" className="p-3 font-medium">Links</th>
          </tr>
        </thead>
        <tbody>{data.offerings.map((r) => <CourseDirectoryRow key={r.id} r={r} readOnly={data.read_only} />)}</tbody>
      </table>
    </div>
  );
}

function Shell({ title, children, data, onTerm }: {
  title: string; children: React.ReactNode; data?: InstructorHomeData; onTerm: (id: string) => void;
}) {
  return (
    <div className="space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{title}</h1>
        {data && data.terms.length > 0 && <TermFilter data={data} onChange={onTerm} />}
      </header>
      {data?.read_only && (
        <p role="status" className="rounded-md border p-3 text-sm">
          This is a past term. You can review grades and syllabi but not change them.
        </p>
      )}
      {children}
    </div>
  );
}

export function InstructorHome() {
  const [termId, setTermId] = useState<string>();
  const { data, failed, retry } = useInstructorHome(termId);
  return (
    <Shell title="My courses" data={data} onTerm={setTermId}>
      {failed ? <ErrorBanner onRetry={retry} /> : !data ? <HomeSkeleton /> : data.offerings.length === 0 ? (
        <EmptyTerm data={data} onChange={setTermId} />
      ) : (
        <>
          <ReadinessChart rows={data.offerings} />
          {!data.read_only && <ActionFeed actions={data.actions} />}
          <section aria-labelledby="dir-h" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 id="dir-h" className="text-base font-semibold">Assigned offerings</h2>
              <Link href="/instructor/courses" className="text-sm underline">All courses</Link>
            </div>
            <CourseDirectory data={data} />
          </section>
        </>
      )}
    </Shell>
  );
}

export function InstructorCourses() {
  const [termId, setTermId] = useState<string>();
  const { data, failed, retry } = useInstructorHome(termId);
  return (
    <Shell title="My courses directory" data={data} onTerm={setTermId}>
      {failed ? <ErrorBanner onRetry={retry} /> : !data ? <Skeleton className="h-64 w-full" /> : data.offerings.length === 0 ? (
        <EmptyTerm data={data} onChange={setTermId} />
      ) : (
        <CourseDirectory data={data} />
      )}
    </Shell>
  );
}
