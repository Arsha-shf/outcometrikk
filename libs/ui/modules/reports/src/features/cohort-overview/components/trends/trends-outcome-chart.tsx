'use client';

import { useId } from 'react';
import {
  AttainmentChart,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import type { CohortTrendPoint } from '../../types';
import { useCohortOverviewContext } from '../cohort-overview-context';
import { historyRows } from './trend-rows';
import { useTrendsStore } from './trends-store-context';

/** One outcome across every compatible snapshot. */
export function TrendsOutcomeChart({ points }: { points: CohortTrendPoint[] }) {
  const selectId = useId();
  const { threshold } = useCohortOverviewContext();
  const selected = useTrendsStore((s) => s.selectedTrendPoCode);
  const select = useTrendsStore((s) => s.setSelectedPoCode);
  const outcomes = points[0]?.outcomes ?? [];
  const code = outcomes.some((o) => o.code === selected)
    ? selected
    : outcomes[0]?.code;
  if (!code) return null;

  return (
    <section aria-labelledby="history-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id="history-title" className="text-section-title">
          {code} over time
        </h4>
        <div className="flex items-center gap-2 text-sm">
          <label htmlFor={selectId}>Outcome</label>
          <NativeSelect
            id={selectId}
            size="sm"
            value={code}
            onChange={(event) => select(event.target.value)}
          >
            {outcomes.map((o) => (
              <NativeSelectOption key={o.code} value={o.code}>
                {o.code} · {o.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>
      <AttainmentChart
        label={`${code} cohort mean by snapshot`}
        rows={historyRows(points, code)}
        threshold={threshold}
      />
    </section>
  );
}
