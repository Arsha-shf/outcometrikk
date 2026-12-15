'use client';

import type { ReactNode } from 'react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Field,
  FieldLabel,
  NativeSelect,
  NativeSelectOption,
  Skeleton,
  createQueryState,
} from '@outcometrik/ui';
import { errorMessage } from '../session/api';
import {
  useInstitutionsStore,
  useSelectedInstitution,
} from '../institutions';
import { useInstitutionDashboard } from '../stats';
import type { Dashboard } from './api';

const DashboardQuery = createQueryState({ formatError: errorMessage });

export interface InstitutionWorkspaceProps {
  title: string;
  description: string;
  /** Header actions, e.g. a "Create account" button. Receives loaded data. */
  actions?: (data: Dashboard) => ReactNode;
  /** Rendered once the institution dashboard has loaded. */
  children: (data: Dashboard, busy: boolean) => ReactNode;
}

/**
 * Shared frame for admin workspace pages: heading, institution picker, and the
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
      className="flex w-full flex-col gap-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">{institution.label}</p>
          <h1
            id="admin-page-title"
            className="text-2xl font-semibold tracking-tight text-balance"
          >
            {title}
          </h1>
          <p className="text-sm text-muted-foreground text-pretty">
            {description}
          </p>
        </div>
        {actions && dashboard.data && actions(dashboard.data)}
      </header>
      <InstitutionPicker />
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

function InstitutionPicker() {
  const institutions = useInstitutionsStore((state) => state.institutions);
  const selectedId = useInstitutionsStore((state) => state.selectedId);
  const selectInstitution = useInstitutionsStore(
    (state) => state.selectInstitution,
  );
  if (institutions.length <= 1) return null;
  return (
    <Field className="max-w-sm">
      <FieldLabel htmlFor="institution">Institution</FieldLabel>
      <NativeSelect
        id="institution"
        value={selectedId}
        onChange={(e) => selectInstitution(e.target.value)}
      >
        {institutions.map((s) => (
          <NativeSelectOption key={s.id} value={s.id}>
            {s.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

/** Success notice announced after a mutation completes. */
export function SavedNotice({ message }: { message: string }) {
  if (!message) return null;
  return (
    <Alert role="status">
      <AlertTitle>Changes saved</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
