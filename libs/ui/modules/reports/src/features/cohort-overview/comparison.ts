import { sameSeries } from './publication-series';
import type { CohortOutcomeMetric, CoordinatorPublication } from './types';

/** Snapshots that can be compared like for like: same scope, audience and PO set. */
export function comparablePublications(
  publications: CoordinatorPublication[],
  currentId: string,
) {
  const current = publications.find((p) => p.id === currentId);
  if (!current) return [];
  return publications.filter(
    (p) =>
      p.id !== current.id &&
      p.po_set_version === current.po_set_version &&
      sameSeries(p, current),
  );
}

const measured = (o?: CohortOutcomeMetric) =>
  o && o.n > 0 && o.mean !== null ? Number(o.mean) : null;

/** A change exists only when both sides were measured; missing is never zero. */
export function compareOutcomes(
  current: CohortOutcomeMetric[],
  baseline: CohortOutcomeMetric[],
) {
  return current.map((outcome) => {
    const previous = baseline.find((b) => b.code === outcome.code);
    const now = measured(outcome);
    const before = measured(previous);
    return {
      code: outcome.code,
      label: outcome.label,
      now,
      before,
      change:
        now === null || before === null
          ? null
          : Math.round((now - before) * 10) / 10,
    };
  });
}
