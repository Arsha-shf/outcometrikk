'use client';

import { Suspense, lazy, useState } from 'react';
import { Button, Skeleton, createQueryState } from '@outcometrik/ui';
import { cohortErrorMessage } from '../api';
import type { CohortTrendsResponse } from '../types';
import { TrendsComparisonTable } from './trends/trends-comparison-table';
import { TrendsSnapshotPicker } from './trends/trends-snapshot-picker';
import { TrendsStoreProvider } from './trends/trends-store-context';
import { useTrendsSelection } from './trends/use-trends-selection';

const CohortQuery = createQueryState({ formatError: cohortErrorMessage });
const TrendsOutcomeChart = lazy(() =>
  import('./trends/trends-outcome-chart').then((module) => ({
    default: module.TrendsOutcomeChart,
  })),
);

interface CohortTrendsPanelProps {
  panelId: string;
  tabId: string;
}

function CohortTrendsBody({ panelId, tabId }: CohortTrendsPanelProps) {
  const { trendsQuery } = useTrendsSelection();
  const [showTrendsChart, setShowTrendsChart] = useState(false);

  return (
    <section
      id={panelId}
      role="tabpanel"
      aria-labelledby={tabId}
      aria-label="Compatible PO-set trend comparison"
      className="space-y-5"
    >
      <TrendsSnapshotPicker />

      <CohortQuery query={trendsQuery}>
        <CohortQuery.Loading>
          <div className="space-y-3" role="status">
            <p className="text-sm text-muted-foreground">
              Loading compatible PO-set trends…
            </p>
            <Skeleton className="h-52 w-full" />
          </div>
        </CohortQuery.Loading>

        <CohortQuery.Error title="Trend comparison unavailable" />

        <CohortQuery.Ready>
          {(trendsData: CohortTrendsResponse) => (
            <div className="space-y-4">
              {showTrendsChart ? (
                <Suspense fallback={<Skeleton className="h-56 w-full" />}>
                  <TrendsOutcomeChart
                    poSetVersion={trendsData.po_set_version}
                    points={trendsData.points}
                  />
                </Suspense>
              ) : (
                <div className="flex min-h-56 items-center justify-center rounded-[var(--radius-card,10px)] border border-dashed border-border bg-card p-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowTrendsChart(true)}
                  >
                    Load interactive trend chart
                  </Button>
                </div>
              )}
              <TrendsComparisonTable
                poSetVersion={trendsData.po_set_version}
                points={trendsData.points}
              />
            </div>
          )}
        </CohortQuery.Ready>
      </CohortQuery>
    </section>
  );
}

/**
 * Thin Chronological Trends orchestrator backed by a per-mount Zustand
 * context store (`TrendsStoreProvider`) for fine-grained subscriptions and
 * zero prop drilling.
 */
export function CohortTrendsPanel(props: CohortTrendsPanelProps) {
  return (
    <TrendsStoreProvider>
      <CohortTrendsBody {...props} />
    </TrendsStoreProvider>
  );
}
