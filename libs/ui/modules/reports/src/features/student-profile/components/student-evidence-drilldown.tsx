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

/** Display-only rounding (ROUND_HALF_UP, 1 decimal). Use for headline scores. */
export function formatNumericOrDash(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || raw.trim() === '') return '—';
  return roundHalfUpOneDecimal(raw);
}

/** Frozen decimal exactly as published. Use for intermediate evidence values. */
export function formatExactDecimal(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || raw.trim() === '') return '—';
  return raw.trim();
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
    <div className="mt-2 flex flex-col gap-1.5 border-l-2 border-border pl-3">
      <p className="text-[11px] font-semibold tracking-wide text-muted-foreground">
        Level 1 · Assessments → LO
        <span className="ml-2 font-mono font-normal">
          normalized = (points_earned ÷ points_possible) × 100
        </span>
      </p>
      <ul className="flex flex-col gap-1.5 text-xs">
        {assessments.map((asmt, idx) => (
          <li
            key={`${asmt.assessment_code}-${idx}`}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <div>
              <span className="font-medium">{asmt.assessment_code}</span>
              <span className="ml-2 text-muted-foreground">
                {`Relative weight: ${asmt.weight}`}
              </span>
              {asmt.grade_version !== null && (
                <span className="ml-2 text-muted-foreground">
                  {`Grade v${asmt.grade_version}`}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {asmt.points_earned !== null && asmt.points_possible !== null ? (
                <span className="font-mono">
                  {`${asmt.points_earned} / ${asmt.points_possible}`}
                </span>
              ) : (
                <span>{`State: ${asmt.grade_state}`}</span>
              )}
              {asmt.normalized_score !== null && (
                <Badge variant="outline">
                  <span className="font-mono">
                    {formatExactDecimal(asmt.normalized_score)}
                  </span>
                  <span>&nbsp;/ 100</span>
                </Badge>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
});

const LoBreakdownList = memo(function LoBreakdownList({
  learningOutcomes,
  formula,
}: {
  learningOutcomes: LoEvidenceContribution[];
  formula: string;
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
      <p className="text-[11px] font-semibold tracking-wide text-muted-foreground">
        Level 2 · Learning Outcomes → PO (weights 1–5)
        <span className="ml-2 font-mono font-normal">{formula}</span>
      </p>
      {learningOutcomes.map((lo, idx) => (
        <div
          key={`${lo.lo_code}-${lo.learning_outcome_id ?? idx}`}
          className="rounded-md border bg-background p-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium">
              {lo.lo_code}
              <span className="ml-2 font-normal text-muted-foreground">
                {`LO→PO weight: ${lo.weight}`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Exact value</span>
              <span className="font-mono font-semibold">
                {formatExactDecimal(lo.value)}
              </span>
              {lo.numerator && lo.denominator && (
                <span className="font-mono text-muted-foreground">
                  {`(${lo.numerator} / ${lo.denominator})`}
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
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">
            {item.code}
            {item.label ? ` — ${item.label}` : ''}
          </h3>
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

      <dl className="grid gap-3 rounded-md border bg-background p-3 text-xs sm:grid-cols-2">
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
          <dt className="text-muted-foreground">Display score &amp; coverage</dt>
          <dd className="mt-0.5 font-medium">
            {`${item.displayValue} / 100 · Coverage ${item.coverageDisplay}`}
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
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">Frozen manifest hash</dt>
          <dd className="mt-0.5">
            <code className="font-mono text-[11px] break-all">
              {publication.input_hash ?? '—'}
            </code>
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">Rounding policy</dt>
          <dd className="mt-0.5 font-mono font-medium">
            {publication.rounding_policy ?? '—'}
          </dd>
          <dd className="mt-0.5 text-muted-foreground">
            Rounding applies only to the displayed headline score.
            Intermediate values below are shown exactly as frozen.
          </dd>
        </div>
      </dl>

      {hasCourses && (
        <div className="flex flex-col gap-2">
          <h4 className="text-xs font-semibold tracking-wide text-muted-foreground">
            Level 3 · Cumulative Courses → PO (relevance weights 1–5)
          </h4>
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
                      {`Course→PO weight: ${course.weight}`}
                    </span>
                    {course.syllabus_version !== null && (
                      <span className="ml-2 text-muted-foreground">
                        {`Syllabus v${course.syllabus_version}`}
                      </span>
                    )}
                    {course.attempt_number !== null && (
                      <span className="ml-2 text-muted-foreground">
                        {`Attempt #${course.attempt_number}`}
                      </span>
                    )}
                  </div>
                  <Badge variant="outline">
                    <span>Course PO&nbsp;</span>
                    <span className="font-mono">
                      {formatExactDecimal(
                        course.value ?? course.course_po_value,
                      )}
                    </span>
                  </Badge>
                </div>
                <LoBreakdownList
                  learningOutcomes={course.lo_contributions}
                  formula={item.formula}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {!hasCourses && hasLos && (
        <LoBreakdownList
          learningOutcomes={item.learningOutcomes}
          formula={item.formula}
        />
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
