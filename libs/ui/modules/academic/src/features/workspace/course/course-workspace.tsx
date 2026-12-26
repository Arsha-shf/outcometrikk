'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Button, Skeleton } from '@outcometrik/ui';
import { getApprovedAssessments, getGrades } from '../../gradebook/api';
import { InstructorGradebook } from '../../gradebook/components';
import { getSyllabi } from '../../syllabus/api';
import { SyllabusWorkspace } from '../../syllabus/syllabus-workspace';
import { getInstructorWorkspace } from '../api';
import { getInstructorHome, instructorHomeQueryKey } from '../instructor-home-api';
import { resolveTab, TABS } from './course-data';
import { OverviewTab } from './overview-tab';
import { StudentsTab } from './students-tab';

export function InstructorCourseWorkspace({ offeringId }: { offeringId: string }) {
  const router = useRouter();
  const tab = resolveTab(useSearchParams().get('tab'));
  const workspace = useQuery({
    queryKey: ['instructor-workspace'],
    queryFn: ({ signal }) => getInstructorWorkspace(signal),
  });
  const offering = workspace.data?.offerings.find((o) => o.id === offeringId);
  const home = useQuery({
    queryKey: instructorHomeQueryKey(),
    queryFn: ({ signal }) => getInstructorHome(undefined, signal),
  });
  const syllabi = useQuery({
    queryKey: ['academic', 'syllabi', offeringId],
    queryFn: ({ signal }) => getSyllabi(offeringId, signal),
    enabled: Boolean(offering),
  });
  const assessments = useQuery({
    queryKey: ['course-assessments', offeringId],
    queryFn: ({ signal }) => getApprovedAssessments(offeringId, signal),
    enabled: Boolean(offering),
  });
  const grades = useQuery({
    queryKey: ['course-grades', offeringId],
    queryFn: ({ signal }) => getGrades(offeringId, signal),
    enabled: Boolean(offering),
    refetchOnMount: 'always',
  });
  const gradeData =
    assessments.data && grades.data
      ? { offering: offering!, assessments: assessments.data, grades: grades.data }
      : null;

  if (workspace.isPending) return <Skeleton className="h-72 w-full" />;
  if (workspace.isError)
    return (
      <div role="alert" className="space-y-2">
        <p>The course could not be loaded.</p>
        <Button onClick={() => workspace.refetch()}>Try again</Button>
      </div>
    );
  if (!offering)
    return (
      <div role="alert" className="space-y-2">
        <h1 className="text-xl font-semibold">Course not found</h1>
        <p>This offering does not exist or is not assigned to you.</p>
        <Link href="/instructor/courses" className="underline">My courses</Link>
      </div>
    );

  const row = home.data?.offerings.find((r) => r.offering_ids.includes(offeringId));
  const programs = row?.programs.map((p) => p.code) ?? [offering.program];
  const poVersion = [...(syllabi.data ?? [])]
    .sort((a, b) => b.version - a.version)
    .find((s) => s.po_set_version)?.po_set_version;

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <header className="space-y-2">
        <Link href="/instructor/courses" className="text-sm underline">My courses</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">{offering.label}</h1>
          <select
            aria-label="Switch course"
            className="max-w-full rounded-md border bg-background p-2 text-sm"
            value={offeringId}
            onChange={(e) => router.push(`/instructor/courses/${e.target.value}?tab=${tab}`)}
          >
            {workspace.data.offerings.map((o) => (
              <option key={o.id} value={o.id}>{o.label} ({o.term})</option>
            ))}
          </select>
        </div>
        <ul className="flex flex-wrap gap-2 text-sm text-muted-foreground">
          <li>{offering.term}</li>
          <li>{poVersion ? `PO-Set v${poVersion}` : 'No PO-Set bound'}</li>
          {programs.map((p) => (
            <li key={p} className="rounded border px-2">{p}</li>
          ))}
        </ul>
      </header>
      <nav aria-label="Course sections" className="flex gap-1 overflow-x-auto border-b">
        {TABS.map(([id, label]) => (
          <Link
            key={id}
            href={`?tab=${id}`}
            aria-current={tab === id ? 'page' : undefined}
            className="whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-sm aria-[current=page]:border-primary aria-[current=page]:font-semibold"
          >
            {label}
          </Link>
        ))}
      </nav>
      {(tab === 'overview' || tab === 'students') && !gradeData && (
        <p role="status" className="text-sm">
          {assessments.isError || grades.isError
            ? 'Grades could not be loaded. Reload the page to try again.'
            : 'Loading grades…'}
        </p>
      )}
      {tab === 'overview' && gradeData && <OverviewTab {...gradeData} />}
      {tab === 'students' && gradeData && <StudentsTab {...gradeData} />}
      {tab === 'syllabus' && (
        <SyllabusWorkspace offering={offeringId} canDraft canApprove={false} />
      )}
      {tab === 'gradebook' && <InstructorGradebook embedded defaultOfferingId={offeringId} />}
      {(tab === 'mapping' || tab === 'outcomes') && (
        <p className="text-sm text-muted-foreground">This tab is not part of this change yet.</p>
      )}
    </div>
  );
}
