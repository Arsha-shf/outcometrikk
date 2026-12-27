/** The one 0–100 scale every percentage and grade chart uses. */
export const SCALE_TICKS = [0, 25, 50, 75, 100] as const;

/** Four attainment bands, single-hue ramp; only the lowest one uses the danger hue. */
export const SCORE_BANDS = [
  { key: '<50', label: '<50', fill: 'bg-[var(--status-danger-fg)]' },
  {
    key: '50-69.9',
    label: '50–69.9',
    fill: 'bg-[color-mix(in_oklch,var(--accent-primary)_32%,transparent)]',
  },
  {
    key: '70-84.9',
    label: '70–84.9',
    fill: 'bg-[color-mix(in_oklch,var(--accent-primary)_62%,transparent)]',
  },
  { key: '85-100', label: '85–100', fill: 'bg-[var(--accent-primary)]' },
] as const;

export type ScoreBand = (typeof SCORE_BANDS)[number]['key'];
export type BandCounts = Record<ScoreBand, number>;

export function bandOf(score: number): ScoreBand {
  if (score < 50) return '<50';
  if (score < 70) return '50-69.9';
  if (score < 85) return '70-84.9';
  return '85-100';
}

/** Server strings to numbers. Missing or unreadable stays null, never zero. */
export function toScore(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return null;
  const score = Number(value);
  return Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : null;
}

/** A 0..1 ratio as a percentage with at most one decimal. */
export function formatCoverage(ratio: string | number) {
  const value = Number(ratio);
  if (!Number.isFinite(value) || value < 0) return '—';
  return `${Math.round(value * 1000) / 10}%`;
}

/** Signed one-decimal difference, or null when either side is unassessed. */
export function scoreDelta(current: number | null, previous: number | null) {
  if (current === null || previous === null) return null;
  return Math.round((current - previous) * 10) / 10;
}

export function formatDelta(delta: number) {
  if (delta === 0) return 'No change';
  return `${delta > 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}`;
}
