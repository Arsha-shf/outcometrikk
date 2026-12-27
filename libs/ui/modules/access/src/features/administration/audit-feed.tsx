'use client';
import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlertIcon } from 'lucide-react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  DataTable,
  DataTableSearch,
  DataTableToolbar,
  type DataTableSort,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  createQueryState,
} from '@outcometrik/ui';
import { errorMessage, type Scope } from '../session/api';
import {
  emptyAuditFilters,
  getAuditFeed,
  hasActiveAuditFilters,
  type AuditFeedPage,
  type AuditFilters,
} from './audit-api';
import { AuditFilterBar } from './audit-filters';
import { AuditTable, AuditTableSkeleton } from './audit-table';
import { useDebouncedValue } from './use-debounced-value';

const AuditQuery = createQueryState({ formatError: errorMessage });
const REFRESH_MS = 30_000;

export function AuditFeed({ institution }: { institution: Scope }) {
  const [sort, setSort] = useState<DataTableSort | null>(null);
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), 300);
  const [filters, setFilters] = useState<AuditFilters>(emptyAuditFilters);
  const [page, setPage] = useState(1);
  const actor = useDebouncedValue(filters.actor, 300);
  const applied = { ...filters, actor };
  const query = useQuery({
    queryKey: [
      'institution-audit',
      institution.id,
      term,
      sort,
      applied.actor,
      applied.category,
      applied.dateFrom,
      applied.dateTo,
      page,
    ],
    queryFn: ({ signal }) =>
      getAuditFeed(institution.id, applied, page, signal, term, sort),
    staleTime: 0,
    refetchInterval: REFRESH_MS,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === institution.id ? previous : undefined,
  });
  const change = useCallback((next: Partial<AuditFilters>) => {
    setFilters((current) => ({ ...current, ...next }));
    setPage(1);
  }, []);
  const reset = useCallback(() => {
    setSearch('');
    setFilters(emptyAuditFilters);
    setPage(1);
  }, []);
  const filtered = !!search || hasActiveAuditFilters(filters);
  return (
    <Card aria-labelledby="audit-title">
      <CardHeader>
        <CardTitle>
          <h2 id="audit-title">Audit and security activity</h2>
        </CardTitle>
        <CardDescription>
          Sensitive changes across {institution.label}, newest first. Updates
          every 30 seconds.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <DataTable
          density="compact"
          search={search}
          onSearchChange={setSearch}
          sort={sort}
          onSortChange={(next) => {
            setPage(1);
            setSort(next);
          }}
          page={page}
          onPageChange={setPage}
          pageSize={query.data?.page_size ?? 20}
          totalCount={query.data?.total ?? 0}
        >
          <DataTableToolbar>
            <DataTableSearch
              label="Search audit events"
              placeholder="Search events, users or scope"
              maxLength={150}
            />
          </DataTableToolbar>
          <AuditFilterBar
            filters={filters}
            categories={query.data?.categories ?? []}
            onChange={change}
            onReset={reset}
          />
          <AuditQuery
            query={query}
            isEmpty={(feed) => feed.results.length === 0}
          >
            <AuditQuery.Loading>
              <AuditTableSkeleton />
            </AuditQuery.Loading>
            <AuditQuery.Error>
              {(_error, message) => (
                <Alert variant="destructive">
                  <AlertTitle>Unable to load audit events</AlertTitle>
                  <AlertDescription>
                    {message}
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => void query.refetch()}
                    >
                      Try again
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
            </AuditQuery.Error>
            <AuditQuery.Empty>
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ShieldAlertIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {filtered
                      ? 'No events match these filters'
                      : 'No audit events yet'}
                  </EmptyTitle>
                  <EmptyDescription>
                    {filtered
                      ? 'Widen the date range or clear the actor and category to see more events.'
                      : 'Role changes, grants, grade corrections, publications and exports appear here as they happen.'}
                  </EmptyDescription>
                </EmptyHeader>
                {filtered && (
                  <EmptyContent>
                    <Button variant="outline" onClick={reset}>
                      Reset filters
                    </Button>
                  </EmptyContent>
                )}
              </Empty>
            </AuditQuery.Empty>
            <AuditQuery.Ready>
              {(feed: AuditFeedPage) => (
                <AuditTable feed={feed} busy={query.isFetching} />
              )}
            </AuditQuery.Ready>
          </AuditQuery>
        </DataTable>
      </CardContent>
    </Card>
  );
}
