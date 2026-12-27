import { memo } from 'react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  StatusDot,
} from '@outcometrik/ui';
import { StaleTag } from '../../status-tags';
import { formatCoveragePercent, shortRef } from '../api';
import type { CohortAnalyticsResponse } from '../types';
import { formatExclusionParts } from './cohort-formatters';

/** What this snapshot rests on: freshness, who is counted, and its provenance. */
export const CohortPublicationSummary = memo(function CohortPublicationSummary({
  analytics,
}: {
  analytics: CohortAnalyticsResponse;
}) {
  const stale = analytics.publication_status === 'stale';
  const excluded = formatExclusionParts(analytics.exclusions);
  return (
    <section
      aria-label="Publication summary and traceability metadata"
      className="space-y-3"
    >
      {stale && (
        <Alert variant="destructive">
          <AlertTitle>Stale publication snapshot</AlertTitle>
          <AlertDescription>
            Grades or mappings changed after this was published. The figures
            below stay as published; recalculate and publish a new snapshot.
          </AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {stale ? (
          <StaleTag />
        ) : (
          <StatusDot variant="success" label="Published" />
        )}
        <span>
          Series v{analytics.series_version}, PO-Set v{analytics.po_set_version}
        </span>
        <span className="tabular-nums">
          {analytics.sample_size} / {analytics.population_size} students
          measured, {formatCoveragePercent(analytics.coverage)} coverage
        </span>
      </div>
      {excluded.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Excluded student results: {excluded.join(', ')}
        </p>
      )}
      <details className="text-xs text-muted-foreground">
        <summary className="w-fit cursor-pointer rounded-sm underline underline-offset-4">
          Where these numbers come from
        </summary>
        <ul className="mt-2 space-y-0.5 font-mono">
          <li>Publication {shortRef(analytics.publication_id)}</li>
          <li>Run {shortRef(analytics.run_id)}</li>
          <li>Policy {analytics.policy_version}</li>
          <li className="break-all">ID {analytics.publication_id}</li>
        </ul>
      </details>
    </section>
  );
});
