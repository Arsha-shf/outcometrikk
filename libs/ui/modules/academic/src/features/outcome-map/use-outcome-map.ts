'use client';

import { useQueries, useQuery } from '@tanstack/react-query';
import {
  getProgramOutcomes,
  getProgramOutcomeSets,
  getSyllabi,
  getSyllabusMappingValidation,
  getSyllabusPOContributions,
} from '../syllabus/api';
import type { CourseSource } from './graph';

export interface MapCourse {
  offeringId: string;
  label: string;
}

/** Scores come from the approved syllabus, so prefer it; fall back to the newest draft. */
async function loadCourse(
  course: MapCourse,
  signal: AbortSignal,
): Promise<CourseSource | null> {
  const versions = (await getSyllabi(course.offeringId, signal)).sort(
    (a, b) => b.version - a.version,
  );
  const syllabus =
    versions.find((s) => s.status === 'approved') ??
    versions.find((s) => s.status === 'draft');
  if (!syllabus) return null;
  const [report, contributions] = await Promise.all([
    getSyllabusMappingValidation(syllabus.id, signal),
    syllabus.po_contributions ??
      getSyllabusPOContributions(syllabus.id, signal),
  ]);
  return {
    offeringId: course.offeringId,
    course: course.label,
    syllabus,
    contributions,
    programOutcomes: report.po_statuses.map((po) => ({
      id: po.program_outcome_id,
      code: po.code,
    })),
  };
}

export function useOutcomeMap(courses: MapCourse[], programId?: string) {
  const results = useQueries({
    queries: courses.map((course) => ({
      queryKey: ['academic', 'outcome-map', course.offeringId],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        loadCourse(course, signal),
    })),
  });
  const sources = results.flatMap((r) => (r.data ? [r.data] : []));
  const version = sources[0]?.syllabus.po_set_version;
  // Titles are a nicety: the map still works with codes if they cannot be read.
  const titles = useQuery({
    queryKey: ['academic', 'outcome-map-titles', programId, version],
    enabled: Boolean(programId && version),
    queryFn: async ({ signal }) => {
      const set = (await getProgramOutcomeSets(programId ?? '', signal)).find(
        (s) => s.version === version,
      );
      if (!set) return [];
      return getProgramOutcomes(set.id, signal);
    },
  });
  const labels = new Map((titles.data ?? []).map((po) => [po.id, po.label]));

  return {
    sources: sources.map((s) => ({
      ...s,
      programOutcomes: s.programOutcomes.map((po) => ({
        ...po,
        title: labels.get(po.id),
      })),
    })),
    isPending: results.some((r) => r.isPending),
    isError: results.some((r) => r.isError),
    refetch: () => results.forEach((r) => void r.refetch()),
  };
}
