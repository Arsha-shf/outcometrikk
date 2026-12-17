'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRightIcon, LogOutIcon } from 'lucide-react';
import { Button, Skeleton, ThemeToggle } from '@outcometrik/ui';
import { errorMessage, signOut } from './api';
import { useSession } from './use-session-hooks';

const ROLE_LINKS: ReadonlyArray<{ role: string; href: string; label: string }> =
  [
    {
      role: 'program-coordinator',
      href: '/coordinator',
      label: 'Coordinator dashboard',
    },
    { role: 'instructor', href: '/instructor', label: 'Instructor dashboard' },
    { role: 'student', href: '/student', label: 'Student dashboard' },
  ];

/**
 * Compact header bar showing active user identity, authorized role shortcuts,
 * theme toggle, and sign-out control.
 */
export function SessionMenu() {
  const session = useSession();
  const client = useQueryClient();
  const logout = useMutation({
    mutationFn: signOut,
    onSuccess: async () => {
      await client.cancelQueries();
      client.clear();
      window.location.assign('/login');
    },
  });

  if (session.isPending) {
    return (
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <Skeleton className="h-8 w-24" aria-label="Checking session" />
      </div>
    );
  }

  if (!session.data?.user) {
    return (
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <Button asChild variant="ghost" size="sm">
          <a href="/login">
            Sign in
            <ArrowRightIcon data-icon="inline-end" />
          </a>
        </Button>
      </div>
    );
  }

  const roleSet = new Set(session.data.roles.map((item) => item.role));
  const hasInstitutionScope = session.data.scopes.some(
    (scope) => scope.kind === 'institution',
  );

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>{session.data.user.first_name || session.data.user.username}</span>
      {hasInstitutionScope && (
        <Button asChild variant="ghost" size="sm">
          <a href="/admin">Admin dashboard</a>
        </Button>
      )}
      {ROLE_LINKS.filter((link) => roleSet.has(link.role)).map((link) => (
        <Button key={link.href} asChild variant="ghost" size="sm">
          <a href={link.href}>{link.label}</a>
        </Button>
      ))}
      <ThemeToggle />
      <Button
        variant="ghost"
        size="sm"
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
      >
        <LogOutIcon data-icon="inline-start" />
        {logout.isPending ? 'Signing out…' : 'Sign out'}
      </Button>
      {logout.isError && (
        <span role="alert" className="text-destructive">
          {errorMessage(logout.error)}
        </span>
      )}
    </div>
  );
}
