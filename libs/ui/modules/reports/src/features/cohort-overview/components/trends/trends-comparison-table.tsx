'use client';

import { memo } from 'react';
import { StatusDot, RecordDataTable } from '@outcometrik/ui';
import { StaleTag } from '../../../status-tags';
import { formatCoveragePercent, shortRef } from '../../api';
import type { CohortTrendPoint } from '../../types';

interface TrendsComparisonTableProps {
  poSetVersion: number;
  points: CohortTrendPoint[];
}

export const TrendsComparisonTable = memo(function TrendsComparisonTable({
  poSetVersion,
  points,
}: TrendsComparisonTableProps) {
  return (
    <RecordDataTable
      rows={points}
      itemLabel="snapshots"
      getRowId={(point) => point.publication_id}
      getSearchText={(point) =>
        [
          point.term?.label,
          point.publication_id,
          point.publication_status,
          ...point.outcomes.map((o) => o.code),
        ].join(' ')
      }
      filters={[
        {
          key: 'status',
          label: 'Status',
          value: (point) =>
            point.publication_status === 'stale' ? 'Stale' : 'Published',
        },
      ]}
      columns={[
        {
          key: 'snapshot',
          header: 'Snapshot',
          value: (point) => point.term?.label ?? point.publication_id,
          rowHeader: true,
          cell: (point) => (
            <>
              {point.term?.label ?? shortRef(point.publication_id)}
              <span className="tabular-mono block text-xs font-normal text-muted-foreground">
                Pub {shortRef(point.publication_id)} · Series v
                {point.series_version}
              </span>
            </>
          ),
        },
        {
          key: 'po-set',
          header: 'PO set',
          value: (point) => point.po_set_version,
          cell: (point) => <>v{point.po_set_version}</>,
        },
        {
          key: 'status',
          header: 'Status',
          value: (point) => point.publication_status,
          cell: (point) =>
            point.publication_status === 'stale' ? (
              <StaleTag label="Stale" />
            ) : (
              <StatusDot variant="success" label="Published" />
            ),
        },
        {
          key: 'sample',
          header: 'Sample (n / population)',
          value: (point) => point.sample_size,
          numeric: true,
          cell: (point) => (
            <>
              {point.sample_size} / {point.population_size}
            </>
          ),
        },
        {
          key: 'coverage',
          header: 'Coverage',
          value: (point) => Number(point.coverage),
          numeric: true,
          cell: (point) => formatCoveragePercent(point.coverage),
        },
        {
          key: 'means',
          header: 'PO means',
          cell: (point) =>
            point.outcomes
              .map(
                (o) =>
                  `${o.code}: ${o.n > 0 && o.mean !== null ? o.mean : '—'} (n=${o.n})`,
              )
              .join(' · '),
        },
      ]}
      caption={`Trend comparison across compatible publications for PO-Set v${poSetVersion}.`}
    />
  );
});
