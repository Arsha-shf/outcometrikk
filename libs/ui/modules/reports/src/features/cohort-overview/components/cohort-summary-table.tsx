'use client';

import { memo } from 'react';
import { RecordDataTable } from '@outcometrik/ui';
import { MeasuredZeroTag, NotAssessedText } from '../../status-tags';
import { formatCoveragePercent, shortRef } from '../api';
import type { CohortOutcomeMetric } from '../types';
import {
  formatExclusionParts,
  formatMinMax,
  isMeasuredZero,
} from './cohort-formatters';

interface CohortSummaryTableProps {
  publicationId: string;
  poSetVersion: number;
  outcomes: CohortOutcomeMetric[];
}

export const CohortSummaryTable = memo(function CohortSummaryTable({
  publicationId,
  poSetVersion,
  outcomes,
}: CohortSummaryTableProps) {
  return (
    <section
      aria-labelledby="po-distribution-table-title"
      className="space-y-2"
    >
      <h3
        id="po-distribution-table-title"
        className="text-base font-semibold tracking-tight"
      >
        Cohort PO summary table
      </h3>
      <RecordDataTable
        rows={outcomes}
        itemLabel="outcomes"
        getRowId={(outcome) => outcome.code}
        getSearchText={(outcome) => [outcome.code, outcome.label].join(' ')}
        filters={[
          {
            key: 'assessment',
            label: 'Assessment',
            value: (outcome) => (outcome.n > 0 ? 'Measured' : 'Not assessed'),
          },
        ]}
        columns={[
          {
            key: 'code',
            header: 'PO code',
            value: (outcome) => outcome.code,
            rowHeader: true,
            cell: (outcome) => (
              <>
                <span className="tabular-mono">{outcome.code}</span>
                <span
                  className="block max-w-[240px] truncate text-xs font-normal text-muted-foreground"
                  title={outcome.label}
                >
                  {outcome.label}
                </span>
              </>
            ),
          },
          {
            key: 'mean',
            header: 'Mean (0–100)',
            value: (outcome) =>
              outcome.mean === null ? null : Number(outcome.mean),
            numeric: true,
            cell: (outcome) =>
              outcome.n === 0 || outcome.mean === null ? (
                <NotAssessedText />
              ) : isMeasuredZero(outcome) ? (
                <MeasuredZeroTag value="0.0" />
              ) : (
                outcome.mean
              ),
          },
          {
            key: 'median',
            header: 'Median',
            value: (outcome) =>
              outcome.median === null ? null : Number(outcome.median),
            numeric: true,
            cell: (outcome) =>
              outcome.n > 0 && outcome.median !== null ? outcome.median : '—',
          },
          {
            key: 'range',
            header: 'Min–Max',
            value: (outcome) =>
              outcome.min === null ? null : Number(outcome.min),
            numeric: true,
            cell: (outcome) => formatMinMax(outcome),
          },
          {
            key: 'sample',
            header: 'Sample size (n / population)',
            value: (outcome) => outcome.n,
            numeric: true,
            cell: (outcome) => (
              <>
                {outcome.n} / {outcome.population_size}
              </>
            ),
          },
          {
            key: 'coverage',
            header: 'Coverage (%)',
            value: (outcome) => Number(outcome.coverage),
            numeric: true,
            cell: (outcome) => formatCoveragePercent(outcome.coverage),
          },
          {
            key: 'buckets',
            header: 'Buckets (<50 / 50–69.9 / 70–84.9 / 85–100)',
            cell: (outcome) => (
              <>
                {outcome.distribution['<50']} /{' '}
                {outcome.distribution['50-69.9']} /{' '}
                {outcome.distribution['70-84.9']} /{' '}
                {outcome.distribution['85-100']}
              </>
            ),
          },
          {
            key: 'excluded',
            header: 'Missing / Excluded',
            cell: (outcome) =>
              formatExclusionParts(outcome.exclusions).join(', ') || 'None',
          },
        ]}
        caption={`Published cohort PO attainment (0–100 scale), sample size, coverage, and missing exclusions for Publication ${shortRef(publicationId)} (PO-Set v${poSetVersion}).`}
      />
    </section>
  );
});
