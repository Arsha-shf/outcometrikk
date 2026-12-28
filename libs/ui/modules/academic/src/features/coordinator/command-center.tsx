'use client';

import { ActionQueue } from './action-queue';
import { AttainmentChart } from './attainment-chart';
import {
  CoordinatorDashboardShell,
  type CoordinatorViewProps,
} from './dashboard-shell';
import { ProgramHealth } from './program-health';
import { ReadinessMatrix } from './readiness-matrix';

export function CoordinatorCommandCenter(props: CoordinatorViewProps) {
  return (
    <CoordinatorDashboardShell title="Coordinator dashboard" {...props}>
      {(data) => (
        <>
          <ProgramHealth data={data} />
          <ActionQueue data={data} />
          <AttainmentChart data={data} />
          <ReadinessMatrix data={data} />
        </>
      )}
    </CoordinatorDashboardShell>
  );
}
