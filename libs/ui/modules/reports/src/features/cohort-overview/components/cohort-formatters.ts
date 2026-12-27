import { shortRef } from '../api';
import type {
  CohortExclusions,
  CohortOutcomeMetric,
  CoordinatorPublication,
} from '../types';

export function formatExclusionParts(exclusions: CohortExclusions): string[] {
  const parts: string[] = [];
  if (exclusions.NOT_ASSESSED > 0) {
    parts.push(`Not assessed: ${exclusions.NOT_ASSESSED}`);
  }
  if (exclusions.INCOMPLETE > 0) {
    parts.push(`Incomplete: ${exclusions.INCOMPLETE}`);
  }
  if (exclusions.ALL_EXEMPT > 0) {
    parts.push(`Exempt: ${exclusions.ALL_EXEMPT}`);
  }
  if (exclusions.UNMAPPED > 0) {
    parts.push(`Unmapped: ${exclusions.UNMAPPED}`);
  }
  return parts;
}

export function totalExclusionsCount(exclusions: CohortExclusions): number {
  return (
    exclusions.NOT_ASSESSED +
    exclusions.INCOMPLETE +
    exclusions.ALL_EXEMPT +
    exclusions.UNMAPPED
  );
}

export function formatPublicationLabel(pub: CoordinatorPublication): string {
  const datePart = pub.published_at ? pub.published_at.slice(0, 10) : 'Draft';
  const statusPart = pub.stale ? 'Stale' : 'Published';
  const scope = pub.offering === null ? 'Program' : 'Course';
  return `${scope}, ${pub.audience} · Series v${pub.series_version} · PO-Set v${pub.po_set_version} · ${datePart} (${statusPart}) · ${shortRef(pub.id)}`;
}

export function formatMinMax(outcome: CohortOutcomeMetric): string {
  if (outcome.n === 0 || outcome.min === null || outcome.max === null) {
    return '—';
  }
  return `${outcome.min}–${outcome.max}`;
}

export function isMeasuredZero(outcome: CohortOutcomeMetric): boolean {
  if (outcome.n === 0 || outcome.mean === null) return false;
  const parsed = Number(outcome.mean);
  return Number.isFinite(parsed) && parsed === 0;
}
