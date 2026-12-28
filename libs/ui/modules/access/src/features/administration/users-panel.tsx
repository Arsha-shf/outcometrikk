'use client';

import { useState } from 'react';
import { UsersIcon } from 'lucide-react';
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  DataTableToolbar,
  DataTableSearch,
  DataTableFilter,
  DataTableRowActions,
  DataTableSelectAll,
  DataTableSelectRow,
  CardHeader,
  CardTitle,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  DataTable,
  DataTableContainer,
  DataTableContent,
  DataTablePagination,
  type DataTableSort,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from '@outcometrik/ui';
import type { Dashboard } from './types';
import { StatusDot } from './status-dot';

interface UsersPanelProps {
  data: Dashboard;
  search: string;
  roleFilter: string;
  roleLocked?: boolean;
  page: number;
  busy: boolean;
  sort: DataTableSort | null;
  onSort: (sort: DataTableSort | null) => void;
  onSearch: (value: string) => void;
  onRoleFilter: (slug: string) => void;
  onPage: (page: number) => void;
  onCreate: () => void;
  onManage: (id: number) => void;
  onResetPassword: (id: number) => void;
}

export function UsersPanel({
  data,
  search,
  roleFilter,
  roleLocked = false,
  page,
  busy,
  onSearch,
  onRoleFilter,
  sort,
  onSort,
  onPage,
  onCreate,
  onManage,
  onResetPassword,
}: UsersPanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedUsers = data.users.filter((user) =>
    selectedIds.includes(String(user.id)),
  );
  const roleName = data.roles.find((item) => item.slug === roleFilter)?.name;
  const heading = roleName ? `${roleName}s` : 'Users';

  function exportSelected() {
    const fields = [
      'id',
      'username',
      'email',
      'first_name',
      'last_name',
      'roles',
      'status',
    ];
    const escape = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const lines = [
      fields.map(escape).join(','),
      ...selectedUsers.map((user) =>
        [
          String(user.id),
          user.username,
          user.email,
          user.first_name,
          user.last_name,
          user.roles.map((role) => role.role_id ?? '').join('; '),
          user.is_active ? 'active' : 'inactive',
        ]
          .map(escape)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${roleFilter || 'people'}-selection.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function changePage(nextPage: number) {
    setSelectedIds([]);
    onPage(nextPage);
  }

  return (
    <DataTable
      density="compact"
      page={page}
      pageSize={data.page_size}
      totalCount={data.total}
      onPageChange={changePage}
      sort={sort}
      onSortChange={(next) => {
        setSelectedIds([]);
        onSort(next);
      }}
      search={search}
      onSearchChange={(value) => {
        setSelectedIds([]);
        onSearch(value);
      }}
      filters={{ role: roleFilter }}
      onFiltersChange={(next) => {
        setSelectedIds([]);
        onRoleFilter(next.role ?? '');
      }}
      selectedIds={selectedIds}
      onSelectedIdsChange={setSelectedIds}
    >
      <Card aria-labelledby="users-title" aria-busy={busy}>
        <CardHeader className="gap-4 sm:flex sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2">
            <CardTitle>
              <h2 id="users-title">
                {heading} <Badge variant="secondary">{data.total}</Badge>
              </h2>
            </CardTitle>
            <CardDescription>
              {roleName
                ? `Search ${roleName.toLowerCase()} accounts and manage their scoped access.`
                : 'Search people and manage their scoped access.'}
            </CardDescription>
          </div>
          <DataTableToolbar>
            <DataTableSearch
              label="Search by name, email, or username"
              placeholder="Search people…"
              maxLength={150}
            />
            {!roleLocked && (
              <DataTableFilter
                filterKey="role"
                label="Filter by role"
                allLabel="All roles"
                options={data.roles.map((role) => ({
                  value: role.slug,
                  label: role.name,
                }))}
              />
            )}
          </DataTableToolbar>
        </CardHeader>
        <CardContent>
          {selectedUsers.length > 0 && (
            <div
              role="region"
              aria-label="Selected people actions"
              aria-live="polite"
              className="mb-3 flex flex-wrap items-center justify-between gap-2 border-y border-border/70 bg-muted/25 px-2 py-2 text-xs"
            >
              <span className="font-medium tabular-nums">
                {selectedUsers.length} selected
              </span>
              <div className="flex items-center gap-1">
                <Button size="xs" variant="outline" onClick={exportSelected}>
                  Export selected
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setSelectedIds([])}
                >
                  Clear selection
                </Button>
              </div>
            </div>
          )}
          {data.users.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <UsersIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {search || roleFilter ? 'No matching people' : 'No users yet'}
                </EmptyTitle>
                <EmptyDescription>
                  {search || roleFilter
                    ? 'Change the search or role filter and try again.'
                    : 'Create an account to start assigning scoped access.'}
                </EmptyDescription>
              </EmptyHeader>
              {!search && !roleFilter && (
                <EmptyContent>
                  <Button variant="outline" onClick={onCreate}>
                    Create account
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <DataTableContainer>
              <DataTableContent>
                <DataTableHeader>
                  <DataTableRow>
                    <DataTableHead scope="col" className="w-9">
                      <DataTableSelectAll
                        label="Select all people on this page"
                        rowIds={data.users.map((user) => String(user.id))}
                      />
                    </DataTableHead>
                    <DataTableHead scope="col" sortKey="person">
                      Person
                    </DataTableHead>
                    <DataTableHead scope="col">Role and scope</DataTableHead>
                    <DataTableHead scope="col" sortKey="status">
                      Status
                    </DataTableHead>
                    <DataTableHead scope="col">
                      <span className="sr-only">Actions</span>
                    </DataTableHead>
                  </DataTableRow>
                </DataTableHeader>
                <DataTableBody>
                  {data.users.map((user) => (
                    <DataTableRow
                      key={user.id}
                      className={
                        selectedIds.includes(String(user.id))
                          ? 'bg-primary/5'
                          : undefined
                      }
                    >
                      <DataTableCell className="w-9">
                        <DataTableSelectRow
                          rowId={String(user.id)}
                          label={`Select ${user.username}`}
                        />
                      </DataTableCell>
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
                            <span className="font-medium">
                              {[user.first_name, user.last_name]
                                .filter(Boolean)
                                .join(' ') || user.username}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {user.email || user.username} · ID {user.id}
                            </span>
                          </div>
                        </div>
                      </DataTableCell>
                      <DataTableCell>
                        <div className="flex flex-col gap-2">
                          {user.roles.map((assignment) => (
                            <div
                              key={assignment.id}
                              className="flex flex-wrap items-center gap-2"
                            >
                              <Badge variant="secondary">
                                {data.roles.find(
                                  (role) => role.slug === assignment.role_id,
                                )?.name ?? assignment.role_id}
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                {
                                  data.scopes.find(
                                    (scope) => scope.id === assignment.scope_id,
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
                          {user.roles.length === 0 &&
                            user.grants.length === 0 && (
                              <span className="text-xs text-muted-foreground">
                                No access assigned
                              </span>
                            )}
                        </div>
                      </DataTableCell>
                      <DataTableCell>
                        <StatusDot
                          tone={user.is_active ? 'active' : 'inactive'}
                        >
                          {user.is_active ? 'Active' : 'Inactive'}
                        </StatusDot>
                      </DataTableCell>
                      <DataTableCell>
                        <DataTableRowActions
                          label={`Actions for ${user.username}`}
                          actions={[
                            {
                              label: 'Manage access',
                              onSelect: () => onManage(user.id),
                            },
                            ...(user.is_active
                              ? [
                                  {
                                    label: 'Reset password',
                                    onSelect: () => onResetPassword(user.id),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </DataTableCell>
                    </DataTableRow>
                  ))}
                </DataTableBody>
              </DataTableContent>
            </DataTableContainer>
          )}
        </CardContent>
        <fieldset disabled={busy} className="px-4">
          <DataTablePagination itemLabel="people" />
        </fieldset>
      </Card>
    </DataTable>
  );
}
