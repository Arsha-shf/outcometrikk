'use client';

import { useId, useState } from 'react';
import {
  AttainmentChart,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import type { CohortTrendPoint } from '../../types';
import { useCohortOverviewContext } from '../cohort-overview-context';
import { comparisonRows, snapshotName } from './trend-rows';

function SnapshotSelect({
  label,
  value,
  points,
  onChange,
}: {
  label: string;
  value: string;
  points: CohortTrendPoint[];
  onChange: (id: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2 text-sm">
      <label htmlFor={id}>{label}</label>
      <NativeSelect
        id={id}
        size="sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {points.map((point) => (
          <NativeSelectOption
            key={point.publication_id}
            value={point.publication_id}
          >
            {snapshotName(point)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

/** Two published snapshots side by side on one scale. */
export function SnapshotComparison({ points }: { points: CohortTrendPoint[] }) {
  const { threshold } = useCohortOverviewContext();
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const current =
    points.find((p) => p.publication_id === toId) ?? points[points.length - 1];
  const baseline =
    points.find((p) => p.publication_id === fromId) ??
    points[points.length - 2];

  return (
    <section aria-labelledby="compare-title" className="space-y-3">
      <h4 id="compare-title" className="text-section-title">
        What changed between snapshots
      </h4>
      {!current || !baseline ? (
        <p className="text-sm text-muted-foreground">
          Comparing needs two published snapshots on the same PO set.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <SnapshotSelect
              label="From"
              value={baseline.publication_id}
              points={points}
              onChange={setFromId}
            />
            <SnapshotSelect
              label="To"
              value={current.publication_id}
              points={points}
              onChange={setToId}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            The bar is the “To” snapshot. The outlined marker is “From”.
          </p>
          <AttainmentChart
            label="Change in cohort mean between two snapshots"
            rows={comparisonRows(baseline, current)}
            threshold={threshold}
          />
        </>
      )}
    </section>
  );
}
