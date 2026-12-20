import { ApiError, request } from '@outcometrik/api';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** offering id -> whether the student's enrollment counts toward outcomes. */
export async function getStudentEligibility(
  signal?: AbortSignal,
): Promise<Record<string, boolean>> {
  const data: unknown = await request('/api/v1/enrollments/?page_size=200', {
    signal,
    cache: 'no-store',
  });
  const rows = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.results)
      ? data.results
      : null;
  if (!rows) throw new ApiError('unexpected', 200);
  const result: Record<string, boolean> = {};
  for (const row of rows) {
    if (
      isRecord(row) &&
      typeof row.offering === 'string' &&
      typeof row.eligible_for_outcomes === 'boolean'
    ) {
      result[row.offering] = row.eligible_for_outcomes;
    }
  }
  return result;
}
