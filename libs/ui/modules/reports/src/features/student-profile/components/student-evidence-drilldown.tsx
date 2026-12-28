'use client';

import { memo } from 'react';
import { Badge } from '@outcometrik/ui';
import type {
  AssessmentEvidenceContribution,
  LoEvidenceContribution,
  OutcomeScoreStatus,
  StudentPOProfileItem,
  StudentPublication,
} from '../types';
import { gradeStateLabel, shortDecimal } from '../format';

export function statusBadgeVariant(
  status: OutcomeScoreStatus,
): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'OK') return 'default';
  if (status === 'INCOMPLETE') return 'destructive';
  if (status === 'ALL_EXEMPT') return 'secondary';
  return 'outline';
}

/** Rounded for reading, with the frozen value one tap or hover away. */
function Score({ raw }: { raw: string | null | undefined }) {
  return (
    <span className="tabular-nums" title={raw ?? undefined}>
      {shortDecimal(raw)}
    </span>
  );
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
    <div className="mt-2">
      <p className="text-xs text-muted-foreground">
        Level 1 · Assessments → LO
      </p>
      <ul className="divide-y">
        {assessments.map((asmt, idx) => (
          <li
            key={`${asmt.assessment_code}-${idx}`}
            className="flex items-center justify-between gap-3 py-2"
          >
            <div className="min-w-0">
              <span className="block text-sm font-medium break-words">
                {asmt.assessment_code}
              </span>
              <span className="block text-xs text-muted-foreground">
                {`Relative weight: ${asmt.weight}`}
                {asmt.grade_version !== null &&
                  `, Grade v${asmt.grade_version}`}
              </span>
            </div>
            <div className="shrink-0 text-right">
              <span className="block text-base font-semibold tabular-nums">
                {asmt.points_earned !== null && asmt.points_possible !== null
                  ? `${asmt.points_earned} / ${asmt.points_possible}`
                  : gradeStateLabel(asmt.grade_state)}
              </span>
              {asmt.normalized_score !== null && (
                <span className="block text-xs text-muted-foreground">
                  <Score raw={asmt.normalized_score} /> out of 100
                </span>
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
    <div className="mt-3 flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">
        Level 2 · Learning Outcomes → PO
      </p>
      {learningOutcomes.map((lo, idx) => (
        <div
          key={`${lo.lo_code}-${lo.learning_outcome_id ?? idx}`}
          className="rounded-md border-l-2 border-brand-gold pl-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm">
              <span className="font-semibold">{lo.lo_code}</span>
              <span className="ml-2 text-xs text-muted-foreground">
                {`LO→PO weight: ${lo.weight}`}
              </span>
            </div>
            <span className="text-base font-semibold">
              <Score raw={lo.value} />
            </span>
          </div>
          <AssessmentBreakdownList assessments={lo.assessment_contributions} />
        </div>
      ))}
    </div>
  );
});

/** The frozen numbers behind the readable ones, for anyone who wants to check them. */
function Calculation({
  item,
  publication,
}: {
  item: StudentPOProfileItem;
  publication: StudentPublication;
}) {
  const exact = [
    ...item.courses.flatMap((course) => [
      [course.course_code, course.value ?? course.course_po_value],
      ...course.lo_contributions.map((lo) => [
        `${course.course_code} ${lo.lo_code}`,
        lo.value &&
          `${lo.value}${
            lo.numerator && lo.denominator
              ? ` (${lo.numerator} / ${lo.denominator})`
              : ''
          }`,
      ]),
    ]),
    ...item.learningOutcomes.map((lo) => [
      lo.lo_code,
      lo.value &&
        `${lo.value}${
          lo.numerator && lo.denominator
            ? ` (${lo.numerator} / ${lo.denominator})`
            : ''
        }`,
    ]),
  ];
  return (
    <details className="rounded-md border p-3 text-xs">
      <summary className="cursor-pointer rounded-sm text-sm font-medium">
        How this was calculated
      </summary>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Formula</dt>
          <dd className="mt-0.5 font-mono">{item.formula}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Numerator / Denominator</dt>
          <dd className="mt-0.5 font-mono break-all">
            {item.numerator !== null && item.denominator !== null
              ? `${item.numerator} / ${item.denominator}`
              : '— (no positive denominator)'}
          </dd>
        </div>
        {exact.map(([label, value], idx) => (
          <div key={`${label}-${idx}`}>
            <dt className="text-muted-foreground">{`${label}, exact value`}</dt>
            <dd className="mt-0.5 font-mono break-all">{value ?? '—'}</dd>
          </div>
        ))}
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">Source revisions</dt>
          <dd className="mt-0.5">
            {[
              `PO set v${publication.po_set_version}`,
              `Publication v${publication.series_version}`,
              ...item.sourceRevisions,
            ].join(', ')}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">Frozen manifest hash</dt>
          <dd className="mt-0.5">
            <code className="font-mono break-all">
              {publication.input_hash ?? '—'}
            </code>
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">Rounding policy</dt>
          <dd className="mt-0.5 font-mono">
            {publication.rounding_policy ?? '—'}
          </dd>
          <dd className="mt-0.5 text-muted-foreground">
            Only the headline score is rounded by the policy. Other scores are
            shortened on screen and listed here exactly as frozen.
          </dd>
        </div>
      </dl>
    </details>
  );
}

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
    <div className="flex min-w-0 flex-col gap-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{item.label || item.code}</h3>
          <p className="text-xs text-muted-foreground">
            {item.code}, coverage {item.coverageDisplay}
          </p>
          {item.description && (
            <p className="mt-1 text-xs text-muted-foreground">
              {item.description}
            </p>
          )}
        </div>
        <div className="shrink-0 text-right">
          <p
            className={`text-3xl font-semibold tabular-nums ${
              item.belowTarget ? 'text-destructive' : ''
            }`}
          >
            {item.displayValue}
          </p>
          <Badge variant={statusBadgeVariant(item.status)}>
            {item.value === null ? item.statusLabel : item.targetStatus}
          </Badge>
        </div>
      </div>

      {hasCourses && (
        <div className="flex flex-col gap-2">
          <h4 className="text-xs text-muted-foreground">
            Level 3 · Cumulative Courses → PO. Open a course to see its grades.
          </h4>
          {item.courses.map((course, idx) => (
            <details
              key={`${course.course_code}-${course.offering_id}-${idx}`}
              open={idx === 0}
              className="rounded-lg border bg-card p-3"
            >
              <summary className="cursor-pointer rounded-sm">
                <span className="font-semibold">{course.course_code}</span>
                <span className="float-right text-base font-semibold">
                  <Score raw={course.value ?? course.course_po_value} />
                </span>
                <span className="block text-xs text-muted-foreground">
                  {`Course→PO weight: ${course.weight}`}
                  {course.term && `, ${course.term}`}
                  {course.syllabus_version !== null &&
                    `, Syllabus v${course.syllabus_version}`}
                  {course.attempt_number !== null &&
                    course.attempt_number > 1 &&
                    `, Attempt #${course.attempt_number}`}
                </span>
              </summary>
              <LoBreakdownList learningOutcomes={course.lo_contributions} />
            </details>
          ))}
        </div>
      )}

      {!hasCourses && hasLos && (
        <LoBreakdownList learningOutcomes={item.learningOutcomes} />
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
        <p className="text-xs text-muted-foreground">
          <span className="font-medium">
            Exemptions excluded from denominator:
          </span>{' '}
          {item.exemptions.map((ex) => `${ex.label} (${ex.reason})`).join(', ')}
        </p>
      )}

      <Calculation item={item} publication={publication} />
    </div>
  );
});
