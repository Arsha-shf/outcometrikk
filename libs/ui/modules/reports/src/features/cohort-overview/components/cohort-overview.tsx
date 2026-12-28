'use client';

import { useId, type ReactNode } from 'react';
import { ApiError } from '@outcometrik/api';
import {
  AttainmentChart,
  BandDistributionChart,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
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
import { CohortComparison } from './cohort-comparison';
import { CohortFilterBar } from './cohort-filter-bar';
import { toAttainmentRow } from './cohort-rows';
import { CohortPublicationSummary } from './cohort-publication-summary';
import { CohortOverviewProvider } from './cohort-overview-context';
import { CohortSummaryTable } from './cohort-summary-table';
import { CohortTrendsPanel } from './cohort-trends-panel';

const CohortQuery = createQueryState({ formatError: cohortErrorMessage });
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

  const {
    programsQuery,
    publicationsQuery,
    analyticsQuery,
    activeProgramId,
    activeTab,
    handleTabChange,
    threshold,
    contextValue,
  } = useCohortOverviewState({ programs: providedPrograms, ...hookProps });

  return (
    <CohortOverviewProvider value={contextValue}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/80 pb-4">
          <div className="space-y-0.5">
            <h2 className="text-section-title text-foreground">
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
                        <Skeleton className="h-24 lg:col-span-12" />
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
                        <CohortPublicationSummary analytics={data} />

                        <section
                          aria-labelledby="po-attainment-title"
                          className="space-y-3"
                        >
                          <div>
                            <h3
                              id="po-attainment-title"
                              className="text-section-title"
                            >
                              Cohort mean per outcome
                            </h3>
                            <p className="text-xs text-muted-foreground">
                              Open an outcome for its spread and exclusions.
                              Full figures are in the summary table below.
                            </p>
                          </div>
                          <AttainmentChart
                            label="Cohort mean per program outcome, 0 to 100"
                            rows={data.outcomes.map(toAttainmentRow)}
                            threshold={threshold}
                            sortable
                            hideTable
                          />
                        </section>

                        <section
                          aria-labelledby="po-bands-title"
                          className="space-y-3"
                        >
                          <div>
                            <h3
                              id="po-bands-title"
                              className="text-section-title"
                            >
                              Students per score band
                            </h3>
                            <p className="text-xs text-muted-foreground">
                              A measured 0.0 counts in the &lt;50 band.
                              Unassessed students are never counted as zero.
                            </p>
                          </div>
                          <BandDistributionChart
                            label="Students per score band for each outcome"
                            rows={data.outcomes.map((o) => ({
                              id: o.code,
                              code: o.code,
                              label: o.label,
                              counts: o.distribution,
                            }))}
                          />
                        </section>

                        <CohortSummaryTable
                          publicationId={data.publication_id}
                          poSetVersion={data.po_set_version}
                          outcomes={data.outcomes}
                        />

                        <CohortComparison analytics={data} />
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
