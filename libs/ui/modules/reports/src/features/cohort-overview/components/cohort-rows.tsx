import { toScore, type AttainmentRow } from '@outcometrik/ui';
import { formatCoveragePercent } from '../api';
import type { CohortOutcomeMetric } from '../types';
import { formatExclusionParts, formatMinMax } from './cohort-formatters';

/** One cohort outcome in the shared chart, with its spread as the evidence. */
export function toAttainmentRow(outcome: CohortOutcomeMetric): AttainmentRow {
  const assessed = outcome.n > 0;
  const excluded = formatExclusionParts(outcome.exclusions);
  return {
    id: outcome.code,
    code: outcome.code,
    label: outcome.label,
    value: assessed ? toScore(outcome.mean) : null,
    display: outcome.mean ?? '',
    coverage: `${outcome.n} of ${outcome.population_size} students (${formatCoveragePercent(outcome.coverage)})`,
    detail: (
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 tabular-nums">
        <dt className="text-muted-foreground">Median</dt>
        <dd>{assessed ? (outcome.median ?? '—') : '— Not assessed'}</dd>
        <dt className="text-muted-foreground">Lowest to highest</dt>
        <dd>{formatMinMax(outcome)}</dd>
        <dt className="text-muted-foreground">Left out of the mean</dt>
        <dd>{excluded.length > 0 ? excluded.join(', ') : 'Nobody'}</dd>
      </dl>
    ),
  };
}
