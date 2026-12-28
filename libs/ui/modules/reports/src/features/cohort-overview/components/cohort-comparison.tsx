'use client';

import { useId, useState } from 'react';
import {
  NativeSelect,
  NativeSelectOption,
  RecordDataTable,
  Skeleton,
  createQueryState,
} from '@outcometrik/ui';
import { cohortErrorMessage } from '../api';
import { comparablePublications, compareOutcomes } from '../comparison';
import { useCohortAnalyticsQuery } from '../hooks/use-cohort-overview';
import type { CohortAnalyticsResponse } from '../types';
import { formatPublicationLabel } from './cohort-formatters';
import { useCohortOverviewContext } from './cohort-overview-context';

const ComparisonQuery = createQueryState({ formatError: cohortErrorMessage });
const score = (value: number | null) =>
  value === null ? 'Not assessed' : value.toFixed(1);

export function CohortComparison({
  analytics,
}: {
  analytics: CohortAnalyticsResponse;
}) {
  const selectId = useId();
  const [chosen, setChosen] = useState('');
  const { publications, activeProgramId, selectedTermId, selectedCourseId } =
    useCohortOverviewContext();
  const options = comparablePublications(
    publications,
    analytics.publication_id,
  );
  const baselineId = options.some((p) => p.id === chosen) ? chosen : '';
  // A term filter belongs to one snapshot, so it cannot be applied to both.
  const enabled = Boolean(baselineId) && !selectedTermId;
  const query = useCohortAnalyticsQuery(
    enabled
      ? {
          programId: activeProgramId,
          publicationId: baselineId,
          courseId: selectedCourseId || undefined,
        }
      : null,
    enabled,
  );

  return (
    <section aria-labelledby={`${selectId}-h`} className="space-y-3">
      <h3 id={`${selectId}-h`} className="text-section-title">
        Compare with another snapshot
      </h3>
      {selectedTermId ? (
        <p className="text-sm text-muted-foreground">
          Clear the term filter to compare snapshots.
        </p>
      ) : options.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No other snapshot shares this scope, audience and PO set yet.
        </p>
      ) : (
        <label htmlFor={selectId} className="flex flex-wrap gap-2 text-sm">
          Compare against
          <NativeSelect
            id={selectId}
            value={baselineId}
            onChange={(e) => setChosen(e.target.value)}
          >
            <NativeSelectOption value="">Choose a snapshot</NativeSelectOption>
            {options.map((p) => (
              <NativeSelectOption key={p.id} value={p.id}>
                {formatPublicationLabel(p)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
      )}
      {enabled && (
        <ComparisonQuery query={query}>
          <ComparisonQuery.Loading>
            <Skeleton className="h-40 w-full" />
          </ComparisonQuery.Loading>
          <ComparisonQuery.Error title="Unable to load the comparison" />
          <ComparisonQuery.Ready>
            {(baseline: CohortAnalyticsResponse) => (
              <RecordDataTable
                rows={compareOutcomes(analytics.outcomes, baseline.outcomes)}
                itemLabel="outcomes"
                caption="Cohort mean on screen against the chosen snapshot"
                getRowId={(r) => r.code}
                getSearchText={(r) => `${r.code} ${r.label}`}
                columns={[
                  {
                    key: 'code',
                    header: 'PO code',
                    rowHeader: true,
                    value: (r) => r.code,
                    cell: (r) => r.code,
                  },
                  {
                    key: 'now',
                    header: 'On screen',
                    numeric: true,
                    value: (r) => r.now,
                    cell: (r) => score(r.now),
                  },
                  {
                    key: 'before',
                    header: 'Compared snapshot',
                    numeric: true,
                    value: (r) => r.before,
                    cell: (r) => score(r.before),
                  },
                  {
                    key: 'change',
                    header: 'Difference',
                    numeric: true,
                    value: (r) => r.change,
                    cell: (r) =>
                      r.change === null
                        ? 'Not comparable'
                        : `${r.change > 0 ? '+' : ''}${r.change.toFixed(1)}`,
                  },
                ]}
              />
            )}
          </ComparisonQuery.Ready>
        </ComparisonQuery>
      )}
    </section>
  );
}
