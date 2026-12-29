'use client';

import { useId, useState } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  GradeDistributionChart,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import type { ApprovedAssessment, GradeRecord } from '../../gradebook/api';
import { gradeDistribution } from './course-data';

export function GradeDistribution({
  assessments,
  grades,
  activeIds,
}: {
  assessments: ApprovedAssessment[];
  grades: GradeRecord[];
  activeIds: Set<string>;
}) {
  const id = useId();
  const [selected, setSelected] = useState('');
  const assessment =
    assessments.find((a) => a.id === selected) ?? assessments[0];
  if (!assessment) return null;
  const { counts, excluded } = gradeDistribution(assessment, grades, activeIds);
  return (
    <Card className="gap-0 overflow-hidden" aria-labelledby={`${id}-h`}>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-muted/25 py-4">
        <CardTitle id={`${id}-h`} className="text-base">
          Grade distribution
        </CardTitle>
        <div className="flex items-center gap-2 text-sm">
          <label htmlFor={id}>Assessment</label>
          <NativeSelect
            id={id}
            size="sm"
            value={assessment.id}
            onChange={(event) => setSelected(event.target.value)}
          >
            {assessments.map((a) => (
              <NativeSelectOption key={a.id} value={a.id}>
                {a.title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </CardHeader>
      <CardContent className="pt-5">
        <GradeDistributionChart
          label={`Grades for ${assessment.title}, as percent of ${assessment.points_possible} points`}
          counts={counts}
          excluded={excluded}
        />
      </CardContent>
    </Card>
  );
}
