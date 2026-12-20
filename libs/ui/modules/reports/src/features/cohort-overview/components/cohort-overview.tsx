'use client';

import { Suspense, lazy, useId, useState, type ReactNode } from 'react';
import { ApiError } from '@outcometrik/api';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Button,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  createQueryState,
} from '@outcometrik/ui';
import { cohortErrorMessage } from '../api';
import { useCohortOverviewState } from '../hooks/use-cohort-overview-state';
import type {
  CohortAnalyticsResponse,
  CohortCourseOption,
  CohortProgramOption,
  CohortTermOption,
} from '../types';
import { CohortFilterBar } from './cohort-filter-bar';
import { BUCKET_META } from './cohort-formatters';
import { CohortHeroStrip } from './cohort-hero-strip';
import { CohortOverviewProvider } from './cohort-overview-context';
import { CohortSummaryTable } from './cohort-summary-table';
import { CohortTrendsPanel } from './cohort-trends-panel';

const CohortQuery = createQueryState({ formatError: cohortErrorMessage });
const PoAttainmentBarChart = lazy(() =>
  import('./po-attainment-chart').then((module) => ({
    default: module.PoAttainmentBarChart,
  })),
);
const isNotFoundApiError = (error: unknown) =>
  error instanceof ApiError && error.status === 404;

export interface CohortSelection {
  programId: string | null;
  publicationId: string | null;
  termId?: string | null;
  courseId?: string | null;
}

export type CohortOverviewTab = 'overview' | 'trends';

export interface CohortFilterValues {
  programId: string;
  publicationId: string;
  termId: string;
  courseId: string;
}

interface CohortOverviewDefaults {
  /** Initial program selection (uncontrolled mode). */
  defaultProgramId?: string;
  /** Initial publication selection (uncontrolled mode). */
  defaultPublicationId?: string;
  /** Initial term filter (uncontrolled mode). */
  defaultTermId?: string;
  /** Initial course filter (uncontrolled mode). */
  defaultCourseId?: string;
  /** Whether to open the Chronological Trends tab by default. */
  defaultShowTrends?: boolean;
}

export interface CohortOverviewProps extends CohortOverviewDefaults {
  /** Authorized programs; fetched from /api/v1/programs/ when omitted. */
  programs?: CohortProgramOption[];
  /** Optional term filter options; fetched from /api/v1/terms/ when omitted. */
  terms?: CohortTermOption[];
  /** Optional course filter options; fetched from /api/v1/courses/ when omitted. */
  courses?: CohortCourseOption[];
  /** Controlled program selection (for URL-synced routes). */
  programId?: string;
  /** Controlled publication selection (for URL-synced routes). */
  publicationId?: string;
  /** Controlled term filter (for URL-synced routes). */
  termId?: string;
  /** Controlled course filter (for URL-synced routes). */
  courseId?: string;
  /** Controlled active tab ('overview' | 'trends'). */
  activeTab?: CohortOverviewTab;
  /** Notified whenever any filter value changes (for URL query synchronization). */
  onFiltersChange?: (filters: CohortFilterValues) => void;
  /** Notified whenever the active tab changes. */
  onTabChange?: (tab: CohortOverviewTab) => void;
  /** Optional right-rail content (e.g. ExportPanel) placed beside the main analytics canvas on wide screens. */
  sidebarSlot?: ReactNode;
  /** Notified whenever the active program or publication changes. */
  onSelectionChange?: (selection: CohortSelection) => void;
}

/**
 * Cohort outcome analytics organism coordinating URL/local filters,
 * PO1-PO11 distributions, summary metrics, and chronological trend tabs.
 */
export function CohortOverview({
  programs: providedPrograms,
  sidebarSlot,
  ...hookProps
}: CohortOverviewProps) {
  const overviewTabId = useId();
  const trendsTabId = useId();
  const overviewPanelId = useId();
  const trendsPanelId = useId();
  const [showAttainmentChart, setShowAttainmentChart] = useState(false);

  const {
    programsQuery,
    publicationsQuery,
    analyticsQuery,
    activeProgramId,
    activeTab,
    handleTabChange,
    contextValue,
  } = useCohortOverviewState({ programs: providedPrograms, ...hookProps });

  return (
    <CohortOverviewProvider value={contextValue}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/80 pb-4">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Cohort outcome overview
            </h2>
            <p className="text-xs text-muted-foreground">
              Published PO1–PO11 attainment, 4-band distributions, measurement
              coverage, and PO-set-safe chronological trends.
            </p>
          </div>

          <Tabs
            value={activeTab}
            onValueChange={(value) =>
              handleTabChange(value as CohortOverviewTab)
            }
          >
            <TabsList aria-label="Cohort analytics views">
              <TabsTrigger id={overviewTabId} value="overview">
                Overview &amp; distributions
              </TabsTrigger>
              <TabsTrigger
                id={trendsTabId}
                value="trends"
                disabled={!activeProgramId}
              >
                Chronological trends
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <CohortQuery
          query={programsQuery}
          fallbackData={providedPrograms}
          isEmpty={(list) => list.length === 0}
        >
          <CohortQuery.Loading>
            <div className="space-y-2" role="status">
              <p className="text-sm text-muted-foreground">
                Loading authorized programs…
              </p>
              <Skeleton className="h-10 w-full" />
            </div>
          </CohortQuery.Loading>
          <CohortQuery.Error title="Unable to load programs" />
          <CohortQuery.Empty>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No published cohort analytics available</EmptyTitle>
                <EmptyDescription>
                  No authorized programs were found for your coordinator scope.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CohortQuery.Empty>
          <CohortQuery.Ready>
            <CohortFilterBar />
          </CohortQuery.Ready>
        </CohortQuery>

        <CohortQuery query={publicationsQuery}>
          <CohortQuery.Error title="Unable to load published snapshots" />
        </CohortQuery>

        <div
          className={
            sidebarSlot
              ? 'grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]'
              : 'space-y-6'
          }
        >
          <div className="min-w-0 space-y-6">
            {activeTab === 'overview' && activeProgramId && (
              <div
                id={overviewPanelId}
                role="tabpanel"
                aria-labelledby={overviewTabId}
                className="space-y-6"
              >
                <CohortQuery
                  query={analyticsQuery}
                  isEmpty={(data) => data.outcomes.length === 0}
                  treatErrorAsEmpty={isNotFoundApiError}
                >
                  <CohortQuery.Loading>
                    <div className="space-y-4" role="status">
                      <p className="text-sm text-muted-foreground">
                        Loading cohort analytics…
                      </p>
                      <div className="grid gap-4 lg:grid-cols-12">
                        <Skeleton className="h-28 lg:col-span-5" />
                        <Skeleton className="h-28 lg:col-span-3" />
                        <Skeleton className="h-28 lg:col-span-4" />
                      </div>
                      <Skeleton className="h-72 w-full" />
                    </div>
                  </CohortQuery.Loading>
                  <CohortQuery.Error title="Unable to load cohort analytics" />
                  <CohortQuery.Empty>
                    <Empty>
                      <EmptyHeader>
                        <EmptyTitle>
                          No published cohort analytics available
                        </EmptyTitle>
                        <EmptyDescription>
                          Publish a calculation run for this program to inspect
                          cohort distributions and coverage.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  </CohortQuery.Empty>
                  <CohortQuery.Ready>
                    {(data: CohortAnalyticsResponse) => (
                      <>
                        <CohortHeroStrip analytics={data} />

                        <section
                          aria-labelledby="po-distribution-chart-title"
                          className="space-y-3"
                        >
                          <div className="flex flex-wrap items-end justify-between gap-3">
                            <div>
                              <h3
                                id="po-distribution-chart-title"
                                className="text-base font-semibold tracking-tight"
                              >
                                PO1–PO11 attainment &amp; 4-band distribution
                                (0–100 scale)
                              </h3>
                              <p className="text-xs text-muted-foreground">
                                Measured zeros (0.0) are counted in the &lt;50
                                band; unassessed or excluded students are
                                reported separately and never coerced to zero.
                              </p>
                            </div>

                            <div
                              aria-label="4-band single-hue legend"
                              className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground"
                            >
                              {BUCKET_META.map((bucket) => (
                                <span
                                  key={bucket.key}
                                  className="inline-flex items-center gap-1.5"
                                >
                                  <span
                                    className={`size-2.5 rounded-[2px] ${bucket.swatchClass}`}
                                    aria-hidden="true"
                                  />
                                  <span className="tabular-mono">
                                    {bucket.label}
                                  </span>
                                </span>
                              ))}
                            </div>
                          </div>

                          {showAttainmentChart ? (
                            <Suspense
                              fallback={<Skeleton className="h-72 w-full" />}
                            >
                              <PoAttainmentBarChart outcomes={data.outcomes} />
                            </Suspense>
                          ) : (
                            <div
                              className="flex min-h-40 items-center justify-center rounded-[var(--radius-card,10px)] border border-dashed border-border bg-card p-4"
                              style={{
                                minHeight: `${Math.max(120, data.outcomes.length * 42 + 24)}px`,
                              }}
                            >
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => setShowAttainmentChart(true)}
                              >
                                Load interactive chart
                              </Button>
                            </div>
                          )}
                        </section>

                        <CohortSummaryTable
                          publicationId={data.publication_id}
                          poSetVersion={data.po_set_version}
                          outcomes={data.outcomes}
                        />
                      </>
                    )}
                  </CohortQuery.Ready>
                </CohortQuery>
              </div>
            )}

            {activeTab === 'trends' && activeProgramId && (
              <CohortTrendsPanel
                key={activeProgramId}
                panelId={trendsPanelId}
                tabId={trendsTabId}
              />
            )}
          </div>

          {sidebarSlot && (
            <aside
              aria-label="Exports and governance actions"
              className="space-y-4 xl:sticky xl:top-6"
            >
              {sidebarSlot}
            </aside>
          )}
        </div>
      </div>
    </CohortOverviewProvider>
  );
}
