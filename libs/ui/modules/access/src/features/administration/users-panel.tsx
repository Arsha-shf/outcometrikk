'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  UsersIcon,
} from 'lucide-react';
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Field,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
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
  onPage,
  onCreate,
  onManage,
  onResetPassword,
}: UsersPanelProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const selectedUsers = data.users.filter((user) =>
    selectedIds.includes(user.id),
  );
  const allVisibleSelected =
    data.users.length > 0 && selectedUsers.length === data.users.length;
  const someVisibleSelected = selectedUsers.length > 0 && !allVisibleSelected;
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);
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
        <div className="flex flex-wrap gap-3">
          <Field className="sm:max-w-64">
            <FieldLabel htmlFor="users-search" className="sr-only">
              Search by name, email, or username
            </FieldLabel>
            <Input
              id="users-search"
              placeholder="Search people…"
              value={search}
              onChange={(event) => {
                setSelectedIds([]);
                onSearch(event.target.value);
              }}
            />
          </Field>
          {!roleLocked && (
            <Field className="w-52">
              <FieldLabel htmlFor="users-role-filter" className="sr-only">
                Filter by role
              </FieldLabel>
              <NativeSelect
                id="users-role-filter"
                value={roleFilter}
                onChange={(event) => {
                  setSelectedIds([]);
                  onRoleFilter(event.target.value);
                }}
              >
                <NativeSelectOption value="">All roles</NativeSelectOption>
                {data.roles.map((role) => (
                  <NativeSelectOption key={role.slug} value={role.slug}>
                    {role.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          )}
        </div>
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="w-9">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label="Select all people on this page"
                    checked={allVisibleSelected}
                    onChange={() =>
                      setSelectedIds(
                        allVisibleSelected
                          ? []
                          : data.users.map((user) => user.id),
                      )
                    }
                    className="size-3.5 rounded accent-primary focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </TableHead>
                <TableHead scope="col">Person</TableHead>
                <TableHead scope="col">Role and scope</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.users.map((user) => (
                <TableRow
                  key={user.id}
                  className={
                    selectedIds.includes(user.id) ? 'bg-primary/5' : undefined
                  }
                >
                  <TableCell className="w-9">
                    <input
                      type="checkbox"
                      aria-label={`Select ${user.username}`}
                      checked={selectedIds.includes(user.id)}
                      onChange={() =>
                        setSelectedIds((current) =>
                          current.includes(user.id)
                            ? current.filter((id) => id !== user.id)
                            : [...current, user.id],
                        )
                      }
                      className="size-3.5 rounded accent-primary focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </TableCell>
                  <TableCell>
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
                          {user.email || user.username}
                        </span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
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
                      {user.roles.length === 0 && user.grants.length === 0 && (
                        <span className="text-xs text-muted-foreground">
                          No access assigned
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <StatusDot tone={user.is_active ? 'active' : 'inactive'}>
                      {user.is_active ? 'Active' : 'Inactive'}
                    </StatusDot>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {user.is_active && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onResetPassword(user.id)}
                          aria-label={`Reset password for ${user.username}`}
                        >
                          Reset password
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onManage(user.id)}
                        aria-label={`Manage access for ${user.username}`}
                      >
                        Manage
                        <ArrowUpRightIcon data-icon="inline-end" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      {data.total > data.page_size && (
        <CardFooter className="justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || busy}
            onClick={() => changePage(page - 1)}
          >
            <ChevronLeftIcon data-icon="inline-start" />
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page * data.page_size >= data.total || busy}
            onClick={() => changePage(page + 1)}
          >
            Next
            <ChevronRightIcon data-icon="inline-end" />
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
