import Link from 'next/link';
import {
  AttainmentChart as OutcomeBars,
  formatCoverage,
  toScore,
  type AttainmentRow,
} from '@outcometrik/ui';
import { StaleTag } from '../status-tags';
import type { AttainmentOutcome, CoordinatorDashboardData } from './api';
import { scopedHref } from './helpers';

/** Which courses feed this outcome this term. Real rows from the dashboard payload. */
export function OutcomeCourses({
  outcome,
  data,
}: {
  outcome: AttainmentOutcome;
  data: CoordinatorDashboardData;
}) {
  const courses = data.offerings.flatMap((offering) => {
    const result = offering.po_means.find((m) => m.code === outcome.code);
    const mapped = offering.mapped_pos.some((m) => m.code === outcome.code);
    return result || mapped ? [{ offering, result }] : [];
  });
  if (courses.length === 0) {
    return <p>No course this term maps {outcome.code}.</p>;
  }
  return (
    <div className="space-y-2">
      <Link
        className="font-medium underline underline-offset-4"
        href={scopedHref('/coordinator/outcome-map', {
          program: data.selected_program,
          term: data.selected_term,
          trace: outcome.code,
        })}
      >
        {outcome.below_target
          ? `Trace why ${outcome.code} is below target`
          : `Trace ${outcome.code} in the outcome map`}
      </Link>
      <p className="text-xs text-muted-foreground">
        Latest course calculations this term. They can differ from the published
        program figure above.
      </p>
      <ul className="divide-y divide-border">
        {courses.map(({ offering, result }) => (
          <li
            key={offering.id}
            className="flex flex-wrap items-baseline justify-between gap-x-4 py-1"
          >
            <Link
              className="underline underline-offset-4"
              href={scopedHref('/coordinator/courses', {
                program: data.selected_program,
                term: data.selected_term,
                q: offering.label,
              })}
            >
              {offering.label} {offering.course_title}
            </Link>
            <span className="tabular-nums text-muted-foreground">
              {result
                ? `${result.mean} from ${result.n} student${result.n === 1 ? '' : 's'}`
                : 'Mapped, not calculated yet'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function toRow(
  outcome: AttainmentOutcome,
  data: CoordinatorDashboardData,
): AttainmentRow {
  return {
    id: outcome.code,
    code: outcome.code,
    label: outcome.label,
    value: toScore(outcome.mean),
    display: outcome.mean ?? '',
    coverage:
      outcome.population_size > 0
        ? `${outcome.n} of ${outcome.population_size} students (${formatCoverage(outcome.coverage)})`
        : undefined,
    note: outcome.mapped ? undefined : 'Not mapped this term',
    detail: <OutcomeCourses outcome={outcome} data={data} />,
  };
}

export function AttainmentChart({ data }: { data: CoordinatorDashboardData }) {
  const { publication, outcomes, threshold } = data;
  const version = publication?.po_set_version ?? data.active_po_set_version;
  return (
    <section aria-labelledby="attainment-h" className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="attainment-h" className="text-section-title">
          Program outcome attainment
        </h2>
        {publication?.stale && <StaleTag label="Stale publication" />}
      </div>
      <p className="text-sm text-muted-foreground">
        {publication
          ? `Published cohort means. n = ${publication.sample_size} of ${publication.population_size} students, ${formatCoverage(publication.coverage)} coverage, PO-Set v${publication.po_set_version}.`
          : `No program publication for this term, so nothing is assessed yet.${version ? ` Showing PO-Set v${version}.` : ''}`}
      </p>
      {publication &&
        data.active_po_set_version !== null &&
        publication.po_set_version !== data.active_po_set_version && (
          <p className="text-sm font-medium">
            The active set is now PO-Set v{data.active_po_set_version}. These
            figures predate it.
          </p>
        )}
      {outcomes.length === 0 ? (
        <p className="text-sm">
          No active PO set. Activate one in the PO set manager.
        </p>
      ) : (
        <OutcomeBars
          label="Cohort mean per program outcome, 0 to 100"
          rows={outcomes.map((outcome) => toRow(outcome, data))}
          threshold={threshold}
          selectLabel="Show contributing courses"
          sortable
        />
      )}
    </section>
  );
}
