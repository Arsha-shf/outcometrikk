'use client';

import { useQueries } from '@tanstack/react-query';
import { ApiError, request } from '@outcometrik/api';
import type { Score } from '../workspace/course/scores';
import type { MapNode } from './graph';
import type { MapCourse } from './use-outcome-map';

/** Class averages from the same provisional calculation as the outcomes tab. */
export function useAverages(
  courses: MapCourse[],
  nodes: MapNode[],
  enabled: boolean,
) {
  const results = useQueries({
    queries: courses.map(({ offeringId }) => ({
      queryKey: ['academic', 'outcome-map-scores', offeringId],
      enabled,
      retry: false,
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const run = (await request('/api/v1/calculation-runs/offering/', {
          method: 'POST',
          body: { offering: offeringId },
          signal,
        })) as { id: string };
        const scores: unknown = await request(
          `/api/v1/calculation-runs/${encodeURIComponent(run.id)}/scores/`,
          {
            signal,
            cache: 'no-store',
          },
        );
        if (!Array.isArray(scores)) throw new ApiError('unexpected', 200);
        return { offeringId, scores: scores as Score[] };
      },
    })),
  });
  const averages = new Map<string, string>();
  /** The same figures unformatted, for finding the weakest input. */
  const means = new Map<string, number>();
  if (enabled)
    for (const node of nodes) {
      if (node.kind === 'assessment') continue;
      // A PO average is per course, so only show it when one course is on screen.
      if (node.kind === 'po' && courses.length > 1) continue;
      const data = results.find(
        (r) => node.kind === 'po' || r.data?.offeringId === node.offeringId,
      )?.data;
      if (!data) continue;
      const level = node.kind === 'lo' ? 'lo' : 'course_po';
      const rows = data.scores.filter(
        (s) => s.level === level && s.outcome_code === node.code,
      );
      const values = rows.flatMap((s) =>
        s.value === null ? [] : [Number(s.value)],
      );
      if (values.length)
        means.set(node.id, values.reduce((a, b) => a + b, 0) / values.length);
      averages.set(
        node.id,
        values.length
          ? `${(values.reduce((a, b) => a + b, 0) / values.length).toFixed(1)}% (${values.length} of ${rows.length} students)`
          : 'Not assessed',
      );
    }
  return {
    averages,
    means,
    loading: enabled && results.some((r) => r.isLoading),
    failed: enabled && results.some((r) => r.isError),
  };
}
