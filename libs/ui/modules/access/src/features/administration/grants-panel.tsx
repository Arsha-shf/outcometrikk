'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeftIcon, ChevronRightIcon, KeyRoundIcon } from 'lucide-react';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  createQueryState,
} from '@outcometrik/ui';
import { errorMessage, type Scope } from '../session/api';
import { revokeAccess } from './api';
import { auditRange, formatProvenance } from './audit-format';
import { getGrants, type GrantList, type GrantRow } from './users-api';
import { SavedNotice } from './saved-notice';

const GrantsQuery = createQueryState({ formatError: errorMessage });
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
  onPage,
}: {
  grants: GrantList;
  busy: boolean;
  revoking: string | null;
  onRevoke: (grant: GrantRow) => void;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex flex-col gap-4" aria-busy={busy}>
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((name) => (
              <TableHead key={name} scope="col">
                {name}
              </TableHead>
            ))}
            <TableHead scope="col">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {grants.results.map((grant) => (
            <TableRow key={grant.id}>
              <TableCell>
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
              </TableCell>
              <TableCell>
                <code className="font-mono text-xs">{grant.capability}</code>
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap items-center gap-2">
                  <span>{grant.scope.label}</span>
                  <Badge variant="outline">{grant.scope.kind}</Badge>
                </div>
              </TableCell>
              <TableCell>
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
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={revoking === grant.id}
                  aria-label={`Revoke ${grant.capability} from ${grant.user.username}`}
                  onClick={() => onRevoke(grant)}
                >
                  {revoking === grant.id ? 'Revoking…' : 'Revoke'}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-muted-foreground">
          {auditRange(grants.page, grants.page_size, grants.total, 'grants')}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={grants.page === 1 || busy}
            onClick={() => onPage(grants.page - 1)}
          >
            <ChevronLeftIcon data-icon="inline-start" />
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={grants.page * grants.page_size >= grants.total || busy}
            onClick={() => onPage(grants.page + 1)}
          >
            Next
            <ChevronRightIcon data-icon="inline-end" />
          </Button>
        </div>
      </div>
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
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const query = useQuery({
    queryKey: ['institution-grants', institution.id, page],
    queryFn: ({ signal }) => getGrants(institution.id, page, signal),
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
                <EmptyTitle>No direct grants yet</EmptyTitle>
                <EmptyDescription>
                  Grant a single capability in a program or offering without
                  changing anyone&apos;s role.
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
                onPage={setPage}
              />
            )}
          </GrantsQuery.Ready>
        </GrantsQuery>
      </CardContent>
    </Card>
  );
}
