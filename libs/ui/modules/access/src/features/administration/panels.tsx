'use client';
import {
  ArrowUpRightIcon,
  UsersIcon,
  Building2Icon,
  BookOpenIcon,
} from 'lucide-react';
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableContainer,
  DataTableContent,
  DataTableHead,
  DataTableHeader,
  DataTablePagination,
  DataTableRow,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Field,
  FieldLabel,
  Input,
} from '@outcometrik/ui';
import type { Dashboard } from './types';
import { useStatsStore } from '../stats';

export function PeoplePanel({
  data,
  busy,
  onCreate,
  onManage,
}: {
  data: Dashboard;
  busy: boolean;
  onCreate: () => void;
  onManage: (id: number) => void;
}) {
  // Select fields individually: an object selector returns a new reference on
  // every call and makes zustand re-render in a loop.
  const search = useStatsStore((state) => state.search);
  const setSearch = useStatsStore((state) => state.setSearch);
  const page = useStatsStore((state) => state.page);
  const setPage = useStatsStore((state) => state.setPage);

  return (
    <Card aria-labelledby="people-title" aria-busy={busy}>
      <CardHeader className="gap-4 sm:flex sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <CardTitle>
            <h2 id="people-title">
              Your people <Badge variant="secondary">{data.total}</Badge>
            </h2>
          </CardTitle>
          <CardDescription>
            Institution accounts and their assigned access.
          </CardDescription>
        </div>
        <Field className="sm:max-w-64">
          <FieldLabel htmlFor="people-search" className="sr-only">
            Search people
          </FieldLabel>
          <Input
            id="people-search"
            placeholder="Search by name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </Field>
      </CardHeader>
      <CardContent>
        {!data.users.length ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UsersIcon />
              </EmptyMedia>
              <EmptyTitle>
                {search
                  ? 'No matching people'
                  : 'Start building your institution'}
              </EmptyTitle>
              <EmptyDescription>
                {search
                  ? 'Try another name, username, or email.'
                  : 'Create student and instructor accounts to get started.'}
              </EmptyDescription>
            </EmptyHeader>
            {search && (
              <Button variant="outline" onClick={() => setSearch('')}>
                Clear search
              </Button>
            )}
            {!search && (
              <EmptyContent>
                <Button variant="outline" onClick={onCreate}>
                  Create an account
                </Button>
              </EmptyContent>
            )}
          </Empty>
        ) : (
          <DataTable
            page={page}
            pageSize={20}
            totalCount={data.total}
            onPageChange={setPage}
          >
            <DataTableContainer>
              <DataTableContent>
                <DataTableHeader>
                  <DataTableRow interactive={false}>
                    <DataTableHead>Name</DataTableHead>
                    <DataTableHead>Role &amp; scope</DataTableHead>
                    <DataTableHead>Status</DataTableHead>
                    <DataTableHead>
                      <span className="sr-only">Actions</span>
                    </DataTableHead>
                  </DataTableRow>
                </DataTableHeader>
                <DataTableBody>
                  {data.users.map((user) => (
                    <DataTableRow key={user.id}>
                      <DataTableCell>
                        <div className="flex items-center gap-3">
                          <Avatar>
                            <AvatarFallback>
                              {(user.first_name || user.username)
                                .slice(0, 1)
                                .toUpperCase()}
                              {user.last_name.slice(0, 1).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex flex-col gap-1">
                            <p className="font-medium">
                              {[user.first_name, user.last_name]
                                .filter(Boolean)
                                .join(' ') || user.username}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {user.email || user.username} · ID {user.id}
                            </p>
                          </div>
                        </div>
                      </DataTableCell>
                      <DataTableCell>
                        <div className="flex flex-col gap-2">
                          {user.roles.map((role) => (
                            <div
                              className="flex flex-wrap items-center gap-2"
                              key={role.id}
                            >
                              <Badge variant="secondary">
                                {data.roles.find((r) => r.slug === role.role_id)
                                  ?.name ?? role.role_id}
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                {
                                  data.scopes.find(
                                    (s) => s.id === role.scope_id,
                                  )?.label
                                }
                              </span>
                            </div>
                          ))}
                          {user.grants.length > 0 && (
                            <span className="text-xs text-muted-foreground">
                              {user.grants.length} direct{' '}
                              {user.grants.length === 1 ? 'grant' : 'grants'}
                            </span>
                          )}
                          {!user.roles.length && !user.grants.length && (
                            <span className="text-xs text-muted-foreground">
                              No access assigned
                            </span>
                          )}
                        </div>
                      </DataTableCell>
                      <DataTableCell>
                        <Badge
                          variant={user.is_active ? 'outline' : 'secondary'}
                        >
                          {user.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </DataTableCell>
                      <DataTableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onManage(user.id)}
                          aria-label={`Manage access for ${user.username}`}
                        >
                          Manage
                          <ArrowUpRightIcon data-icon="inline-end" />
                        </Button>
                      </DataTableCell>
                    </DataTableRow>
                  ))}
                </DataTableBody>
              </DataTableContent>
            </DataTableContainer>
            <DataTablePagination itemLabel="people" />
          </DataTable>
        )}
      </CardContent>
    </Card>
  );
}
export function StructurePanel({ data }: { data: Dashboard }) {
  const programs = data.scopes.filter((s) => s.kind === 'program');
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Institution structure</h2>
        </CardTitle>
        <CardDescription>
          Programs contain course offerings. Access stays within its assigned
          scope. Academic records create their corresponding access scopes.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!programs.length ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Building2Icon />
              </EmptyMedia>
              <EmptyTitle>Your first program starts here.</EmptyTitle>
              <EmptyDescription>
                Set up departments, programs, courses, terms, offerings and
                rosters in the academic workspace. Each program and offering
                appears here with its matching access scope.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild variant="outline">
                <a href="/admin/academic">Set up academic structure</a>
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            <ul className="divide-y divide-border">
              {programs.map((program) => {
                const offerings = data.scopes.filter(
                  (s) => s.parent_id === program.id,
                );
                return (
                  <li key={program.id} className="py-3">
                    <h3 className="text-sm font-medium">
                      {program.label}{' '}
                      <Badge variant="outline">
                        {offerings.length === 0
                          ? 'No offerings yet'
                          : `${offerings.length} ${offerings.length === 1 ? 'offering' : 'offerings'}`}
                      </Badge>
                    </h3>
                    <ul className="mt-2 flex flex-col gap-2">
                      {offerings.map((offering) => (
                        <li
                          className="flex items-center gap-2 text-sm text-muted-foreground"
                          key={offering.id}
                        >
                          <BookOpenIcon aria-hidden="true" className="size-4" />
                          {offering.label}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
            <Button asChild variant="outline" size="sm" className="self-start">
              <a href="/admin/academic">Manage academic structure</a>
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
