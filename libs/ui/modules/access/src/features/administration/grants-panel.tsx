'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRoundIcon } from 'lucide-react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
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
  Skeleton,
  DataTable,
  DataTableSearch,
  DataTableFilter,
  DataTableToolbar,
  DataTableRowActions,
  DataTableContainer,
  DataTableContent,
  DataTablePagination,
  type DataTableSort,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  createQueryState,
} from '@outcometrik/ui';
import { errorMessage, type Scope } from '../session/api';
import { revokeAccess } from './api';
import { formatProvenance } from './audit-format';
import { getGrants, type GrantList, type GrantRow } from './users-api';
import { useDebouncedValue } from './use-debounced-value';
import { SavedNotice } from './saved-notice';

const GrantsQuery = createQueryState({ formatError: errorMessage });
const sortKeys = ['grantee', 'capability', 'scope', undefined];
const columns = ['Grantee', 'Capability', 'Exact scope boundary', 'Granted by'];

function GrantsSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">Loading direct grants…</span>
      <Skeleton className="h-9 w-full" />
      {Array.from({ length: 4 }, (_, row) => (
        <Skeleton key={row} className="h-10 w-full" />
      ))}
    </div>
  );
}

function GrantsTable({
  grants,
  busy,
  revoking,
  onRevoke,
}: {
  grants: GrantList;
  busy: boolean;
  revoking: string | null;
  onRevoke: (grant: GrantRow) => void;
}) {
  return (
    <div className="flex flex-col gap-4" aria-busy={busy}>
      <DataTableContainer>
        <DataTableContent>
          <DataTableHeader>
            <DataTableRow>
              {columns.map((name, index) => (
                <DataTableHead key={name} scope="col" sortKey={sortKeys[index]}>
                  {name}
                </DataTableHead>
              ))}
              <DataTableHead scope="col">
                <span className="sr-only">Actions</span>
              </DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {grants.results.map((grant) => (
              <DataTableRow key={grant.id}>
                <DataTableCell>
                  <div className="flex flex-col gap-1">
                    <p className="font-medium">
                      {[grant.user.first_name, grant.user.last_name]
                        .filter(Boolean)
                        .join(' ') || grant.user.username}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {grant.user.email || grant.user.username}
                    </p>
                  </div>
                </DataTableCell>
                <DataTableCell>
                  <code className="font-mono text-xs">{grant.capability}</code>
                </DataTableCell>
                <DataTableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{grant.scope.label}</span>
                    <Badge variant="outline">{grant.scope.kind}</Badge>
                  </div>
                </DataTableCell>
                <DataTableCell>
                  <div className="flex flex-col gap-1">
                    <span>{grant.granted_by ?? '—'}</span>
                    <time
                      className="text-xs text-muted-foreground"
                      dateTime={grant.granted_at}
                      title={grant.granted_at}
                    >
                      {formatProvenance(grant.granted_at)}
                    </time>
                  </div>
                </DataTableCell>
                <DataTableCell className="text-right">
                  <DataTableRowActions
                    label={`Actions for ${grant.capability} for ${grant.user.username}`}
                    actions={[
                      {
                        label: 'Revoke grant',
                        disabled: revoking === grant.id,
                        onSelect: () => onRevoke(grant),
                      },
                    ]}
                  />
                </DataTableCell>
              </DataTableRow>
            ))}
          </DataTableBody>
        </DataTableContent>
      </DataTableContainer>
      <fieldset disabled={busy}>
        <DataTablePagination itemLabel="grants" />
      </fieldset>
    </div>
  );
}

export function GrantsPanel({
  institution,
  onGrant,
}: {
  institution: Scope;
  onGrant: () => void;
}) {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), 300);
  const [kind, setKind] = useState('');
  const [sort, setSort] = useState<DataTableSort | null>(null);
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const query = useQuery({
    queryKey: ['institution-grants', institution.id, page, term, kind, sort],
    queryFn: ({ signal }) =>
      getGrants(institution.id, page, signal, term, kind, sort),
    staleTime: 0,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === institution.id ? previous : undefined,
  });
  const revoke = useMutation({
    mutationFn: (grant: GrantRow) => revokeAccess('grants', grant.id),
    onMutate: async (grant) => {
      const key = ['institution-grants', institution.id];
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueriesData<GrantList>({ queryKey: key });
      for (const [queryKey, cached] of previous) {
        if (!cached?.results.some((item) => item.id === grant.id)) continue;
        client.setQueryData<GrantList>(queryKey, {
          ...cached,
          results: cached.results.filter((item) => item.id !== grant.id),
          total: Math.max(0, cached.total - 1),
        });
      }
      return { previous };
    },
    onError: (_error, _grant, context) => {
      for (const [queryKey, cached] of context?.previous ?? []) {
        client.setQueryData(queryKey, cached);
      }
    },
    onSuccess: () => setNotice('Direct capability grant revoked.'),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['institution-grants'] }),
        client.invalidateQueries({ queryKey: ['institution-admin'] }),
        client.invalidateQueries({ queryKey: ['institution-audit'] }),
        client.invalidateQueries({ queryKey: ['session'] }),
      ]),
  });
  return (
    <Card aria-labelledby="grants-title">
      <CardHeader className="gap-4 sm:flex sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <CardTitle>
            <h2 id="grants-title">Direct capability grants</h2>
          </CardTitle>
          <CardDescription>
            Each grant applies one capability in one exact scope and never
            widens the person&apos;s role.
          </CardDescription>
        </div>
        <Button onClick={onGrant}>
          <KeyRoundIcon data-icon="inline-start" />
          Grant capability
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <SavedNotice message={notice} />
        {revoke.isError && (
          <Alert variant="destructive">
            <AlertTitle>Unable to revoke the grant</AlertTitle>
            <AlertDescription>{errorMessage(revoke.error)}</AlertDescription>
          </Alert>
        )}
        <DataTable
          density="compact"
          search={search}
          onSearchChange={setSearch}
          filters={{ kind }}
          onFiltersChange={(next) => setKind(next.kind ?? '')}
          sort={sort}
          onSortChange={(next) => {
            setSort(next);
            setPage(1);
          }}
          page={page}
          onPageChange={setPage}
          pageSize={query.data?.page_size ?? 20}
          totalCount={query.data?.total ?? 0}
        >
          <DataTableToolbar>
            <DataTableSearch
              label="Search direct grants"
              placeholder="Search people, scopes or capabilities"
              maxLength={150}
            />
            <DataTableFilter
              filterKey="kind"
              label="Scope"
              allLabel="All scope kinds"
              options={['institution', 'program', 'offering'].map((value) => ({
                value,
                label: value[0].toUpperCase() + value.slice(1),
              }))}
            />
          </DataTableToolbar>
          <GrantsQuery query={query} isEmpty={(grants) => grants.total === 0}>
            <GrantsQuery.Loading>
              <GrantsSkeleton />
            </GrantsQuery.Loading>
            <GrantsQuery.Error>
              {(_error, message) => (
                <Alert variant="destructive">
                  <AlertTitle>Unable to load direct grants</AlertTitle>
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
            </GrantsQuery.Error>
            <GrantsQuery.Empty>
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <KeyRoundIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {term || kind
                      ? 'No matching grants'
                      : 'No direct grants yet'}
                  </EmptyTitle>
                  <EmptyDescription>
                    {term || kind
                      ? 'Try another search or scope kind.'
                      : 'Grant a single capability in a program or offering without changing anyone’s role.'}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" onClick={onGrant}>
                    Grant capability
                  </Button>
                </EmptyContent>
              </Empty>
            </GrantsQuery.Empty>
            <GrantsQuery.Ready>
              {(grants: GrantList) => (
                <GrantsTable
                  grants={grants}
                  busy={query.isFetching}
                  revoking={revoke.isPending ? revoke.variables.id : null}
                  onRevoke={(grant) => revoke.mutate(grant)}
                />
              )}
            </GrantsQuery.Ready>
          </GrantsQuery>
        </DataTable>
      </CardContent>
    </Card>
  );
}
