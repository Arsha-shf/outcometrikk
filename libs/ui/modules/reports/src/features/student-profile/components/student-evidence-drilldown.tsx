'use client';

import { memo } from 'react';
import { Badge } from '@outcometrik/ui';
import { roundHalfUpOneDecimal } from '../profile';
import type {
  AssessmentEvidenceContribution,
  LoEvidenceContribution,
  OutcomeScoreStatus,
  StudentPOProfileItem,
  StudentPublication,
} from '../types';

export function statusBadgeVariant(
  status: OutcomeScoreStatus,
): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'OK') return 'default';
  if (status === 'INCOMPLETE') return 'destructive';
  if (status === 'ALL_EXEMPT') return 'secondary';
  return 'outline';
}

export function formatNumericOrDash(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || raw.trim() === '') return '—';
  return roundHalfUpOneDecimal(raw);
}

const AssessmentBreakdownList = memo(function AssessmentBreakdownList({
  assessments,
}: {
  assessments: AssessmentEvidenceContribution[];
}) {
  if (assessments.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No assessment contributions recorded for this learning outcome.
      </p>
    );
  }
  return (
    <ul className="mt-2 flex flex-col gap-1.5 border-l-2 border-border pl-3 text-xs">
      {assessments.map((asmt, idx) => (
        <li
          key={`${asmt.assessment_code}-${idx}`}
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <div>
            <span className="font-medium">{asmt.assessment_code}</span>
            <span className="ml-2 text-muted-foreground">
              Weight: {asmt.weight}
            </span>
            {asmt.grade_version !== null && (
              <span className="ml-2 text-muted-foreground">
                Grade v{asmt.grade_version}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {asmt.points_earned !== null && asmt.points_possible !== null ? (
              <span>
                Raw: {asmt.points_earned}/{asmt.points_possible}
              </span>
            ) : (
              <span>State: {asmt.grade_state}</span>
            )}
            {asmt.normalized_score !== null && (
              <Badge variant="outline">
                Normalized: {formatNumericOrDash(asmt.normalized_score)} / 100
              </Badge>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
});

const LoBreakdownList = memo(function LoBreakdownList({
  learningOutcomes,
}: {
  learningOutcomes: LoEvidenceContribution[];
}) {
  if (learningOutcomes.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No learning outcome breakdown recorded in this snapshot.
      </p>
    );
  }
  return (
    <div className="mt-2 flex flex-col gap-2 border-l-2 border-border pl-3">
      {learningOutcomes.map((lo, idx) => (
        <div
          key={`${lo.lo_code}-${lo.learning_outcome_id ?? idx}`}
          className="rounded-md border bg-background p-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium">
              {lo.lo_code}
              <span className="ml-2 font-normal text-muted-foreground">
                LO→PO weight: {lo.weight}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span>Score: {formatNumericOrDash(lo.value)}</span>
              {lo.numerator && lo.denominator && (
                <span className="text-muted-foreground">
                  ({lo.numerator} / {lo.denominator})
                </span>
              )}
            </div>
          </div>
          <AssessmentBreakdownList assessments={lo.assessment_contributions} />
        </div>
      ))}
    </div>
  );
});

export const EvidenceDrillDown = memo(function EvidenceDrillDown({
  item,
  publication,
}: {
  item: StudentPOProfileItem;
  publication: StudentPublication;
}) {
  const hasCourses = item.courses.length > 0;
  const hasLos = item.learningOutcomes.length > 0;

  return (
    <div className="flex flex-col gap-4 rounded-md bg-muted/30 p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold">
            {item.code}
            {item.label ? ` — ${item.label}` : ''} evidence trace
          </h4>
          {item.description && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {item.description}
            </p>
          )}
        </div>
        <Badge variant={statusBadgeVariant(item.status)}>
          {item.statusLabel}
        </Badge>
      </div>

      <dl className="grid gap-3 rounded-md border bg-background p-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">Formula</dt>
          <dd className="mt-0.5 font-mono font-medium">{item.formula}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Numerator / Denominator</dt>
          <dd className="mt-0.5 font-mono font-medium">
            {item.numerator !== null && item.denominator !== null
              ? `${item.numerator} / ${item.denominator}`
              : '— (no positive denominator)'}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            Display score &amp; coverage
          </dt>
          <dd className="mt-0.5 font-medium">
            {item.displayValue} / 100 · Coverage {item.coverageDisplay}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Source revisions</dt>
          <dd className="mt-0.5 font-medium">
            {[
              `PO set v${publication.po_set_version}`,
              `Publication v${publication.series_version}`,
              ...item.sourceRevisions,
            ].join(' · ')}
          </dd>
        </div>
      </dl>

      {hasCourses && (
        <div className="flex flex-col gap-2">
          <h5 className="text-xs font-semibold tracking-wide text-muted-foreground">
            Course contributions (1–5 relevance weights) → Learning Outcomes →
            Assessments
          </h5>
          <div className="flex flex-col gap-3">
            {item.courses.map((course, idx) => (
              <div
                key={`${course.course_code}-${course.offering_id}-${idx}`}
                className="rounded-md border bg-background p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold">{course.course_code}</span>
                    {course.term && (
                      <span className="ml-2 text-muted-foreground">
                        {course.term}
                      </span>
                    )}
                    <span className="ml-2 text-muted-foreground">
                      Course→PO weight: {course.weight}
                    </span>
                    {course.syllabus_version !== null && (
                      <span className="ml-2 text-muted-foreground">
                        Syllabus v{course.syllabus_version}
                      </span>
                    )}
                    {course.attempt_number !== null && (
                      <span className="ml-2 text-muted-foreground">
                        Attempt #{course.attempt_number}
                      </span>
                    )}
                  </div>
                  <Badge variant="outline">
                    Course PO:{' '}
                    {formatNumericOrDash(
                      course.value ?? course.course_po_value,
                    )}
                  </Badge>
                </div>
                <LoBreakdownList learningOutcomes={course.lo_contributions} />
              </div>
            ))}
          </div>
        </div>
      )}

      {!hasCourses && hasLos && (
        <div className="flex flex-col gap-2">
          <h5 className="text-xs font-semibold tracking-wide text-muted-foreground">
            Learning Outcomes (1–5 weights) → Assessments → Normalized grades
          </h5>
          <LoBreakdownList learningOutcomes={item.learningOutcomes} />
        </div>
      )}

      {!hasCourses && !hasLos && (
        <p className="text-xs text-muted-foreground">
          No contributing courses or assessments were mapped to {item.code} in
          this published snapshot. Unassessed outcomes are shown as
          &ldquo;—&rdquo; rather than 0.
        </p>
      )}

      {item.missing.length > 0 && (
        <p className="text-xs text-destructive">
          Missing inputs: {item.missing.join(', ')}
        </p>
      )}

      {item.exemptions.length > 0 && (
        <div className="text-xs text-muted-foreground">
          <span className="font-medium">
            Exemptions excluded from denominator:
          </span>{' '}
          {item.exemptions.map((ex) => `${ex.label} (${ex.reason})`).join(', ')}
        </div>
      )}
    </div>
  );
});
