'use client';

import { useQuery } from '@tanstack/react-query';
import { ApiError, request } from '@outcometrik/api';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  OutcomeBarChart,
  Skeleton,
} from '@outcometrik/ui';
import { AcademicQuery } from '../../academic-query';

export interface Score {
  id: string;
  level: 'lo' | 'course_po' | 'cumulative_po';
  student: number;
  outcome_code: string;
  value: string | null;
  status: string;
}

/** Runs (or replays) the offering calculation and reads its scores. */
function useCourseScores(offeringId: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: ['academic', 'course-scores', offeringId],
    queryFn: async ({ signal }) => {
      const run = (await request('/api/v1/calculation-runs/offering/', {
        method: 'POST',
        body: { offering: offeringId },
        signal,
      })) as { id: string };
      const scores: unknown = await request(
        `/api/v1/calculation-runs/${encodeURIComponent(run.id)}/scores/`,
        { signal, cache: 'no-store' },
      );
      if (!Array.isArray(scores)) throw new ApiError('unexpected', 200);
      return scores as Score[];
    },
    gcTime: 0,
    retry: false,
  });
}

/** Mean per outcome over the students who have a score. */
export function averageByOutcome(scores: Score[]) {
  const groups = new Map<string, number[]>();
  for (const s of scores) {
    const values = groups.get(s.outcome_code) ?? [];
    if (s.value !== null) values.push(Number(s.value));
    groups.set(s.outcome_code, values);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([code, values]) => ({
      code,
      count: values.length,
      mean: values.length
        ? values.reduce((sum, v) => sum + v, 0) / values.length
        : null,
    }));
}

function Bars({ title, scores }: { title: string; scores: Score[] }) {
  const rows = averageByOutcome(scores);
  return (
    <Card className="gap-0 overflow-hidden">
      <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-5">
        {rows.length === 0 && <p className="text-sm">No scores yet.</p>}
        {rows.length > 0 && (
          <OutcomeBarChart
            label={`${title}: class average, 0 to 100`}
            rows={rows.map((r) => ({
              id: r.code,
              code: r.code,
              value: r.mean,
              detail: `${r.count} students scored`,
            }))}
          />
        )}
      </CardContent>
    </Card>
  );
}

export function CourseScores({
  offeringId,
  studentId,
  poOnly,
  ready = true,
  replacedPoSet = null,
}: {
  offeringId: string;
  /** False while it is still unknown whether this course can be calculated. */
  ready?: boolean;
  /** Version of the retired PO set this course is mapped to, if any. */
  replacedPoSet?: number | null;
  studentId?: number;
  poOnly?: boolean;
}) {
  const query = useCourseScores(offeringId, ready && replacedPoSet === null);
  if (ready && replacedPoSet !== null)
    return (
      <Alert role="status">
        <AlertTitle>No new scores for this course</AlertTitle>
        <AlertDescription>
          It is mapped to PO-Set v{replacedPoSet}, which has since been
          replaced. Its published results are unchanged.
        </AlertDescription>
      </Alert>
    );
  return (
    <AcademicQuery query={query}>
      <AcademicQuery.Loading>
        <Skeleton className="h-[34rem] w-full" />
      </AcademicQuery.Loading>
      <AcademicQuery.Error title="Provisional scores could not be calculated">
        {(_error, message) => (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Provisional scores could not be calculated</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{message}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void query.refetch()}
              >
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </AcademicQuery.Error>
      <AcademicQuery.Ready>
        {() => {
          const rows = (query.data ?? []).filter(
            (s) => studentId === undefined || s.student === studentId,
          );
          return (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Provisional. Not published to students.
              </p>
              {!poOnly && (
                <Bars
                  title="Learning outcomes"
                  scores={rows.filter((s) => s.level === 'lo')}
                />
              )}
              <Bars
                title="Program outcomes"
                scores={rows.filter((s) => s.level === 'course_po')}
              />
            </div>
          );
        }}
      </AcademicQuery.Ready>
    </AcademicQuery>
  );
}
