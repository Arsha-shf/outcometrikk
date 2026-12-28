'use client';

import { OutcomeMap } from '../outcome-map/outcome-map';
import {
  CoordinatorDashboardShell,
  type CoordinatorViewProps,
} from './dashboard-shell';

/** Program-wide Outcome Map: every offering of the selected program and term. */
export function CoordinatorOutcomeMap({
  initialTrace,
  ...props
}: CoordinatorViewProps & {
  /** Program outcome code to open already traced. */
  initialTrace?: string;
}) {
  return (
    <CoordinatorDashboardShell title="Outcome map" {...props}>
      {(data) =>
        data.offerings.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No offerings for this program in the selected term.
          </p>
        ) : (
          <OutcomeMap
            key={`${data.selected_program}:${data.selected_term}`}
            offeringId={data.offerings[0].id}
            programId={data.selected_program}
            programWide
            initialTrace={initialTrace}
            published={{ outcomes: data.outcomes, threshold: data.threshold }}
            courses={data.offerings.map((o) => ({
              offeringId: o.id,
              label: o.label,
            }))}
          />
        )
      }
    </CoordinatorDashboardShell>
  );
}
