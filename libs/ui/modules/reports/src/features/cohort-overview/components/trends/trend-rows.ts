import { toScore, type AttainmentRow } from '@outcometrik/ui';
import { formatCoveragePercent } from '../../api';
import type { CohortTrendOutcome, CohortTrendPoint } from '../../types';

export function snapshotName(point: CohortTrendPoint) {
  // The API labels terms "2026-spring".
  const [year, season] = point.term?.label.split('-') ?? [];
  return point.term
    ? `${season ? `${season[0].toUpperCase()}${season.slice(1)} ${year}` : point.term.label}, v${point.series_version}`
    : `Series v${point.series_version}`;
}

function measured(outcome: CohortTrendOutcome | undefined) {
  const value = outcome && outcome.n > 0 ? toScore(outcome.mean) : null;
  return { value, display: value === null ? '—' : (outcome?.mean ?? '—') };
}

function coverageOf(outcome: CohortTrendOutcome | undefined) {
  return outcome
    ? `${outcome.n} of ${outcome.population_size} students (${formatCoveragePercent(outcome.coverage)})`
    : undefined;
}

/** Every outcome in `current`, with its figure from `baseline` for reference. */
export function comparisonRows(
  baseline: CohortTrendPoint,
  current: CohortTrendPoint,
): AttainmentRow[] {
  return current.outcomes.map((outcome) => {
    const before = baseline.outcomes.find((o) => o.code === outcome.code);
    return {
      id: outcome.code,
      code: outcome.code,
      label: outcome.label,
      ...measured(outcome),
      coverage: coverageOf(outcome),
      previous: { ...measured(before), label: snapshotName(baseline) },
    };
  });
}

/** One outcome across every snapshot, oldest first. Gaps stay gaps. */
export function historyRows(
  points: CohortTrendPoint[],
  code: string,
): AttainmentRow[] {
  return points.map((point) => {
    const outcome = point.outcomes.find((o) => o.code === code);
    return {
      id: point.publication_id,
      code: snapshotName(point),
      ...measured(outcome),
      coverage: coverageOf(outcome),
    };
  });
}
