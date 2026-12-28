'use client';

import { useMemo } from 'react';
import { Badge, BandDonut, Card } from '@outcometrik/ui';
import type { InstructorOffering } from '../workspace/api';
import {
  isActiveEnrollmentStatus,
  sumGradeDistributions,
} from '../workspace/course/course-data';
import type { ApprovedAssessment, GradeBatch, GradeRecord } from './api';

const HEADING = 'text-sm font-semibold';

/** Saved grades for the assessments on screen: spread, progress and release state. */
export function GradebookSummary({
  assessments,
  grades,
  roster,
  needsGradeCount,
  batch,
  batchCount,
}: {
  assessments: ApprovedAssessment[];
  grades: GradeRecord[];
  roster: InstructorOffering['roster'];
  needsGradeCount: number;
  batch: GradeBatch | undefined;
  batchCount: number;
}) {
  const { counts, excluded, entered, total } = useMemo(
    () =>
      sumGradeDistributions(
        assessments,
        grades,
        new Set(
          roster
            .filter((student) => isActiveEnrollmentStatus(student.status))
            .map((student) => student.enrollment_id),
        ),
      ),
    [assessments, grades, roster],
  );
  const percent = total > 0 ? (entered / total) * 100 : 0;

  return (
    <Card className="grid gap-0 divide-y p-0 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
      <section className="space-y-2 p-4">
        <h2 className={HEADING}>
          Grade distribution
          <span className="font-normal text-muted-foreground">
            {assessments.length === 1
              ? `, ${assessments[0].title}`
              : `, ${assessments.length} assessments`}
          </span>
        </h2>
        <BandDonut
          label="Saved grades per score band"
          counts={counts}
          excluded={excluded}
        />
      </section>

      <section className="space-y-2 p-4">
        <h2 className={HEADING}>Grade entry</h2>
        <p className="text-sm text-muted-foreground">
          <span className="text-2xl font-semibold tabular-nums text-foreground">
            {entered}
          </span>{' '}
          of {total} grades entered
        </p>
        <div
          aria-hidden="true"
          className="h-2 overflow-hidden rounded-full bg-[var(--chart-track)]"
        >
          <div
            className="h-full rounded-full bg-[var(--chart-value)]"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {needsGradeCount === 0
            ? 'Nothing left to enter.'
            : `${needsGradeCount} enrolled ${needsGradeCount === 1 ? 'student still needs' : 'students still need'} a grade.`}
        </p>
      </section>

      <section className="space-y-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className={HEADING}>Active batch</h2>
          {batch && (
            <Badge variant={batch.released_at ? 'success' : 'outline'}>
              {batch.released_at ? 'Released' : 'Draft'}
            </Badge>
          )}
        </div>
        <p className="text-sm">{batch?.name ?? 'None'}</p>
        <p className="text-xs text-muted-foreground">
          {batchCount} {batchCount === 1 ? 'batch' : 'batches'} in this offering
        </p>
      </section>
    </Card>
  );
}
