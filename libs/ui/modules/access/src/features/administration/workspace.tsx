'use client';

import type { ReactNode } from 'react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Skeleton,
  createQueryState,
  PageHeader,
} from '@outcometrik/ui';
import { errorMessage } from '../session/api';
import { useSelectedInstitution } from '../institutions';
import { useInstitutionDashboard } from '../stats';
import type { Dashboard } from './types';

const DashboardQuery = createQueryState({ formatError: errorMessage });

interface InstitutionWorkspaceProps {
  title: string;
  description: string;
  /** Header actions, e.g. a "Create account" button. Receives loaded data. */
  actions?: (data: Dashboard) => ReactNode;
  /** Rendered once the institution dashboard has loaded. */
  children: (data: Dashboard, busy: boolean) => ReactNode;
}

/**
 * Shared frame for admin workspace pages: heading and the
 * loading/error states of the selected institution's dashboard query.
 */
export function InstitutionWorkspace({
  title,
  description,
  actions,
  children,
}: InstitutionWorkspaceProps) {
  const institution = useSelectedInstitution();
  const dashboard = useInstitutionDashboard();

  return (
    <section
      aria-labelledby="admin-page-title"
      className="flex w-full flex-col gap-4"
    >
      <PageHeader
        titleId="admin-page-title"
        title={title}
        description={`${institution.label}. ${description}`}
        actions={actions && dashboard.data && actions(dashboard.data)}
      />
      <DashboardQuery query={dashboard}>
        <DashboardQuery.Loading>
          <div className="flex flex-col gap-4" role="status">
            <span className="sr-only">Loading institution data…</span>
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
        </DashboardQuery.Loading>
        <DashboardQuery.Error>
          {(_error, message) => (
            <Alert variant="destructive">
              <AlertTitle>Unable to load institution data</AlertTitle>
              <AlertDescription>
                {message}
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => void dashboard.refetch()}
                >
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </DashboardQuery.Error>
        <DashboardQuery.Ready<Dashboard>>
          {(data) => children(data, dashboard.isFetching)}
        </DashboardQuery.Ready>
      </DashboardQuery>
    </section>
  );
}
