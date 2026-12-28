'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  NativeSelect,
  NativeSelectOption,
  Skeleton,
  TableSkeleton,
  ErrorState,
} from '@outcometrik/ui';
import { AcademicQuery } from '../../academic-query';
import {
  getApprovedAssessments,
  getGradeBatches,
  getGrades,
} from '../../gradebook/api';
import { getProgramOutcomeSets, getSyllabi } from '../../syllabus/api';
import { getInstructorWorkspace } from '../api';
import {
  getInstructorHome,
  instructorHomeQueryKey,
} from '../instructor-home-api';
import { replacedPoSetVersion, resolveTab, TABS } from './course-data';
import { CourseScores } from './scores';
import { OverviewTab } from './overview-tab';
import { StudentsTab } from './students-tab';

const SyllabusMappingStudio = dynamic(() =>
  import('../../syllabus/syllabus-mapping-studio').then(
    (m) => m.SyllabusMappingStudio,
  ),
);

const OutcomeMap = dynamic(
  () => import('../../outcome-map/outcome-map').then((mod) => mod.OutcomeMap),
  { ssr: false, loading: () => <Skeleton className="h-64 w-full" /> },
);

const SyllabusWorkspace = dynamic(
  () =>
    import('../../syllabus/syllabus-workspace').then(
      (mod) => mod.SyllabusWorkspace,
    ),
  { loading: () => <Skeleton className="h-64 w-full" /> },
);

export function InstructorCourseWorkspace({
  offeringId,
}: {
  offeringId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const legacyGradebookTab = requestedTab === 'gradebook';
  const tab = resolveTab(requestedTab);

  useEffect(() => {
    if (legacyGradebookTab) {
      router.replace(
        `/instructor/gradebook?offering=${encodeURIComponent(offeringId)}`,
      );
    }
  }, [offeringId, router, legacyGradebookTab]);

  const workspace = useQuery({
    queryKey: ['academic', 'instructor'],
    queryFn: ({ signal }) => getInstructorWorkspace(signal),
  });
  const offering = workspace.data?.offerings.find((o) => o.id === offeringId);

  const home = useQuery({
    queryKey: instructorHomeQueryKey(),
    queryFn: ({ signal }) => getInstructorHome(undefined, signal),
    enabled: Boolean(offering),
  });
  const syllabi = useQuery({
    queryKey: ['academic', 'syllabi', offeringId],
    queryFn: ({ signal }) => getSyllabi(offeringId, signal),
    enabled: Boolean(offering),
  });
  const board = useQuery({
    queryKey: ['academic', 'gradebook', offeringId],
    queryFn: async ({ signal }) => {
      const [assessments, batches, grades] = await Promise.all([
        getApprovedAssessments(offeringId, signal),
        getGradeBatches(offeringId, signal),
        getGrades(offeringId, signal),
      ]);
      return { assessments, batches, grades };
    },
    enabled: Boolean(offering),
  });

  // Tags cover this term only, but every course of a program shares its PO sets.
  const scoringProgramId = home.data?.offerings
    .flatMap((r) => r.programs)
    .find((p) => p.title === offering?.program)?.id;
  const poSets = useQuery({
    queryKey: ['academic', 'po-sets', scoringProgramId],
    queryFn: ({ signal }) =>
      getProgramOutcomeSets(scoringProgramId ?? '', signal),
    enabled: Boolean(scoringProgramId),
  });
  const replacedPoSet = replacedPoSetVersion(syllabi.data, poSets.data);
  const scoringReady =
    !home.isPending &&
    !syllabi.isPending &&
    !(scoringProgramId && poSets.isPending);

  return (
    <AcademicQuery query={workspace}>
      <AcademicQuery.Loading>
        <Skeleton className="h-72 w-full" />
      </AcademicQuery.Loading>
      <AcademicQuery.Error title="The course could not be loaded">
        {(_error, message) => (
          <Alert variant="destructive" role="alert">
            <AlertTitle>The course could not be loaded</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{message}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void workspace.refetch()}
              >
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </AcademicQuery.Error>
      <AcademicQuery.Ready>
        {() => {
          const offerings = workspace.data?.offerings ?? [];
          const currentOffering = offerings.find((o) => o.id === offeringId);
          if (!currentOffering) {
            return (
              <div role="alert" className="space-y-2">
                <h1 className="text-page-title text-foreground">
                  Course not found
                </h1>
                <p className="text-sm text-muted-foreground">
                  This offering does not exist or is not assigned to you.
                </p>
                <Link href="/instructor/courses" className="text-sm underline">
                  My courses
                </Link>
              </div>
            );
          }

          const row = home.data?.offerings.find((r) =>
            r.offering_ids.includes(offeringId),
          );
          const programs = row?.programs.map((p) => p.code) ?? [
            currentOffering.program,
          ];
          const poVersion = [...(syllabi.data ?? [])]
            .sort((a, b) => b.version - a.version)
            .find((s) => s.po_set_version)?.po_set_version;
          const programId = row?.programs.find(
            (p) => p.title === currentOffering.program,
          )?.id;
          const versions = [...(syllabi.data ?? [])].sort(
            (a, b) => b.version - a.version,
          );
          const approved = versions.find((s) => s.status === 'approved');
          const mappingVersion =
            versions.find((s) => s.status === 'draft') ?? approved;
          const canDraft = !(row && home.data?.read_only);
          const gradeData = board.data
            ? {
                offering: currentOffering,
                assessments: board.data.assessments,
                grades: board.data.grades,
              }
            : null;

          return (
            <div className="flex w-full min-w-0 flex-col gap-5">
              <header className="space-y-2">
                <Link href="/instructor/courses" className="text-sm underline">
                  My courses
                </Link>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-page-title text-foreground">
                    {currentOffering.label}
                  </h1>
                  <NativeSelect
                    aria-label="Switch course"
                    className="max-w-full"
                    value={offeringId}
                    onChange={(e) =>
                      router.push(
                        `/instructor/courses/${e.target.value}?tab=${tab}`,
                      )
                    }
                  >
                    {offerings.map((o) => (
                      <NativeSelectOption key={o.id} value={o.id}>
                        {o.label} ({o.term})
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
                <ul className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <li>{currentOffering.term}</li>
                  <li className="tabular-nums">
                    {poVersion ? `PO-Set v${poVersion}` : 'No PO-Set bound'}
                  </li>
                  {programs.map((p) => (
                    <li key={p} className="rounded border px-2">
                      {p}
                    </li>
                  ))}
                </ul>
              </header>
              <nav
                aria-label="Course sections"
                className="flex gap-1 overflow-x-auto border-b"
              >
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
              {(tab === 'overview' || tab === 'students') &&
                (board.isPending || (tab === 'overview' && !scoringReady)) && (
                  <TableSkeleton label="Loading grades…" columns={5} />
                )}
              {(tab === 'overview' || tab === 'students') && board.isError && (
                <ErrorState
                  title="Grades could not be loaded"
                  message="Unable to load assessments and grades for this offering."
                  onRetry={() => void board.refetch()}
                />
              )}
              {tab === 'overview' && gradeData && scoringReady && (
                <OverviewTab
                  {...gradeData}
                  syllabus={approved}
                  replacedPoSet={replacedPoSet}
                />
              )}
              {tab === 'students' && gradeData && (
                <StudentsTab {...gradeData} />
              )}
              {tab === 'syllabus' && (
                <SyllabusWorkspace
                  offering={offeringId}
                  programId={programId}
                  canDraft={canDraft}
                  canApprove={false}
                />
              )}
              {tab === 'mapping' &&
                (mappingVersion ? (
                  <SyllabusMappingStudio
                    key={mappingVersion.id}
                    version={mappingVersion}
                    canDraft={canDraft && mappingVersion.status === 'draft'}
                    programId={programId}
                    onSaved={() => syllabi.refetch()}
                  />
                ) : (
                  <p className="text-sm">
                    Create a syllabus draft to start mapping.
                  </p>
                ))}
              {tab === 'map' && (
                <OutcomeMap
                  key={offeringId}
                  offeringId={offeringId}
                  programId={programId}
                  courses={offerings
                    .filter(
                      (o) =>
                        o.program === currentOffering.program &&
                        o.term === currentOffering.term,
                    )
                    .map((o) => ({ offeringId: o.id, label: o.label }))}
                />
              )}
              {tab === 'outcomes' && (
                <CourseScores
                  offeringId={offeringId}
                  ready={scoringReady}
                  replacedPoSet={replacedPoSet}
                />
              )}
            </div>
          );
        }}
      </AcademicQuery.Ready>
    </AcademicQuery>
  );
}
