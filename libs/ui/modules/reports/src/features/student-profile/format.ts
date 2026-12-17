import type { StudentPublication } from './types';

export function formatPublishedTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
}

/** "2026 Fall" -> "2026–2027 Fall". Other seasons are returned unchanged. */
export function formatAcademicTerm(label: string | null): string | null {
  if (!label) return null;
  const match = /^(\d{4})\s+fall$/i.exec(label.trim());
  if (!match) return label;
  const year = Number.parseInt(match[1], 10);
  return `${year}–${year + 1} Fall`;
}

export function formatScopeLabel(
  pub: Pick<StudentPublication, 'scope_kind' | 'offering_label' | 'program_code'>,
): string {
  return pub.scope_kind === 'offering'
    ? (pub.offering_label ?? 'Course offering')
    : `${pub.program_code ?? 'Program'} cumulative`;
}

export function formatSnapshotLabel(
  pub: Pick<
    StudentPublication,
    | 'scope_kind'
    | 'offering_label'
    | 'program_code'
    | 'term_label'
    | 'series_version'
    | 'stale'
  >,
): string {
  const parts = [
    formatAcademicTerm(pub.term_label) ?? 'No term',
    `Series v${pub.series_version}`,
    formatScopeLabel(pub),
  ];
  if (pub.stale) parts.push('Stale');
  return parts.join(' · ');
}

export function freshnessLabel(pub: Pick<StudentPublication, 'stale'>): string {
  return pub.stale
    ? 'Stale — republication pending'
    : 'Verified immutable snapshot';
}

export function shortHash(hash: string | null): string {
  if (!hash) return '—';
  return hash.length > 12 ? `${hash.slice(0, 12)}…` : hash;
}
