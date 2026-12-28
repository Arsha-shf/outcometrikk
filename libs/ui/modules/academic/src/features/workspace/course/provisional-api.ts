import { ApiError, request } from '@outcometrik/api';

export type ScoreLevel = 'lo' | 'course_po' | 'cumulative_po';
export type ScoreStatus =
  'OK' | 'INCOMPLETE' | 'UNMAPPED' | 'NOT_ASSESSED' | 'ALL_EXEMPT';

export interface ProvisionalScore {
  level: ScoreLevel;
  student: number;
  outcome_code: string;
  value: string | null;
  display_value: string | null;
  coverage: string | null;
  status: ScoreStatus;
  evidence: {
    missing: string[];
    exemptions: { assessment_code?: string; lo_code?: string }[];
  };
}

const LEVELS = ['lo', 'course_po', 'cumulative_po'];
const STATUSES = ['OK', 'INCOMPLETE', 'UNMAPPED', 'NOT_ASSESSED', 'ALL_EXEMPT'];

const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const nullableString = (v: unknown) => v === null || typeof v === 'string';

export function parseScore(value: unknown): ProvisionalScore {
  if (
    !record(value) ||
    typeof value.level !== 'string' ||
    !LEVELS.includes(value.level) ||
    typeof value.student !== 'number' ||
    typeof value.outcome_code !== 'string' ||
    typeof value.status !== 'string' ||
    !STATUSES.includes(value.status) ||
    !nullableString(value.value) ||
    !nullableString(value.display_value ?? null) ||
    !nullableString(value.coverage ?? null)
  )
    throw new ApiError('unexpected', 200);
  const evidence = record(value.evidence) ? value.evidence : {};
  return {
    level: value.level as ScoreLevel,
    student: value.student,
    outcome_code: value.outcome_code,
    value: value.value as string | null,
    display_value: (value.display_value as string | null) ?? null,
    coverage: (value.coverage as string | null) ?? null,
    status: value.status as ScoreStatus,
    evidence: {
      missing: Array.isArray(evidence.missing)
        ? evidence.missing.filter((m): m is string => typeof m === 'string')
        : [],
      exemptions: Array.isArray(evidence.exemptions)
        ? evidence.exemptions.filter(record).map((e) => ({
            assessment_code:
              typeof e.assessment_code === 'string'
                ? e.assessment_code
                : undefined,
            lo_code: typeof e.lo_code === 'string' ? e.lo_code : undefined,
          }))
        : [],
    },
  };
}

/**
 * Calculates the offering's outcomes from current grades. The run is not a
 * publication: students never see it until a coordinator publishes.
 */
export async function getProvisionalScores(
  offering: string,
  signal?: AbortSignal,
): Promise<ProvisionalScore[]> {
  const run = await request<unknown>('/api/v1/calculation-runs/offering/', {
    method: 'POST',
    body: { offering },
    signal,
  });
  if (!record(run) || typeof run.id !== 'string')
    throw new ApiError('unexpected', 200);
  const rows = await request<unknown>(
    `/api/v1/calculation-runs/${encodeURIComponent(run.id)}/scores/`,
    { signal, cache: 'no-store' },
  );
  if (!Array.isArray(rows)) throw new ApiError('unexpected', 200);
  return rows.map(parseScore);
}
