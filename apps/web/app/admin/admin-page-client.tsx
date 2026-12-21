'use client';

import dynamic from 'next/dynamic';
import { WorkspaceLoadingSkeleton } from '../_components/route-boundaries';

const AdminOverview = dynamic(
  () =>
    import('@outcometrik/access/admin').then((module) => module.AdminOverview),
  { loading: () => <WorkspaceLoadingSkeleton /> },
);

const RosterCsvImportPanel = dynamic(
  () =>
    import('@outcometrik/academic').then(
      (module) => module.RosterCsvImportPanel,
    ),
  { loading: () => <div className="h-20 animate-pulse rounded-md bg-muted" /> },
);

export function AdminPageClient() {
  return (
    <AdminOverview
      renderRosterImport={(offering) => (
        <RosterCsvImportPanel
          key={offering.id}
          offeringId={offering.id}
          offeringLabel={offering.label}
        />
      )}
    />
  );
}
