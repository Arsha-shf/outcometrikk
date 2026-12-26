'use client';

import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NativeSelect, NativeSelectOption, Skeleton } from '@outcometrik/ui';
import { AcademicQuery } from '../academic-query';
import {
  coordinatorDashboardQueryKey,
  getCoordinatorDashboard,
  type CoordinatorDashboardData,
  type CoordinatorScope,
} from './api';

export interface CoordinatorViewProps extends CoordinatorScope {
  onScopeChange: (scope: CoordinatorScope) => void;
}

function ScopeSelectors({
  data,
  onScopeChange,
}: {
  data: CoordinatorDashboardData;
  onScopeChange: CoordinatorViewProps['onScopeChange'];
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-sm">
      <label className="flex items-center gap-2">
        Program
        <NativeSelect
          size="sm"
          value={data.selected_program}
          // Terms belong to the institution, so switching program falls back to its current term.
          onChange={(e) => onScopeChange({ programId: e.target.value })}
        >
          {data.programs.map((p) => (
            <NativeSelectOption key={p.id} value={p.id}>
              {p.title}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      {data.terms.length > 0 && (
        <label className="flex items-center gap-2">
          Term
          <NativeSelect
            size="sm"
            value={data.selected_term ?? ''}
            onChange={(e) =>
              onScopeChange({
                programId: data.selected_program,
                termId: e.target.value,
              })
            }
          >
            {data.terms.map((t) => (
              <NativeSelectOption key={t.id} value={t.id}>
                {t.label}
                {t.is_current ? ' (current)' : ''}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
      )}
    </div>
  );
}

export function CoordinatorDashboardShell({
  title,
  programId,
  termId,
  onScopeChange,
  children,
}: CoordinatorViewProps & {
  title: string;
  children: (data: CoordinatorDashboardData) => ReactNode;
}) {
  const query = useQuery({
    queryKey: coordinatorDashboardQueryKey({ programId, termId }),
    queryFn: ({ signal }) =>
      getCoordinatorDashboard({ programId, termId }, signal),
  });

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {title}
        </h1>
        {query.data && (
          <ScopeSelectors data={query.data} onScopeChange={onScopeChange} />
        )}
      </header>
      <AcademicQuery query={query}>
        <AcademicQuery.Loading>
          <div
            className="space-y-4"
            role="status"
            aria-label={`Loading ${title}`}
          >
            <Skeleton className="h-96 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        </AcademicQuery.Loading>
        <AcademicQuery.Error title={`Unable to load ${title.toLowerCase()}`} />
        <AcademicQuery.Ready>{children}</AcademicQuery.Ready>
      </AcademicQuery>
    </div>
  );
}
