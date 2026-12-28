'use client';

import { Suspense, useCallback, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CohortOverview, ExportPanel } from '@outcometrik/reports';
import type {
  CohortFilterValues,
  CohortOverviewTab,
  CohortSelection,
} from '@outcometrik/reports';
import { Skeleton, PageHeader } from '@outcometrik/ui';

function CoordinatorAnalyticsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const programId = searchParams.get('program') ?? '';
  const publicationId = searchParams.get('publication') ?? '';
  const termId = searchParams.get('term') ?? '';
  const courseId = searchParams.get('course') ?? '';
  const rawTab = searchParams.get('tab');
  const activeTab: CohortOverviewTab =
    rawTab === 'trends' ? 'trends' : 'overview';

  const [selection, setSelection] = useState<CohortSelection>({
    programId: programId || null,
    publicationId: publicationId || null,
  });

  const syncUrl = useCallback(
    (next: Partial<CohortFilterValues> & { tab?: CohortOverviewTab }) => {
      const params = new URLSearchParams(searchParams.toString());
      const entries: Array<[string, string | undefined]> = [
        ['program', next.programId],
        ['publication', next.publicationId],
        ['term', next.termId],
        ['course', next.courseId],
        ['tab', next.tab],
      ];
      for (const [key, value] of entries) {
        if (value === undefined) continue;
        if (value === '' || (key === 'tab' && value === 'overview')) {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router, searchParams],
  );

  const handleFiltersChange = useCallback(
    (filters: CohortFilterValues) => {
      syncUrl(filters);
    },
    [syncUrl],
  );

  const handleTabChange = useCallback(
    (tab: CohortOverviewTab) => {
      syncUrl({ tab });
    },
    [syncUrl],
  );

  const handleSelectionChange = useCallback((next: CohortSelection) => {
    setSelection((prev) =>
      prev.programId === next.programId &&
      prev.publicationId === next.publicationId
        ? prev
        : next,
    );
  }, []);

  return (
    <CohortOverview
      programId={programId}
      publicationId={publicationId}
      termId={termId}
      courseId={courseId}
      activeTab={activeTab}
      onFiltersChange={handleFiltersChange}
      onTabChange={handleTabChange}
      onSelectionChange={handleSelectionChange}
      sidebarSlot={
        <div id="export-report">
          <ExportPanel
            scope="cohort"
            programId={selection.programId}
            publicationId={selection.publicationId}
            title="Export report"
            note={
              termId || courseId
                ? 'The file contains the whole snapshot. Term and course filters are not applied.'
                : undefined
            }
          />
        </div>
      }
    />
  );
}

export default function CoordinatorAnalyticsPage() {
  return (
    <section
      aria-labelledby="coordinator-analytics-title"
      className="flex w-full flex-col gap-6"
    >
      <PageHeader
        titleId="coordinator-analytics-title"
        title="Cohort analytics & trends"
        actions={
          <a
            href="#export-report"
            className="text-sm font-medium underline underline-offset-4"
          >
            Export report
          </a>
        }
        description="Inspect immutable PO1–PO11 distributions, measurement coverage, exclusion breakdowns, chronological trends, and accreditation exports."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4" role="status">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        }
      >
        <CoordinatorAnalyticsContent />
      </Suspense>
    </section>
  );
}
