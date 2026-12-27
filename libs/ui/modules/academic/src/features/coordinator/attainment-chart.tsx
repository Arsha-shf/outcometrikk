import { memo } from 'react';
import { ArrowDownIcon } from 'lucide-react';
import { NotAssessedText, StaleTag } from '../status-tags';
import type { AttainmentOutcome, CoordinatorDashboardData } from './api';
import { formatCoverage } from './helpers';

/** Bullet bar on a fixed 0–100 scale. An unassessed outcome has no bar at all. */
const Bullet = memo(function Bullet({
  outcome,
  threshold,
}: {
  outcome: AttainmentOutcome;
  threshold: number;
}) {
  return (
    <div className="relative h-4 min-w-40" aria-hidden="true">
      <div
        className={`absolute inset-0 rounded-sm ${outcome.mean === null ? 'border border-dashed border-border' : 'bg-muted'}`}
      />
      {outcome.mean !== null && (
        <div
          className={`absolute inset-y-1 left-0 rounded-sm ${outcome.below_target ? 'bg-destructive' : 'bg-primary'}`}
          style={{ width: `${Number(outcome.mean)}%` }}
        />
      )}
      <div
        className="absolute -inset-y-1 w-0.5 bg-foreground"
        style={{ left: `${threshold}%` }}
      />
    </div>
  );
});

function OutcomeRow({
  outcome,
  threshold,
}: {
  outcome: AttainmentOutcome;
  threshold: number;
}) {
  return (
    <tr className="border-t border-border">
      <th scope="row" className="py-2 pr-3 text-left font-medium">
        {outcome.code}
        <span className="block w-56 text-xs font-normal text-muted-foreground">
          {outcome.label}
        </span>
      </th>
      <td className="w-full px-3 py-2">
        <Bullet outcome={outcome} threshold={threshold} />
      </td>
      <td className="whitespace-nowrap px-3 py-2">
        {outcome.mean === null ? (
          <NotAssessedText />
        ) : (
          <span className="tabular-nums">{outcome.mean}</span>
        )}
        {outcome.below_target && (
          <span className="ml-2 text-xs font-medium text-destructive">
            <ArrowDownIcon className="mr-1 inline size-3" aria-hidden="true" />
            Below target
          </span>
        )}
        {!outcome.mapped && (
          <span className="block text-xs text-muted-foreground">
            Not mapped this term
          </span>
        )}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{outcome.n}</td>
      <td className="py-2 pl-3 text-right tabular-nums">
        {outcome.population_size > 0 ? formatCoverage(outcome.coverage) : '—'}
      </td>
    </tr>
  );
}

export function AttainmentChart({ data }: { data: CoordinatorDashboardData }) {
  const { publication, outcomes, threshold } = data;
  const version = publication?.po_set_version ?? data.active_po_set_version;
  return (
    <section aria-labelledby="attainment-h" className="space-y-2">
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
        {` Target threshold: ${threshold}.`}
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
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">
              Cohort mean per program outcome against a target of {threshold},
              on a scale of 0 to 100
            </caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-1 pr-3 text-left font-medium">
                  Outcome
                </th>
                <th scope="col" className="px-3 text-left font-medium">
                  Attainment, 0 to 100
                </th>
                <th scope="col" className="px-3 text-left font-medium">
                  Mean
                </th>
                <th scope="col" className="px-3 text-right font-medium">
                  n
                </th>
                <th scope="col" className="pl-3 text-right font-medium">
                  Coverage
                </th>
              </tr>
            </thead>
            <tbody>
              {outcomes.map((o) => (
                <OutcomeRow key={o.code} outcome={o} threshold={threshold} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
